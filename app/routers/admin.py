from typing import Literal

from fastapi import HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from app.core.dependencies import AdminUser
from app.core.enums import ALLOWED_TRANSITIONS, OrderStatus
from app.core.events import EventType
from app.core.openapi_responses import AUTH, INVALID_STATE, NOT_FOUND
from app.core.params import DbId, Page
from app.core.request_size import SizeLimitedAPIRouter
from app.database import DbSession
from app.models import NotificationOutbox, Order, User
from app.schemas.Order import OrderResponse
from app.schemas.User import AdminUserPatch, UserResponse
from app.services.inventory import restore_order_stock

router = SizeLimitedAPIRouter(
    prefix="/admin/orders",
    tags=["Admin Orders"],
    responses={**AUTH, **NOT_FOUND, **INVALID_STATE},
)

# 到達終態時要寫入的 outbox 事件（processing 無對應通知，不發）。
_OUTBOX_EVENT_BY_STATUS = {
    OrderStatus.completed: EventType.order_completed,
    OrderStatus.cancelled: EventType.order_cancelled,
}


@router.get("")
def list_orders(
    db: DbSession,
    _: AdminUser,
    page: Page = 1,
    page_size: int = Query(default=10, ge=1, le=100),
    order_status: OrderStatus | None = Query(default=None, alias="status"),
    sort: Literal["newest", "oldest"] = Query(default="newest"),
    user_id: int | None = Query(default=None, ge=1),
):
    """列出訂單，支援分頁與狀態、使用者篩選。"""
    stmt = select(Order)

    if order_status is not None:
        stmt = stmt.where(Order.status == order_status)

    if user_id is not None:
        stmt = stmt.where(Order.user_id == user_id)

    # 排序（預設新到舊）：admin 最關心最新的訂單；id 當 tie-breaker 確保分頁穩定。
    match sort:
        case "oldest":
            stmt = stmt.order_by(Order.id)
        case _:
            stmt = stmt.order_by(Order.id.desc())

    total_stmt = select(Order.id)

    if order_status is not None:
        total_stmt = total_stmt.where(Order.status == order_status)

    if user_id is not None:
        total_stmt = total_stmt.where(Order.user_id == user_id)

    total = len(db.scalars(total_stmt).all())

    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    orders = db.scalars(stmt).all()

    return {
        "items": [
            {
                "id": order.id,
                "user_id": order.user_id,
                "status": order.status,
            }
            for order in orders
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.patch("/{order_id}/status")
def update_order_status(
    order_id: DbId,
    new_status: OrderStatus,
    db: DbSession,
    _: AdminUser,
):
    """更新訂單狀態，並拒絕不合法的狀態轉換。"""
    order = db.get(Order, order_id)

    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found",
        )

    if new_status not in ALLOWED_TRANSITIONS.get(order.status, set()):  # pyrefly: ignore[no-matching-overload]
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot change order status from {order.status} to {new_status}",
        )

    # 取消 = 釋放建單時佔用的庫存。所有取消路徑（owner cancel、過期 worker、
    # admin）都必須歸還——不一致會讓庫存取決於「誰按的按鈕」。
    # 判斷要在賦值前：轉移進 cancelled 才歸還（cancelled 是終態，無法重複觸發）。
    was_cancelled = order.status == OrderStatus.cancelled.value
    if new_status == OrderStatus.cancelled and not was_cancelled:
        restore_order_stock(db, order.id)

    order.status = new_status

    # admin 標記 paid = 「離線收款完成」（現金/轉帳，沒走 receipt 流程）。
    # fulfillment worker 用 paid_at IS NOT NULL 領取訂單——沒蓋 paid_at 的
    # paid 訂單會永遠卡住不出貨、完成通知也不會發（#224 實例）。
    if new_status == OrderStatus.paid and order.paid_at is None:
        order.paid_at = func.now()

    # 終態轉移與 POST /orders/{id}/complete 相同：同一交易寫 outbox 事件發通知，
    # 讓 admin 下拉改狀態和專用端點的行為一致。
    event_type = _OUTBOX_EVENT_BY_STATUS.get(new_status)
    if event_type is not None:
        db.add(
            NotificationOutbox(
                event_type=event_type,
                payload={"order_id": order.id},
            )
        )

    db.commit()
    db.refresh(order)

    return {
        "id": order.id,
        "user_id": order.user_id,
        "status": order.status,
    }


@router.delete("/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_order(
    order_id: DbId,
    db: DbSession,
    _: AdminUser,
):
    """刪除指定訂單。"""
    order = db.get(Order, order_id)

    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found",
        )

    db.delete(order)
    db.commit()


# ── Admin 使用者管理 ────────────────────────────────────────────────

users_router = SizeLimitedAPIRouter(
    responses={**AUTH, **NOT_FOUND},
    prefix="/admin/users",
    tags=["Admin Users"],
)


@users_router.patch("/{user_id}", response_model=UserResponse)
def update_user_as_admin(
    user_id: DbId,
    payload: AdminUserPatch,
    db: DbSession,
    current_admin: AdminUser,
):
    """admin 更新使用者資料（name/email/role）。"""
    # 防呆：admin 不能改變自己的 role，避免把自己鎖在門外。
    if payload.role is not None and current_admin.id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot change your own role",
        )

    user = db.get(User, user_id)

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    update_data = payload.model_dump(exclude_unset=True)

    for field, value in update_data.items():
        setattr(user, field, value)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already exists",
        )

    db.refresh(user)
    return user


@users_router.get("/{user_id}")
def get_user_detail(
    user_id: DbId,
    db: DbSession,
    _: AdminUser,
):
    """admin 檢視使用者詳情：基本資料 + 該使用者的全部訂單（含明細）。"""
    user = db.get(User, user_id)

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    orders = (
        db.execute(
            select(Order)
            .options(selectinload(Order.items))
            .where(Order.user_id == user_id)
            .order_by(Order.id.desc())
        )
        .scalars()
        .all()
    )

    return {
        "user": UserResponse.model_validate(user),
        "orders": [OrderResponse.model_validate(order) for order in orders],
    }
