import os

import httpx

# 本地 override(docker-compose.override.yml)把 edge nginx 綁到 8443;
# CI 用 compose.yaml 的 443 預設值。
BASE_URL = os.environ.get("HTTPS_BASE_URL", "https://localhost")


def test_security_headers():
    """Verify security headers returned by Nginx."""
    response = httpx.get(
        BASE_URL,
        verify=False,
        timeout=5,
    )

    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    assert response.headers["Strict-Transport-Security"] == "max-age=31536000"
