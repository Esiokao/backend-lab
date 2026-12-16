"""Property-based tests for the OrderStatus state machine (zero DB dependency)."""

import pytest
from hypothesis import strategies as st
from hypothesis.stateful import RuleBasedStateMachine, invariant, rule

from app.core.enums import ALLOWED_TRANSITIONS, OrderStatus

pytestmark = pytest.mark.pbt

TERMINAL_STATES = {OrderStatus.completed, OrderStatus.cancelled}


class OrderStateMachine(RuleBasedStateMachine):
    """隨機執行訂單狀態轉移序列，驗證狀態機結構與終態不變量。"""

    def __init__(self) -> None:
        super().__init__()
        self.status = OrderStatus.unpaid
        self.history: list[OrderStatus] = [OrderStatus.unpaid]

    @rule(target_status=st.sampled_from(list(OrderStatus)))
    def attempt_transition(self, target_status: OrderStatus) -> None:
        allowed = ALLOWED_TRANSITIONS[self.status]
        if target_status in allowed:
            self.status = target_status
            self.history.append(target_status)
        else:
            # 非法轉移不可改變目前狀態
            assert self.status == self.history[-1]

    @invariant()
    def terminal_states_have_no_outgoing_transitions(self) -> None:
        if self.status in TERMINAL_STATES:
            assert ALLOWED_TRANSITIONS[self.status] == set()

    @invariant()
    def state_never_regresses_to_unpaid(self) -> None:
        if len(self.history) > 1:
            assert self.status != OrderStatus.unpaid

    @invariant()
    def paid_never_reenters_after_processing(self) -> None:
        if OrderStatus.processing in self.history:
            assert self.status != OrderStatus.paid


TestOrderStateMachine = OrderStateMachine.TestCase
