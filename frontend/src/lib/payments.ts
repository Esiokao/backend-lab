// 付款三步流程的共用封裝——CheckoutView 與 PayOrderModal 的單一真相來源
// （e2e 的 api/orders.ts payOrder 是同一語意的測試版）。
//
// 流程：intent（金額後端簽進 token）→ mock-provider 收款 → 收據付款。
// 後端 /orders/{id}/pay 只收 PayWithReceipt（HMAC 驗章 + nonce 單次 +
// 訂單綁定）——任何一步失敗都 throw ApiError，由呼叫端決定 UX。
import { api } from "@/lib/api";

export async function payOrder(orderId: number): Promise<void> {
  const intent = await api.post<{ token: string }>(
    `/orders/${orderId}/payment-intent`,
  );
  const provider = await api.post<{ receipt: string }>("/mock-provider/pay", {
    token: intent.token,
  });
  await api.post(`/orders/${orderId}/pay`, { receipt: provider.receipt });
}
