# app/schemas/Payment.py
# 付款三步流程的請求/回應契約。

from typing import Literal

from pydantic import BaseModel


class PaymentIntentResponse(BaseModel):
    """payment-intent 的回應：token 拿去 mock-provider 兌換收據。"""

    token: str
    amount: str  # Decimal 序列化為字串（與 ProductResponse 的價格慣例一致）
    expires_in: int  # token 有效秒數


class MockProviderPay(BaseModel):
    """模擬金流供應商的收款請求。

    simulate 是 sandbox 失敗觸發器（對應 Stripe 測試卡號模式）：
    預設 None = 正常收款；decline = 模擬付款被拒（402），intent 維持
    pending——讓「付款失敗 → 訂單還在 → 重試成功」的旅程可被 e2e 測試。
    正常前端不會傳這個欄位。
    """

    token: str
    simulate: Literal["success", "decline"] | None = None


class MockProviderReceipt(BaseModel):
    receipt: str


class PayWithReceipt(BaseModel):
    """pay 端點的唯一付款憑證：mock-provider 簽發的收據。"""

    receipt: str
