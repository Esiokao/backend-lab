"""Property-based tests for payment HMAC token & receipt invariants."""

from unittest.mock import patch

import pytest
from hypothesis import given
from hypothesis import strategies as st

from app.core.payment import (
    issue_intent_token,
    issue_receipt,
    verify_intent_token,
    verify_receipt,
)

pytestmark = pytest.mark.pbt

# 排除 kind/exp，因為 _pack 會覆寫這兩個保留欄位
payload_strategy = st.dictionaries(
    keys=st.text(min_size=1, max_size=20).filter(lambda k: k not in {"kind", "exp"}),
    values=st.one_of(
        st.integers(min_value=-1_000_000, max_value=1_000_000),
        st.text(max_size=50),
        st.booleans(),
    ),
    min_size=1,
    max_size=6,
)


@given(payload=payload_strategy)
def test_intent_and_receipt_roundtrip_and_kind_isolation(payload: dict) -> None:
    """簽發的 token 可正確還原 payload，且 intent 與 receipt 不可混用。"""
    intent_token = issue_intent_token(payload)
    receipt = issue_receipt(payload)

    unpacked_intent = verify_intent_token(intent_token)
    unpacked_receipt = verify_receipt(receipt)

    assert unpacked_intent is not None
    assert unpacked_receipt is not None
    for k, v in payload.items():
        assert unpacked_intent[k] == v
        assert unpacked_receipt[k] == v

    # Kind confusion 免疫
    assert verify_receipt(intent_token) is None
    assert verify_intent_token(receipt) is None


@given(payload=payload_strategy, data=st.data())
def test_tampered_token_always_rejected(payload: dict, data: st.DataObject) -> None:
    """任意竄改 token 任一字元，驗章必回 None（絕不通過或拋錯）。"""
    token = issue_intent_token(payload)
    idx = data.draw(st.integers(min_value=0, max_value=len(token) - 1))
    replacement = data.draw(st.characters().filter(lambda c: c != token[idx]))
    tampered = token[:idx] + replacement + token[idx + 1 :]

    assert verify_intent_token(tampered) is None


@given(garbage=st.text(max_size=200))
def test_arbitrary_strings_never_crash_or_verify(garbage: str) -> None:
    """任意隨機字串輸入驗章函式，只允許回傳 None，絕不可拋未預期例外。"""
    assert verify_intent_token(garbage) is None
    assert verify_receipt(garbage) is None


@given(payload=payload_strategy, elapsed=st.integers(min_value=301, max_value=100_000))
def test_expired_token_rejected(payload: dict, elapsed: int) -> None:
    """超過 TTL 後 token 必定失效。"""
    base_time = 1_700_000_000.0
    with patch("app.core.payment.time.time", return_value=base_time):
        token = issue_intent_token(payload)

    with patch("app.core.payment.time.time", return_value=base_time + elapsed):
        assert verify_intent_token(token) is None
