"""OpenAPI responses= 的共用宣告。

用途：路由 decorator 的 responses={...} 引用這些常數，讓「受保護路由
必須宣告 401、admin 必須宣告 403、限流必須宣告 429」這類契約一致。
只影響 OpenAPI 文檔生成（Swagger / Schemathesis），零 runtime 行為。

門禁：tests/openapi/test_response_declarations.py——新路由忘了宣告會紅燈。
"""

from fastapi import status

# session 認證（get_current_user）：未登入/cookie 失效
UNAUTHORIZED = {
    status.HTTP_401_UNAUTHORIZED: {"description": "Not authenticated"},
}

# admin 專屬路由：角色不足
FORBIDDEN = {
    status.HTTP_403_FORBIDDEN: {"description": "Insufficient role"},
}

# 限流 dependency（rate_limit_check）：超過額度
RATE_LIMITED = {
    status.HTTP_429_TOO_MANY_REQUESTS: {"description": "Rate limited"},
}

# 依 id 查詢/刪改：目標不存在
NOT_FOUND = {
    status.HTTP_404_NOT_FOUND: {"description": "Not found"},
}

# 唯一性衝突（註冊重複 email、分類重複名稱）
CONFLICT = {
    status.HTTP_409_CONFLICT: {"description": "Already exists"},
}

# 狀態機不允許的轉移（pay/cancel/complete 對錯誤狀態的訂單）
INVALID_STATE = {
    status.HTTP_400_BAD_REQUEST: {"description": "Invalid state for this operation"},
}

# 常用組合
AUTH = {**UNAUTHORIZED, **FORBIDDEN}
AUTH_NOT_FOUND = {**UNAUTHORIZED, **NOT_FOUND}
