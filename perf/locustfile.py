# perf/locustfile.py
# 壓測腳本（SDET roadmap）：對本機 stack 模擬瀏覽/購物/付款混合負載。
#
# 用法（本機 stack 起著的狀態下）：
#   uv run locust -f perf/locustfile.py --headless \
#     -u 50 -r 10 -t 30s --host http://localhost:8000
#
# 任務權重模擬真實流量分佈：瀏覽遠多於下單（95:5）。
#
# 已知限制（第一輪實測 2026-11-30）：
# - login 限流 5/60s per IP——50 個虛擬使用者從同一 IP 登入，45 個會 429。
#   這是限流正確工作，不是 bug；auth 深度壓測需要放寬限流的測試 profile。
# - POST /users p95 ~1.3s：argon2 雜湊是 CPU 密集，安全設計的代價。
# - 商品 id 從 /products 實際清單取——避免隨機 id 打到已刪商品（404 噪音）。

import random
import uuid

from locust import HttpUser, between, task


class ShopperUser(HttpUser):
    wait_time = between(1, 3)

    def on_start(self):
        # 每個虛擬使用者自己的帳號；登入可能被限流 429——
        # 失敗就降級為訪客（瀏覽任務不需要登入）。
        self.logged_in = False
        self.product_ids: list[int] = []

        self.email = f"locust-{uuid.uuid4().hex[:10]}@loadtest.example.com"
        self.password = "loadtest-password-1"
        signup = self.client.post(
            "/users",
            json={
                "name": "Locust User",
                "email": self.email,
                "password": self.password,
            },
        )
        if signup.status_code == 200:
            login = self.client.post(
                "/login",
                json={"email": self.email, "password": self.password},
                name="/login",
            )
            self.logged_in = login.status_code == 200

        # 商品 id 從實際清單取——404 噪音消除，購物/下單打真實商品
        products = self.client.get(
            "/products?page=1&page_size=100", name="/products?seed"
        )
        if products.status_code == 200:
            self.product_ids = [p["id"] for p in products.json()]

    def _random_product(self) -> int | None:
        return random.choice(self.product_ids) if self.product_ids else None

    @task(20)
    def browse_products(self):
        # 公開瀏覽：分頁瀏覽商品列表（最高權重——真實流量的大宗）
        page = random.randint(1, 3)
        self.client.get(f"/products?page={page}", name="/products?list")

    @task(8)
    def product_detail(self):
        # 商品詳情：從真實清單取 id
        product_id = self._random_product()
        if product_id is None:
            return
        self.client.get(f"/products/{product_id}", name="/products/:id")

    @task(3)
    def add_to_cart(self):
        # 登入態才可加購物車；登入被限流的訪客降級為瀏覽
        if not self.logged_in:
            return self.browse_products()
        product_id = self._random_product()
        if product_id is None:
            return
        self.client.post(
            "/cart/items",
            json={"product_id": product_id, "quantity": 1},
            name="/cart/items",
        )

    @task(1)
    def checkout_and_pay(self):
        # 下單 + 付款全流程（低權重——每次都扣庫存，量小但路徑深）
        if not self.logged_in:
            return self.browse_products()
        product_id = self._random_product()
        if product_id is None:
            return
        resp = self.client.post(
            "/orders",
            json={"items": [{"product_id": product_id, "quantity": 1}]},
            name="/orders:create",
        )
        if resp.status_code != 200:
            return
        order_id = resp.json()["id"]

        intent = self.client.post(
            f"/orders/{order_id}/payment-intent", name="/payment-intent"
        )
        if intent.status_code != 200:
            return
        token = intent.json()["token"]

        provider = self.client.post(
            "/mock-provider/pay", json={"token": token}, name="/mock-provider/pay"
        )
        if provider.status_code != 200:
            return
        receipt = provider.json()["receipt"]

        self.client.post(
            f"/orders/{order_id}/pay",
            json={"receipt": receipt},
            name="/orders/:pay",
        )
