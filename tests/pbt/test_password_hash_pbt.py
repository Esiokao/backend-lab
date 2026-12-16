"""Property-based tests for password hashing & verification invariants."""

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from app.core.security import hash_password, verify_password

pytestmark = pytest.mark.pbt


# deadline=None：密碼雜湊是刻意慢的 KDF，單次案例 300ms+ 取決於機器負載，
# 用 hypothesis 的耗時 deadline 只會得到與正確性無關的隨機紅。
@settings(max_examples=10, deadline=None)
@given(
    pwd=st.text(min_size=1, max_size=72),
    other=st.text(min_size=1, max_size=72),
)
def test_password_hash_roundtrip_and_non_equivalence(pwd: str, other: str) -> None:
    """任意密碼雜湊後不等於明文、可通過驗證，且不同字串必驗證失敗。"""
    hashed = hash_password(pwd)
    assert hashed != pwd
    assert verify_password(pwd, hashed) is True
    if other != pwd:
        assert verify_password(other, hashed) is False
