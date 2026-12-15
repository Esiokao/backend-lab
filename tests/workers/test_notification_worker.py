from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.core.events import EventType, user_channel
from app.models import Notification, Product, ProductFollow
from app.workers.notifications import (
    notify_admin_notification,
    notify_order_created,
    notify_order_paid,
    notify_product_restocked,
)


def test_worker_creates_notification(
    test_db,
    create_test_user,
    test_user_data,
    create_test_order,
    create_test_outbox_event,
    worker_session_factory,
):
    # Arrange：建立使用者、訂單與 Outbox 事件。
    user = create_test_user(**test_user_data)
    order = create_test_order(user_id=user.id)
    event = create_test_outbox_event(
        payload={"order_id": order.id},
    )

    # Act：執行 Worker。
    notify_order_created(
        {"outbox_event_id": event.id, "order_id": order.id},
        session_factory=worker_session_factory,
    )

    # Assert：確認通知與事件狀態。
    notification = test_db.execute(
        select(Notification).where(Notification.source_event_id == event.id)
    ).scalar_one()

    test_db.refresh(event)

    assert notification.user_id == user.id
    assert notification.type == "order_created"
    assert notification.data == {"order_id": order.id}
    assert event.status == "processed"
    assert event.processed_at is not None


def test_worker_does_not_create_duplicate_notification(
    test_db,
    create_test_user,
    test_user_data,
    create_test_order,
    create_test_outbox_event,
    worker_session_factory,
):
    # Arrange：建立一個有效的訂單事件。
    user = create_test_user(**test_user_data)
    order = create_test_order(user_id=user.id)
    event = create_test_outbox_event(
        payload={"order_id": order.id},
    )

    payload = {"outbox_event_id": event.id, "order_id": order.id}

    # Act：對同一個事件執行兩次。
    notify_order_created(payload, session_factory=worker_session_factory)
    notify_order_created(payload, session_factory=worker_session_factory)

    # Assert：同一事件只能有一筆通知。
    count = test_db.scalar(
        select(func.count())
        .select_from(Notification)
        .where(Notification.source_event_id == event.id)
    )

    assert count == 1

    test_db.refresh(event)
    assert event.status == "processed"
    assert event.processed_at is not None


def test_worker_raises_error_when_outbox_event_not_found(
    worker_session_factory,
):
    # 使用不存在的 Outbox ID，確認 Worker 不會默默忽略錯誤。
    with pytest.raises(LookupError, match="Outbox event not found"):
        notify_order_created(
            {"outbox_event_id": 999999999, "order_id": 1},
            session_factory=worker_session_factory,
        )


def test_worker_rejects_unsupported_event_type(
    test_db,
    create_test_outbox_event,
    worker_session_factory,
):
    # 建立不支援的事件類型。
    event = create_test_outbox_event(
        event_type="notifications.unknown",
        payload={"order_id": 1},
    )

    # Worker 應該拒絕處理這種事件。
    with pytest.raises(ValueError, match="Unsupported outbox event type"):
        notify_order_created(
            {"outbox_event_id": event.id, "order_id": 1},
            session_factory=worker_session_factory,
        )

    # 確認失敗的事件沒有被標記為已處理。
    test_db.refresh(event)
    assert event.status == "pending"


def test_worker_rejects_non_integer_outbox_event_id(worker_session_factory):
    # payload 的 outbox_event_id 必須是整數（Pydantic 驗證）。
    from pydantic import ValidationError

    with pytest.raises(ValidationError, match="outbox_event_id"):
        notify_order_created(
            {"outbox_event_id": "not-a-number", "order_id": 1},
            session_factory=worker_session_factory,
        )


