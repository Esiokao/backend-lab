# tests/openapi/test_response_declarations.py
# OpenAPI 回應宣告契約：Schemathesis 的 ST103（未宣告狀態碼）必須在 CI 門禁就被抓，
# 不等夜間 fuzzing。規則從路由的 dependency 自動偵測——新增受保護路由時忘記宣告，
# 這裡直接紅燈，而不是等 fuzzer 點名。
#
# 規則表：
#   dependency 有 get_current_user  → 必須宣告 401
#   dependency 有 require_admin     → 必須宣告 401 + 403
#   dependency 有 rate_limit_check  → 必須宣告 429
#   /sitemap.xml 必須宣告 application/xml；/robots.txt 必須宣告 text/plain
#
# 附帶：驗證每條路由 raise 的 HTTPException 狀態碼都已宣告
# （parse AST 太重；此規則由 Schemathesis 定期跑補漏，這裡只鎖高頻碼）。

import importlib
import pkgutil
from dataclasses import dataclass

from fastapi.routing import APIRoute

from app.core.openapi_responses import ADMIN_DEP_NAME as ADMIN_DEP
from app.core.openapi_responses import AUTH_DEP_NAME as AUTH_DEP
from app.core.openapi_responses import RATE_LIMIT_DEP_NAME as RATE_LIMIT_DEP
from app.main import app


@dataclass
class Violation:
    route_id: str  # "POST /orders"
    missing: list[int]


def _iter_api_routes():
    # ⚠️ 不能用 app.routes：FastAPI 0.118 的 include_router 是惰性掛載，
    # import 期 app.routes 只有 docs/health 等內建路由。直接巡訪每個
    # router module 的 routes（APIRoute 的 dependant 在這裡是完整的）。
    import app.routers as routers_pkg

    seen_routers: dict[int, bool] = {}
    for module_info in pkgutil.walk_packages(routers_pkg.__path__, "app.routers."):
        module = importlib.import_module(module_info.name)
        router = getattr(module, "router", None)
        if router is None or id(router) in seen_routers:
            continue
        seen_routers[id(router)] = True
        for route in router.routes:
            if isinstance(route, APIRoute):
                yield route


def _declared_codes(route: APIRoute) -> set[int]:
    # responses= 的額外宣告；2xx 主回應由 response_model 保證，不在此列。
    return set((route.responses or {}).keys())


def _dep_names(route: APIRoute) -> set[str]:
    return {getattr(dep.call, "__name__", "") for dep in route.dependant.dependencies}


def test_detection_sanity():
    # 防呆：偵測器本身壞掉（例如惰性掛載改動）會讓其他測試真空通過。
    # 全 app 的 APIRoute 數量與 auth 路由數量必須在合理範圍。
    routes = list(_iter_api_routes())
    auth_count = sum(1 for r in routes if AUTH_DEP in _dep_names(r))
    admin_count = sum(1 for r in routes if ADMIN_DEP in _dep_names(r))
    assert len(routes) >= 40, f"APIRoute 只有 {len(routes)} 條——router 巡訪壞了"
    assert auth_count >= 20, f"auth 路由只偵測到 {auth_count} 條——dependency 偵測壞了"
    assert admin_count >= 8, f"admin 路由只偵測到 {admin_count} 條"


def test_protected_routes_declare_401():
    violations: list[Violation] = []
    for route in _iter_api_routes():
        deps = _dep_names(route)
        needs_auth = AUTH_DEP in deps or ADMIN_DEP in deps
        if not needs_auth:
            continue
        declared = _declared_codes(route)
        if 401 not in declared:
            method = min(route.methods)
            violations.append(Violation(f"{method} {route.path}", [401]))
    assert not violations, (
        "受保護路由缺少 401 宣告（Schemathesis ST103 會點名）：\n"
        + "\n".join(f"  {v.route_id} 缺 {v.missing}" for v in violations)
    )


def test_admin_routes_declare_403():
    violations: list[Violation] = []
    for route in _iter_api_routes():
        deps = _dep_names(route)
        if ADMIN_DEP not in deps:
            continue
        declared = _declared_codes(route)
        if 403 not in declared:
            method = min(route.methods)
            violations.append(Violation(f"{method} {route.path}", [403]))
    assert not violations, "admin 路由缺少 403 宣告：\n" + "\n".join(
        f"  {v.route_id} 缺 {v.missing}" for v in violations
    )


def test_rate_limited_routes_declare_429():
    violations: list[Violation] = []
    for route in _iter_api_routes():
        deps = _dep_names(route)
        if RATE_LIMIT_DEP not in deps:
            continue
        declared = _declared_codes(route)
        if 429 not in declared:
            method = min(route.methods)
            violations.append(Violation(f"{method} {route.path}", [429]))
    assert not violations, "掛限流的路由缺少 429 宣告：\n" + "\n".join(
        f"  {v.route_id} 缺 {v.missing}" for v in violations
    )


def test_meta_routes_declare_content_type():
    schema = app.openapi()
    op = schema["paths"].get("/sitemap.xml", {}).get("get", {})
    content = op.get("responses", {}).get("200", {}).get("content", {})
    assert "application/xml" in content, "/sitemap.xml 必須宣告 application/xml"

    op = schema["paths"].get("/robots.txt", {}).get("get", {})
    content = op.get("responses", {}).get("200", {}).get("content", {})
    assert "text/plain" in content, "/robots.txt 必須宣告 text/plain"
