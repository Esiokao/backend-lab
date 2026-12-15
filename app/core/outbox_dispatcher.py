import logging
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core.task_publisher import TaskPublisher
from app.core.task_queue import get_task_publisher
from app.database import SessionLocal
from app.models import NotificationOutbox

logger = logging.getLogger(__name__)

BATCH_SIZE = 100
POLL_INTERVAL_SECONDS = 5
VISIBILITY_TIMEOUT_SECONDS = 300
MAX_RETRY_DELAY_SECONDS = 300
# 事件連續「成功 enqueue 卻未完成」的最大次數,超過即標 failed 止損。
# 基礎設施故障（enqueue 丑例外）不消耗此額度，重試語意不變。
MAX_DISPATCH_ATTEMPTS = 10


def dispatch_once(
    session: Session, batch_size: int = BATCH_SIZE, *, publisher: TaskPublisher
) -> int:
    """批次發布待處理事件，回傳本輪嘗試處理的事件數。"""
    # 時鐘一律以 DB 為準：available_at 是 server_default now()（DB 時鐘）寫的，
    # 若拿主機時鐘比較，容器時鐘差幾毫秒就會把「剛建立」的事件誤判為未到期
    # （間歇性 dispatched == 0 的 flaky 根因）。
    # DB 時鐘（與 available_at 比較基準）；理論上不為 None——防禦性 fallback 到本機 UTC。
    now = session.scalar(select(func.now())) or datetime.now(timezone.utc)

    # 同時處理新事件，以及已發布但逾時未完成的事件。
    stmt = (
        select(NotificationOutbox)
        .where(
            or_(
                and_(
                    NotificationOutbox.status == "pending",
                    NotificationOutbox.available_at <= now,
                ),
                and_(
                    NotificationOutbox.status == "dispatched",
                    NotificationOutbox.processed_at.is_(None),
                    NotificationOutbox.available_at <= now,
                ),
            )
        )
        .order_by(NotificationOutbox.id.asc())
        .limit(batch_size)
        .with_for_update(skip_locked=True)
    )

    events = session.execute(stmt).scalars().all()
    if not events:
        return 0

    for event in events:
        # 毒丸止損：這是「已 enqueue 過卻遲遲未完成」的重撈，且已連續給過
        # worker MAX_DISPATCH_ATTEMPTS 次機會——大概率是永久性失敗（referent
        # 已被刪、payload 壞掉），標 failed 終止重試，避免例外風暴拖垮 worker。
        # 注意：此路徑只發生在 status == "dispatched" 的重撈；基礎設施故障
        # 會把事件退回 pending，不會走進這個分支。
        if event.status == "dispatched" and event.attempts >= MAX_DISPATCH_ATTEMPTS:
            event.status = "failed"
            event.last_error = f"dead-lettered after {event.attempts} dispatch attempts"
            logger.warning(
                "Dead-lettered outbox event id=%s type=%s after %s attempts",
                event.id,
                event.event_type,
                event.attempts,
            )
            continue

        # 使用獨立 payload，避免修改 ORM 物件中的 JSON。
        payload = dict(event.payload)
        payload["outbox_event_id"] = event.id

        try:
            publisher.enqueue(event.event_type, payload)

            # attempts = 連續「給過 worker 幾次機會」。
            # - pending（首次發送，或基礎設施故障恢復後的重試）→ 歸 1：
            #   停機歷史不會把健康事件誤殺。
            # - dispatched 重撈（上一次機會失敗了）→ 累加：毒丸計數。
            event.attempts = 1 if event.status == "pending" else event.attempts + 1

            # dispatched 代表已交給佇列，不代表通知已完成。
            event.status = "dispatched"
            event.dispatched_at = now
            event.available_at = now + timedelta(seconds=VISIBILITY_TIMEOUT_SECONDS)
            event.last_error = None

        except Exception as exc:
            # Redis 故障時保留事件，之後再重試。attempts 只用於指數退避，
            # 不作為 dead-letter 依據——重試語意與舊行為相同。
            event.attempts += 1
            event.status = "pending"
            retry_delay = min(
                2 ** min(event.attempts, 8),
                MAX_RETRY_DELAY_SECONDS,
            )
            event.available_at = now + timedelta(seconds=retry_delay)
            event.last_error = str(exc)[:2000]

            logger.exception(
                "Failed to dispatch outbox event id=%s",
                event.id,
            )

    # 一批事件只在這裡提交一次，減少逐筆 commit 的成本。
    session.commit()
    return len(events)


def run_dispatcher() -> None:
    """持續輪詢 Outbox；短暫失敗不會終止整個 Dispatcher。"""
    publisher = get_task_publisher()
    while True:
        try:
            with SessionLocal() as session:
                dispatch_once(session, publisher=publisher)
        except Exception:
            logger.exception("Outbox dispatcher iteration failed")

        time.sleep(POLL_INTERVAL_SECONDS)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run_dispatcher()
