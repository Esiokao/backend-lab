import logging
from typing import Literal

from fastapi import Depends, HTTPException, Query, Request
from sqlalchemy import func, select, update
from sqlalchemy.orm import selectinload

from app.core.dependencies import (
    AdminUser,
    CurrentUser,
)
from app.core.enums import OrderStatus
from app.core.events import EventType
from app.core.openapi_responses import (
    AUTH,
    CONFLICT,
    FORBIDDEN,
    INVALID_STATE,
    NOT_FOUND,
    RATE_LIMITED,
    UNAUTHORIZED,
)
from app.core.params import DbId, Page
from app.core.rate_limit import rate_limit
from app.core.request_size import SizeLimitedAPIRouter
from app.database import DbSession
from app.models import NotificationOutbox, Order, OrderItem, Product, User
from app.routers.payments import settle_receipt
from app.schemas.Order import OrderCreate, OrderResponse, PaymentResponse
from app.schemas.Payment import PayWithReceipt
from app.services.inventory import restore_order_stock

router = SizeLimitedAPIRouter(tags=["Orders"])
logger = logging.getLogger(__name__)


def create_order(
    payload: OrderCreate,
    current_user: CurrentUser,
    session: DbSession,
):
    # 同一商品在請求中重複出現 → 拒絕（前端合併後再送）。
    product_ids = [item.product_id for item in payload.items]

    if len(product_ids) != len(set(product_ids)):
        raise HTTPException(
            status_code=400,
            detail="Duplicate product in order",
        )

    # 一次撈全部商品：驗證存在 + 上架中 + 取得快照價格。
    products = (
        session.execute(select(Product).where(Product.id.in_(product_ids)))
        .scalars()
        .all()
    )

    products_by_id = {product.id: product for product in products}

    if len(products_by_id) != len(product_ids):
        raise HTTPException(
            status_code=404,
            detail="Product not found",
        )

    for product in products:
        if not product.is_active:
            raise HTTPException(
                status_code=404,
                detail="Product not found",
            )

    # 按 product_id 排序扣庫存：所有交易用同一順序拿鎖，死鎖免疫。
    quantities = {item.product_id: item.quantity for item in payload.items}

    for product_id in sorted(products_by_id):
        quantity = quantities[product_id]

        # 只有庫存足夠時才扣庫存，避免庫存被扣成負數。
        stock_update = session.execute(
            update(Product)
            .where(
                Product.id == product_id,
                Product.stock >= quantity,
            )
            .values(stock=Product.stock - quantity)
        )

        if stock_update.rowcount != 1:  # pyrefly: ignore[missing-attribute]
            # 任一商品庫存不足 → rollback → 全部不扣。
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail=f"Insufficient product stock: {product_id}",
            )

    # 訂單 owner 由目前登入的使用者決定。
    new_order = Order(
        user_id=current_user.id,
        status=OrderStatus.unpaid.value,
    )
    session.add(new_order)

    # 先取得資料庫產生的訂單 ID，但尚未 commit。
    session.flush()

    # 明細（unit_price 快照）+ Outbox 事件：與訂單同一交易。
    for product_id in sorted(products_by_id):
        session.add(
            OrderItem(
                order_id=new_order.id,
                product_id=product_id,
                quantity=quantities[product_id],
                unit_price=products_by_id[product_id].price,
            )
        )

    outbox_event = NotificationOutbox(
        event_type=EventType.order_created,
        payload={"order_id": new_order.id},
    )
    session.add(outbox_event)

    # 任一寫入失敗，整個交易都不應只留下其中一筆。
    session.commit()
    session.refresh(new_order)

    return new_order


# 建單限流：堵「大量建單囤積庫存」的縱深防禦（30 次/分鐘/IP）。
# 正常購買遠低於此；真正的庫存鎖死由過期 worker（order_expiry）根治，這裡是保險絲。
# 限流掛在 HTTP 邊界的 dependency 上——內部重用（cart.checkout）不受限流。
@router.post(
    "/orders",
    response_model=OrderResponse,
    responses={**UNAUTHORIZED, **NOT_FOUND, **CONFLICT, **RATE_LIMITED},
    dependencies=[Depends(rate_limit(limit=30, window=60))],
)
def create_order_endpoint(
    payload: OrderCreate,
    request: Request,
    current_user: CurrentUser,
    session: DbSession,
):
    # 回傳 ORM 物件，由上方 response_model=OrderResponse 序列化（FastAPI 慣例）。
    return create_order(payload, current_user=current_user, session=session)


@router.post(
    "/orders/{order_id}/cancel",
    response_model=OrderResponse,
    responses={**UNAUTHORIZED, **NOT_FOUND, **INVALID_STATE},
)
def cancel_order(
    order_id: DbId,
    current_user: CurrentUser,
    session: DbSession,
):
    # 擁有者取消自己的訂單；狀態機允許 unpaid / paid → cancelled（進 processing 後不可）。
    # 已付款取消不含退款——退款流程未實作（mock provider 無 refund）。
    stmt = select(Order).where(
        Order.id == order_id,
        Order.user_id == current_user.id,
    )
    result = session.execute(stmt)
    order = result.scalar_one_or_none()

    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    allowed = {OrderStatus.unpaid.value, OrderStatus.paid.value}
    if order.status not in allowed:
        raise HTTPException(
            status_code=400,
            detail=f"Order cannot be cancelled in its current status: {order.status}",
        )

    # 歸還庫存：單一真相來源（services/inventory）。
    restore_order_stock(session, order.id)

    order.status = OrderStatus.cancelled.value

    # 與 admin PATCH 一致：取消（終態）同一交易寫 outbox 事件發通知。
    session.add(
        NotificationOutbox(
            event_type=EventType.order_cancelled,
            payload={"order_id": order.id},
        )
    )

    session.commit()
    session.refresh(order)

    return order