def test_worker_raises_error_when_order_not_found(
    test_db,
    create_test_outbox_event,
    worker_session_factory,
):
    # 建立事件，引用一筆不存在的訂單。
    event = create_test_outbox_event(
        payload={"order_id": 999999999},
    )

    with pytest.raises(LookupError, match="Order not found"):
        notify_order_created(
            {"outbox_event_id": event.id, "order_id": 1},
            session_factory=worker_session_factory,
        )

    # 重新讀取資料庫狀態，確認失敗事件沒有被標記為完成。
    test_db.refresh(event)
    assert event.status == "pending"
    assert event.processed_at is None
    assert event.last_error is None

    # 確認這次失敗沒有產生通知。
    notification_count = test_db.scalar(
        select(func.count())
        .select_from(Notification)
        .where(Notification.source_event_id == event.id)
    )
    assert notification_count == 0


def test_admin_worker_creates_notification(
    test_db,
    create_test_user,
    test_user_data,
    create_test_outbox_event,
    worker_session_factory,
):
    user = create_test_user(**test_user_data)

    event = create_test_outbox_event(
        event_type=EventType.admin_notification_created,
        payload={
            "user_id": user.id,
            "type": "admin_announcement",
            "title": "系統公告",
            "body": "今晚維護。",
        },
    )

    notify_admin_notification(
        {
            "outbox_event_id": event.id,
            "user_id": user.id,
            "type": "admin_announcement",
            "title": "系統公告",
            "body": "今晚維護。",
        },
        session_factory=worker_session_factory,
    )

    notification = test_db.execute(
        select(Notification).where(Notification.source_event_id == event.id)
    ).scalar_one()

    assert notification.user_id == user.id
    assert notification.type == "admin_announcement"
    assert notification.title == "系統公告"
    assert notification.body == "今晚維護。"

    test_db.refresh(event)
    assert event.status == "processed"


def test_worker_publishes_refresh_hint_after_commit(
    monkeypatch,
    test_db,
    create_test_user,
    test_user_data,
    create_test_order,
    create_test_outbox_event,
    worker_session_factory,
):
    """通知落庫後，worker 對該使用者的頻道發「該刷新了」提示。"""
    published: list[tuple[str, str]] = []

    class FakeRedis:
        def publish(self, channel, message):
            published.append((channel, message))

    monkeypatch.setattr("app.workers.notifications.redis_client", FakeRedis())

    user = create_test_user(**test_user_data)
    order = create_test_order(user_id=user.id)
    event = create_test_outbox_event(payload={"order_id": order.id})

    notify_order_created(
        {"outbox_event_id": event.id, "order_id": order.id},
        session_factory=worker_session_factory,
    )

    assert published == [(user_channel(user.id), "refresh")]


def test_publish_failure_does_not_fail_job(
    monkeypatch,
    test_db,
    create_test_user,
    test_user_data,
    create_test_order,
    create_test_outbox_event,
    worker_session_factory,
):
    """Redis 掛掉時：job 仍成功、事件仍標 processed（輪詢兜底，不炸 worker）。"""

    class BrokenRedis:
        def publish(self, channel, message):
            raise ConnectionError("redis down")

    monkeypatch.setattr("app.workers.notifications.redis_client", BrokenRedis())

    user = create_test_user(**test_user_data)
    order = create_test_order(user_id=user.id)
    event = create_test_outbox_event(payload={"order_id": order.id})

    # 不應拋例外。
    notify_order_created(
        {"outbox_event_id": event.id, "order_id": order.id},
        session_factory=worker_session_factory,
    )

    test_db.refresh(event)
    assert event.status == "processed"


