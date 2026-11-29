"""OpenAPI responses= 的共用宣告。

用途：路由 decorator 的 responses={...} 引用這些常數，讓「受保護路由
必須宣告 401、admin 必須宣告 403、限流必須宣告 429」這類契約一致。
只影響 OpenAPI 文檔生成（Swagger / Schemathesis），零 runtime 行為。

門禁：tests/openapi/test_response_declarations.py——新路由忘了宣告會紅燈。
"""

from typing import Any

from fastapi import status

# session 認證（get_current_user）：未登入/cookie 失效
UNAUTHORIZED: dict[int | str, dict[str, Any]] = {
    status.HTTP_401_UNAUTHORIZED: {"description": "Not authenticated"},
}

# admin 專屬路由：角色不足
FORBIDDEN: dict[int | str, dict[str, Any]] = {
    status.HTTP_403_FORBIDDEN: {"description": "Insufficient role"},
}

# 限流 dependency（rate_limit_check）：超過額度
RATE_LIMITED: dict[int | str, dict[str, Any]] = {
    status.HTTP_429_TOO_MANY_REQUESTS: {"description": "Rate limited"},
}

# 依 id 查詢/刪改：目標不存在
NOT_FOUND: dict[int | str, dict[str, Any]] = {
    status.HTTP_404_NOT_FOUND: {"description": "Not found"},
}

# 唯一性衝突（註冊重複 email、分類重複名稱）
CONFLICT: dict[int | str, dict[str, Any]] = {
    status.HTTP_409_CONFLICT: {"description": "Already exists"},
}

# 狀態機不允許的轉移（pay/cancel/complete 對錯誤狀態的訂單）
INVALID_STATE: dict[int | str, dict[str, Any]] = {
    status.HTTP_400_BAD_REQUEST: {"description": "Invalid state for this operation"},
}

# 常用組合
AUTH: dict[int | str, dict[str, Any]] = {**UNAUTHORIZED, **FORBIDDEN}
AUTH_NOT_FOUND: dict[int | str, dict[str, Any]] = {**UNAUTHORIZED, **NOT_FOUND}

# ── 門禁偵測用的 dependency 名稱 ──
# tests/openapi 的門禁以此辨識「哪些路由需要哪些宣告」。
# 從實際函數派生（不寫死字串）：dependency 改名時自動跟隨，
# 門禁不會因為字串過時而靜默失效。
from app.core.dependencies import get_current_user, require_admin
from app.core.rate_limit import rate_limit as _rate_limit_factory

AUTH_DEP_NAME = get_current_user.__name__
ADMIN_DEP_NAME = require_admin.__name__
RATE_LIMIT_DEP_NAME = _rate_limit_factory().__name__
