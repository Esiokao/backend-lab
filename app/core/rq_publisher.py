import os

import redis
from rq import Queue

from app.core.events import EventType

# RQ 使用獨立的 Redis 連線，不影響 Rate Limiting。
rq_redis = redis.Redis(
    host=os.getenv("REDIS_HOST", "localhost"),
    port=int(os.getenv("REDIS_PORT", "6379")),
    password=os.getenv("REDIS_PASSWORD") or None,
)

NOTIFICATION_QUEUE_NAME = "notifications"

# 失敗結果保留 7 天。不顯式設定時 RQ 傳 failure_ttl=None → rq:results key
# 完全沒有 TTL（成功結果有 500s 預設），失敗通知的結果會永久滯留 Redis。
FAILURE_TTL_SECONDS = 7 * 24 * 3600

default_queue = Queue(
    NOTIFICATION_QUEUE_NAME,
    connection=rq_redis,
)

TASK_REGISTRY: dict[EventType, str] = {
    EventType.order_created: ("app.workers.notifications.notify_order_created"),
    EventType.admin_notification_created: (
        "app.workers.notifications.notify_admin_notification"
    ),
    EventType.product_restocked: ("app.workers.notifications.notify_product_restocked"),
    EventType.order_paid: ("app.workers.notifications.notify_order_paid"),
    EventType.order_completed: ("app.workers.notifications.notify_order_completed"),
    EventType.order_cancelled: ("app.workers.notifications.notify_order_cancelled"),
}


class RQPublisher:
    """使用 RQ 實作背景任務發布介面。"""

    def __init__(self, queue: Queue = default_queue) -> None:
        self.queue = queue

    def enqueue(
        self,
        task_name: str,
        payload: dict[str, object],
    ) -> str:
        # 拒絕未註冊的任務名稱。
        task_path = TASK_REGISTRY.get(task_name)  # pyrefly: ignore[bad-argument-type]
        if task_path is None:
            raise ValueError(f"Unknown task: {task_name}")

        # 將任務交給 RQ；Worker 之後才會執行。
        job = self.queue.enqueue(
            task_path,
            kwargs={"payload": payload},
            failure_ttl=FAILURE_TTL_SECONDS,
        )

        return job.id
