"""Outbox dispatcher 的 dead-letter 行為。

2026-12-15 事故:outbox 沒有嘗試上限,「referent 已被刪除」「payload 壞掉」
等永久性失敗與暫時性失敗走同一條無限重試路,累積出 attempts > 4500 的
毒丸事件,單一 notifications worker 被例外風暴卡住,通知延遲以分鐘計。

設計:
- attempts = 「連續成功 enqueue 的次數」(給 worker 的機會數)。
  enqueue 成功 → attempts = 1(重新起算);dispatched 事件逾時被重撈且
  再次成功 enqueue → attempts += 1;>= MAX_DISPATCH_ATTEMPTS → failed。
- enqueue 丟例外(基礎設施故障)→ 只為指數退避計數,永不 dead-letter,
  事件留在 pending 等恢復,重試語意與舊行為完全相同。
"""

from datetime import datetime, timedelta, timezone
from decimal import Decimal

from app.core.events import EventType
from app.core.outbox_dispatcher import MAX_DISPATCH_ATTEMPTS, dispatch_once
from app.models import NotificationOutbox, Product


class FailingPublisher:
    """enqueue 永遠丟例外,模擬 Redis 故障。"""

    def __init__(self):
        self.calls = 0

    def enqueue(self, task_name, payload):
        self.calls += 1
        raise ConnectionError("redis down")


class FakePublisher:
    def __init__(self):
        self.calls = []

    def enqueue(self, task_name, payload):
        self.calls.append((task_name, payload))
        return "fake-job-id"


def _make_event(test_db, *, status="pending", attempts=0, available_at=None):
    product = Product(name="Coffee Beans", price=Decimal("9.99"), stock=5)
    test_db.add(product)
    test_db.flush()

    event = NotificationOutbox(
        event_type=EventType.order_created,
        payload={"order_id": 1, "product_id": product.id},
        status=status,
        attempts=attempts,
    )
    if available_at is not None:
        event.available_at = available_at
    test_db.add(event)
    test_db.commit()
    return event


def _advance_past(test_db, event):
    """模擬時間流逝：把 available_at 拉回過去，讓下一輪 dispatcher 撈得到。"""
    test_db.refresh(event)
    event.available_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    test_db.commit()


def test_poison_event_is_dead_lettered_after_max_attempts(test_db):
    """成功 enqueue 卻始終未被處理的事件,達上限後標 failed、不再 enqueue。"""
    event = _make_event(
        test_db,
        status="dispatched",
        attempts=MAX_DISPATCH_ATTEMPTS,
        available_at=datetime.now(timezone.utc) - timedelta(seconds=1),
    )
    publisher = FakePublisher()

    dispatch_once(test_db, publisher=publisher)

    test_db.refresh(event)
    assert event.status == "failed"
    assert event.last_error is not None
    # 不再交給佇列,也不繼續累加 attempts。
    assert publisher.calls == []
    assert event.attempts == MAX_DISPATCH_ATTEMPTS


def test_infra_failures_never_dead_letter(test_db):
    """enqueue 持續失敗(Redis 掛掉)的事件永遠保留在 pending 重試。"""
    event = _make_event(test_db)
    publisher = FailingPublisher()

    for _ in range(MAX_DISPATCH_ATTEMPTS + 5):
        dispatch_once(test_db, publisher=publisher)
        _advance_past(test_db, event)

    test_db.refresh(event)
    assert event.status == "pending"
    assert publisher.calls == MAX_DISPATCH_ATTEMPTS + 5
    assert event.last_error is not None


def test_infra_failure_does_not_consume_dead_letter_budget(test_db):
    """Redis 恢復後成功 enqueue → attempts 重新起算,不會被歷史失敗誤殺。"""
    event = _make_event(test_db)
    failing = FailingPublisher()
    for _ in range(MAX_DISPATCH_ATTEMPTS):
        dispatch_once(test_db, publisher=failing)
        _advance_past(test_db, event)

    # 基礎設施恢復:成功 enqueue,attempts 歸 1。
    publisher = FakePublisher()
    dispatch_once(test_db, publisher=publisher)

    test_db.refresh(event)
    assert event.status == "dispatched"
    assert event.attempts == 1


def test_dead_lettered_event_is_not_picked_again(test_db):
    """failed 是終態:dispatcher 的查詢不再撈它。"""
    event = _make_event(
        test_db,
        status="failed",
        attempts=MAX_DISPATCH_ATTEMPTS,
        available_at=datetime.now(timezone.utc) - timedelta(seconds=1),
    )
    publisher = FakePublisher()

    dispatched = dispatch_once(test_db, publisher=publisher)

    assert dispatched == 0
    assert publisher.calls == []
    test_db.refresh(event)
    assert event.status == "failed"
