# tests/deployment/test_tls_verify.py
#
# 防回歸：deployment smoke test 必須預設開啟 TLS 憑證驗證（AWS Prod 走真實
# Let's Encrypt 憑證），只有在明確設 DEPLOY_TLS_VERIFY=false（staging 自簽）
# 時才關閉，避免憑證過期或 CN 錯位被靜默吞掉。

from tests.deployment.test_notification_pipeline import (
    _tls_verify as pipeline_tls_verify,
)
from tests.deployment.test_production import _tls_verify as prod_tls_verify


def test_tls_verify_defaults_to_true(monkeypatch):
    monkeypatch.delenv("DEPLOY_TLS_VERIFY", raising=False)

    assert prod_tls_verify() is True
    assert pipeline_tls_verify() is True


def test_tls_verify_respects_explicit_false(monkeypatch):
    for value in ("false", "FALSE", "0", "no"):
        monkeypatch.setenv("DEPLOY_TLS_VERIFY", value)
        assert prod_tls_verify() is False
        assert pipeline_tls_verify() is False


def test_tls_verify_respects_explicit_true(monkeypatch):
    monkeypatch.setenv("DEPLOY_TLS_VERIFY", "true")

    assert prod_tls_verify() is True
    assert pipeline_tls_verify() is True
