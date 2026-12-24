# tests/deployment/test_probe_session.py
#
# 防回歸：通知管線深探針的 _session() 必須要求 200；
# 若登入遭限流（429）應立即以明確訊息失敗，不可放行未驗證的 client
# 拖到後續 /users/me 才爆 401 扭曲排錯訊號。

import httpx
import pytest

from tests.deployment import test_notification_pipeline as probe


class _FakeResponse:
    def __init__(self, status_code: int, text: str = ""):
        self.status_code = status_code
        self.text = text


def _patch_client(monkeypatch: pytest.MonkeyPatch, status_code: int, text: str = ""):
    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def post(self, *args, **kwargs):
            return _FakeResponse(status_code, text)

    monkeypatch.setattr(httpx, "Client", _FakeClient)
    monkeypatch.setenv("DEPLOY_PROBE_EMAIL", "probe@example.com")
    monkeypatch.setenv("DEPLOY_PROBE_PASSWORD", "secret")


def test_probe_session_fails_clearly_on_rate_limit(monkeypatch: pytest.MonkeyPatch):
    _patch_client(monkeypatch, 429, "Too Many Requests")

    with pytest.raises(pytest.fail.Exception, match="rate-limited \\(429\\)"):
        probe._session()


def test_probe_session_fails_on_auth_error(monkeypatch: pytest.MonkeyPatch):
    _patch_client(monkeypatch, 401, "Invalid credentials")

    with pytest.raises(AssertionError, match="probe login failed: 401"):
        probe._session()


def test_probe_session_returns_client_on_200(monkeypatch: pytest.MonkeyPatch):
    _patch_client(monkeypatch, 200, "ok")

    client = probe._session()
    assert client is not None
