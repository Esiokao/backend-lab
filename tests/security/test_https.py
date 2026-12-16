import os

import httpx

# 需要可達的 port 80 http edge 才能驗證 redirect。本地 override
# (docker-compose.override.yml)把 80 讓給 WSL staging,此測試僅在
# CI(或手動設 HTTP_BASE_URL)執行。
BASE_URL = os.environ.get("HTTP_BASE_URL", "http://localhost")


def test_http_redirects_to_https():
    """Verify HTTP requests are redirected to HTTPS."""
    response = httpx.get(
        BASE_URL,
        follow_redirects=False,
        timeout=5,
    )

    assert response.status_code == 301
    assert response.headers["Location"].startswith("https://")
