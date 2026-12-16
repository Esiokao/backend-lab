# Test Plan: F5b Payment Retry & F5c Pay Strip

**Feature:** F5b (付款失敗 → 重試) & F5c (訂單詳情 Pay strip / PayOrderModal 三步)
**Auth Project:** `shopper` (`e2e/tests/shopper/payment-retry.spec.ts`)
**POMs:** `OrdersPage` (`orders.page.ts`), `CheckoutPage` (`checkout.page.ts`), `PayOrderModalPage` (`pay-order-modal.page.ts`)

---

## Scenario 1: F5b — Provider decline → unpaid → retry → paid

**Starting State:** Authenticated `shopper` with an unpaid order (created via checkout or fixture).

**Steps:**

1. Navigate to the order detail page and open the Pay modal (`PayOrderModal`).
2. Trigger a provider decline (sandbox decline card/method).
3. Verify the order remains in `unpaid` status and displays the decline/failure feedback.
4. Click retry / initiate payment again with a valid sandbox payment method.
5. Complete the payment flow.

**Critical Points:**

- `POST /api/v1/orders/{id}/pay` (or payment intent endpoint) returns decline status/error on step 2 (`page.waitForResponse`).
- Order status badge remains `unpaid` after decline.
- Retry succeeds (`page.waitForResponse` 200/201) and order status transitions to `paid`.

---

## Scenario 2: F5c — Order Detail Pay Strip (PayOrderModal 3-step flow)

**Starting State:** Authenticated `shopper` on the order detail page of an `unpaid` order.

**Steps:**

1. Verify the Pay strip is visible on the order detail page for an `unpaid` order.
2. Open `PayOrderModal` and walk through all 3 steps:
   - Step 1: Select payment method / review amount.
   - Step 2: Confirm / submit payment.
   - Step 3: View payment result / receipt confirmation.
3. Close modal and verify the Pay strip is no longer shown (order is `paid`).

**Critical Points:**

- All 3 steps of `PayOrderModal` render and transition cleanly without console errors.
- Pay strip disappears once order status becomes `paid`.