def test_restock_worker_notifies_all_followers(
    test_db,
    create_test_user,
    test_user_data,
    create_test_order,
    create_test_outbox_event,
    worker_session_factory,
):
    user_a = create_test_user(**test_user_data)

    user_b_data = {
        **test_user_data,
        "email": "user-b@example.com",
        "name": "User B",
    }
    user_b = create_test_user(**user_b_data)

    product = Product(
        name="Coffee Beans",
        price=Decimal("19.99"),
        stock=10,
    )
    test_db.add(product)
    test_db.flush()

    test_db.add_all(
        [
            ProductFollow(
                user_id=user_a.id,
                product_id=product.id,
            ),
            ProductFollow(
                user_id=user_b.id,
                product_id=product.id,
            ),
        ]
    )

    event = create_test_outbox_event(
        event_type=EventType.product_restocked,
        payload={"product_id": product.id},
    )

    notify_product_restocked(
        {
            "product_id": product.id,
            "outbox_event_id": event.id,
        },
        session_factory=worker_session_factory,
    )

    notifications = test_db.scalars(
        select(Notification).where(
            Notification.source_event_id == event.id,
        )
    ).all()

    assert len(notifications) == 2
    assert {notification.user_id for notification in notifications} == {
        user_a.id,
        user_b.id,
    }


def test_restock_event_with_no_followers_is_processed_without_error(
    test_db,
    create_test_outbox_event,
    worker_session_factory,
):
    """零追蹤者的補貨事件必須正常 processed,不得產生退化 INSERT。

    2026-11-30 毒丸事件:rows 為空 list 時 pg_insert.values([]) 會產生
    全 NULL 的 INSERT(NotNullViolation)→ job 失敗 → 事件永遠不會
    processed → visibility timeout 重送 → 無限循環(104 顆卡死事件)。
    """
    product = Product(
        name="Lonely Widget",
        price=Decimal("9.99"),
        stock=5,
    )
    test_db.add(product)
    test_db.flush()

    event = create_test_outbox_event(
        event_type=EventType.product_restocked,
        payload={"product_id": product.id},
    )

    # 修復前:這裡會 raise IntegrityError(NotNullViolation)
    notify_product_restocked(
        {
            "product_id": product.id,
            "outbox_event_id": event.id,
        },
        session_factory=worker_session_factory,
    )

    test_db.refresh(event)
    assert event.status == "processed"
    assert event.processed_at is not None

    notifications = test_db.scalars(
        select(Notification).where(
            Notification.source_event_id == event.id,
        )
    ).all()
    assert notifications == []


def test_paid_worker_notifies_owner(
    test_db,
    create_test_user,
    test_user_data,
    create_test_order,
    create_test_outbox_event,
    worker_session_factory,
):
    user = create_test_user(**test_user_data)
    order = create_test_order(user_id=user.id, status="paid")
    event = create_test_outbox_event(
        event_type=EventType.order_paid,
        payload={"order_id": order.id},
    )

    notify_order_paid(
        {"outbox_event_id": event.id, "order_id": order.id},
        session_factory=worker_session_factory,
    )

    notification = test_db.execute(
        select(Notification).where(Notification.source_event_id == event.id)
    ).scalar_one()

    assert notification.user_id == user.id
    assert notification.type == "order_paid"
    assert notification.data == {"order_id": order.id}
    assert str(order.id) in notification.body

    test_db.refresh(event)
    assert event.status == "processed"


def test_completed_worker_notifies_owner(
    test_db,
    create_test_user,
    test_user_data,
    create_test_order,
    create_test_outbox_event,
    worker_session_factory,
):
    from app.workers.notifications import notify_order_completed

    user = create_test_user(**test_user_data)
    order = create_test_order(user_id=user.id, status="completed")
    event = create_test_outbox_event(
        event_type=EventType.order_completed,
        payload={"order_id": order.id},
    )

    notify_order_completed(
        {"outbox_event_id": event.id, "order_id": order.id},
        session_factory=worker_session_factory,
    )

    notification = test_db.execute(
        select(Notification).where(Notification.source_event_id == event.id)
    ).scalar_one()

    assert notification.user_id == user.id
    assert notification.type == "order_completed"
    assert notification.data == {"order_id": order.id}
    assert str(order.id) in notification.body

    test_db.refresh(event)
    assert event.status == "processed"
