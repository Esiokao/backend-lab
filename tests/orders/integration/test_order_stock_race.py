# tests/orders/integration/test_order_stock_race.py
# 庫存競爭 race test——後端併發契約的行為證明（門禁層）。
#
# 為什麼住 pytest：競爭發生在 DB 的原子 UPDATE（orders.py 的
# `WHERE stock >= quantity`），跟瀏覽器無關——Barrier(2) 精確對齊
# 起跑線，比 e2e 的 Promise.all 更準、更快、可重複跑。
#
# ⚠️ 刻意不用 test_db / override_get_db：race 的前提是兩條 thread
# 各自擁有獨立的 DB session——共用 test_db 的外層交易會把併發
# 序列化，測出來的不是真競爭。資料直接 commit 進 backend_lab_test，
# 測完清理（刪訂單與商品）。
#
# 四步骨架（與 test_rate_limit_redis.py 同構）：
# ① arrange：stock=1 商品 + 兩個買家（SessionLocal，真提交）
# ② act：Barrier(2) 對齊，兩 thread 各自的 TestClient（thread 內建立）
#    先登入 → barrier → POST /orders
# ③ assert：sorted(statuses) == [200, 409]
# ④ 不變量：DB stock == 0、該商品的訂單數 == 1（防「兩筆都成功」）
#
# 破壞實驗：拿掉 orders.py 的 `Product.stock >= quantity` 條件後，
# 此測試必紅（[200, 200] 或 stock == -1）——這是它有抓錯能力的證明。

import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.security import hash_password
from app.database import SessionLocal
from app.main import app
from app.models import Order, OrderItem, Product, User


def _arrange_contested_product() -> int:
    """stock=1 的爭奪標的。名字帶 uuid——不撞其他測試/殘留資料。"""
    session = SessionLocal()
    try:
        print(
            "ARRANGE DB:",
            session.execute(
                text("SELECT current_database(), inet_server_port()")
            ).first(),
        )
        product = Product(
            name=f"Race Widget {uuid.uuid4().hex[:8]}",
            price=Decimal("9.99"),
            stock=1,
            # create_order 對下架商品回 404——race 商品必須上架；
            # 殘留影響由測後 _cleanup 刪除解決。
            is_active=True,
        )
        session.add(product)
        session.commit()
        session.refresh(product)
        return product.id
    finally:
        session.close()


def _arrange_buyer(email: str) -> None:
    """真提交的買家帳號——test_db 的 rollback 交易對 race threads 不可見。"""
    session = SessionLocal()
    try:
        print(
            "BUYER DB:",
            session.execute(
                text("SELECT current_database(), inet_server_port()")
            ).first(),
        )
        session.add(
            User(
                name="Race Buyer",
                email=email,
                password_hash=hash_password("testpassword"),
                role="user",
            )
        )
        session.commit()
    finally:
        session.close()


def _login(email: str) -> TestClient:
    client = TestClient(app)
    response = client.post("/login", json={"email": email, "password": "testpassword"})
    if response.status_code != 200:
        # 失敗現場偵察：同一 thread 內用「請求同一條路徑」的 session 查 user
        from app.database import engine as _eng
        from app.database import get_db as _gdb

        probe = next(_gdb())
        found = probe.query(User).filter(User.email == email).first()
        print(
            f"DEBUG login 401 for {email}: user visible={bool(found)} port={probe.execute(text('SELECT inet_server_port()')).first()} "
            f"engine={str(_eng.url).split('@')[-1]} "
            f"resp={response.text[:80]}"
        )
        probe.close()
    assert response.status_code == 200, response.text
    return client


def _cleanup(product_id: int, order_ids: list[int]) -> None:
    session = SessionLocal()
    try:
        if order_ids:
            session.query(OrderItem).where(OrderItem.order_id.in_(order_ids)).delete(
                synchronize_session=False
            )
            session.query(Order).where(Order.id.in_(order_ids)).delete(
                synchronize_session=False
            )
        product = session.get(Product, product_id)
        if product:
            session.delete(product)
        session.commit()
    finally:
        session.close()


def test_two_buyers_race_for_last_unit():
    product_id = _arrange_contested_product()
    emails = [f"race-buyer-{uuid.uuid4().hex[:8]}@test.com" for _ in range(2)]
    for email in emails:
        _arrange_buyer(email)

    import os

    from app.database import engine as _app_engine
    from app.database import get_db as _app_get_db

    print("PROBE app engine:", str(_app_engine.url))
    probe_session = next(_app_get_db())
    for email in emails:
        visible = probe_session.query(User).filter(User.email == email).first()
        print(f"PROBE {email} visible to app session:", bool(visible))
    probe_session.close()
    print(
        "PROBE tests/database engine:",
        os.getenv("TEST_DATABASE_URL", "?").split("@")[-1],
    )
    order_ids: list[int] = []
    try:
        barrier = threading.Barrier(2, timeout=10)

        def buyer(email: str) -> object:
            # 登入在 barrier 之前完成——barrier 只對齊競爭請求本身。
            client = _login(email)
            barrier.wait()
            return client.post(
                "/orders",
                json={"items": [{"product_id": product_id, "quantity": 1}]},
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(buyer, email) for email in emails]
            responses = [future.result() for future in futures]

        statuses = sorted(r.status_code for r in responses)
        assert statuses == [200, 409], (
            "race 結果應恰好一勝一敗（敗=409 庫存不足）；"
            f"實得 {statuses}：{[r.text for r in responses]}"
        )

        # 收集成功者的訂單 id，測後清理用
        for r in responses:
            if r.status_code == 200:
                order_ids.append(r.json()["id"])

        # ── 不變量：DB 事實 ──
        session = SessionLocal()
        try:
            product = session.get(Product, product_id)
            assert product.stock == 0, (
                f"stock 應恰好歸零，實得 {product.stock}——負值=超賣"
            )
            order_count = (
                session.query(Order)
                .join(OrderItem, OrderItem.order_id == Order.id)
                .filter(OrderItem.product_id == product_id)
                .count()
            )
            assert order_count == 1, (
                f"該商品應恰好一筆訂單，實得 {order_count}——>1 = 邏輯超賣"
            )
        finally:
            session.close()
    finally:
        _cleanup(product_id, order_ids)