# 付款端點：不再自我宣告收款——只接受 mock-provider 簽發的收據，
# 驗章 + nonce 單次 + 訂單綁定全部通過才轉 paid（付款邊界由收據構成）。
@router.post(
    "/orders/{order_id}/pay",
    response_model=PaymentResponse,
    responses={**UNAUTHORIZED, **NOT_FOUND, **INVALID_STATE, **CONFLICT},
)
def pay_order(
    order_id: DbId,
    data: PayWithReceipt,
    current_user: CurrentUser,
    session: DbSession,
):
    # 只允許付款自己的訂單。
    # FOR UPDATE（issue #6 R2）：把「查 unpaid → 驗收據 → 寫 paid」整段變成
    # 臨界區。無鎖的 check-then-write 讓併發付款都讀到 unpaid → 雙重收款
    # （F5d e2e 實測：同單 2ms 內兩筆 /pay 都回 200）。鎖會握到下方 commit；
    # 第二筆請求在此阻塞，拿到鎖後重讀到 paid → 走 400。
    stmt = (
        select(Order)
        .where(
            Order.id == order_id,
            Order.user_id == current_user.id,
        )
        .with_for_update()
    )
    result = session.execute(stmt)
    order = result.scalar_one_or_none()

    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    if order.status != OrderStatus.unpaid.value:
        raise HTTPException(
            status_code=400,
            detail=f"Order cannot be paid in its current status: {order.status}",
        )

    # 驗收據 + 消耗 intent 的 nonce（重放攻擊在此被 DB 憑據擋下）。
    settle_receipt(session, order, data.receipt)

    # 建立付款成功的 Outbox 事件，交給 Worker 發送通知。
    event = NotificationOutbox(
        event_type=EventType.order_paid,
        payload={"order_id": order.id},
    )

    # 收款成立，更新訂單狀態與付款時間（與 intent 消耗同一交易）。
    order.status = OrderStatus.paid.value
    order.paid_at = func.now()
    session.add(event)
    session.commit()
    session.refresh(order)

    return {"message": "Payment successful", "order": order}


@router.post(
    "/orders/{order_id}/complete",
    response_model=OrderResponse,
    responses={**AUTH, **NOT_FOUND, **INVALID_STATE},
)
def complete_order(
    order_id: DbId,
    current_user: AdminUser,
    session: DbSession,
):
    # 只有 admin 可以將訂單標記為完成。
    stmt = select(Order).where(Order.id == order_id)
    result = session.execute(stmt)
    order = result.scalar_one_or_none()

    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    if order.status != OrderStatus.paid.value:
        raise HTTPException(
            status_code=400,
            detail=f"Order cannot be completed in its current status: {order.status}",
        )

    # 建立訂單完成的 Outbox 事件，交給 Worker 發送通知。
    event = NotificationOutbox(
        event_type=EventType.order_completed,
        payload={"order_id": order.id},
    )

    order.status = OrderStatus.completed.value
    session.add(event)
    session.commit()
    session.refresh(order)

    return order


@router.get(
    "/orders",
    response_model=list[OrderResponse],
    responses=UNAUTHORIZED,
)
def get_orders(
    session: DbSession,
    current_user: CurrentUser,
    page: Page = 1,
    page_size: int = Query(10, ge=1, le=100),
    sort_by: Literal["id"] = "id",
    order: Literal["asc", "desc"] = "asc",
):
    stmt = select(Order).options(selectinload(Order.items))

    # 「我的訂單」永遠只看自己的，不分角色——admin 的全站瀏覽走 /admin/orders
    # （職責分離：同一頁面隨角色改變資料範圍會違反最小驚訝原則）。
    stmt = stmt.where(Order.user_id == current_user.id)

    stmt = stmt.order_by(getattr(getattr(Order, sort_by), order)())
    stmt = stmt.offset((page - 1) * page_size)
    stmt = stmt.limit(page_size)

    result = session.execute(stmt)
    return result.scalars().all()


@router.get(
    "/orders/{order_id}",
    response_model=OrderResponse,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
def get_order(
    order_id: DbId,
    current_user: CurrentUser,
    session: DbSession,
):
    # 允許訂單擁有者或 admin 取得；admin 從管理頁 / 儀表板點進詳情需要跨使用者讀取。
    stmt = select(Order).options(selectinload(Order.items)).where(Order.id == order_id)

    if current_user.role != "admin":
        stmt = stmt.where(Order.user_id == current_user.id)

    result = session.execute(stmt)
    order = result.scalar_one_or_none()

    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    return order


@router.get(
    "/users/{user_id}/orders",
    response_model=list[OrderResponse],
    responses={**UNAUTHORIZED, **FORBIDDEN},
)
def get_user_orders(
    user_id: DbId,
    current_user: CurrentUser,
    session: DbSession,
):
    # 只能查詢自己的訂單。
    if user_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You cannot access another user's orders",
        )

    stmt = select(Order).where(Order.user_id == current_user.id)
    result = session.execute(stmt)
    return result.scalars().all()


@router.get("/users-with-orders", responses=AUTH)
def get_users_with_orders(
    current_user: AdminUser,
    session: DbSession,
):
    # 只有 admin 可以查看所有使用者的訂單。
    users = (
        session.execute(select(User).options(selectinload(User.orders))).scalars().all()
    )

    return {
        "users": [
            {"name": user.name, "order_count": len(user.orders)} for user in users
        ]
    }
