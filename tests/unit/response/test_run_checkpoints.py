"""An ended run withdraws the questions nobody answered.

Nothing did, so the approvals queue filled with questions whose run was long
over and a real one was buried among them.
"""

from types import SimpleNamespace

import pytest

from core.response.checkpoints import raise_for_checkpoint, withdraw_for_run


class FakeApprovals:
    def __init__(self, open_ids):
        self.open_ids = list(open_ids)
        self.rejected = []
        self.asked_for = None

    def list_actions(self, status=None, workflow_run_id=None):
        self.asked_for = (status, workflow_run_id)
        return [SimpleNamespace(action_id=one) for one in self.open_ids]

    def reject_action(self, action_id, reason, rejected_by="analyst"):
        self.rejected.append((action_id, reason, rejected_by))
        return None


@pytest.mark.unit
def test_withdraws_every_question_the_run_left_open():
    approvals = FakeApprovals(["a", "b"])

    assert withdraw_for_run("run-1", "the run was abandoned", approvals) == 2
    assert [one[0] for one in approvals.rejected] == ["a", "b"]
    # Attributed to the layer that withdrew it, not to whoever never answered.
    assert approvals.rejected[0][1:] == ("the run was abandoned", "agent")


@pytest.mark.unit
def test_asks_only_for_this_run_and_only_for_open_questions():
    approvals = FakeApprovals([])

    assert withdraw_for_run("run-1", "ended", approvals) == 0
    status, run_id = approvals.asked_for
    assert run_id == "run-1"
    assert status.value == "pending"


@pytest.mark.unit
def test_agent_checkpoint_approval_avoids_workflow_run_foreign_key_and_is_idempotent():
    class AgentApprovalStore:
        def __init__(self):
            self.actions = []

        def list_actions(self, status=None, workflow_run_id=None):
            return [
                action
                for action in self.actions
                if (status is None or action.status == status.value)
                and (
                    workflow_run_id is None
                    or action.workflow_run_id == workflow_run_id
                )
            ]

        def create_action(self, **values):
            action = SimpleNamespace(action_id="agent-approval", **values)
            action.status = "pending"
            self.actions.append(action)
            return action

    approvals = AgentApprovalStore()
    args = {
        "run_id": "8f9529a8-2451-4e6a-87fb-ac4803b11d17",
        "checkpoint_id": "chk-response",
        "title": "Approval required",
        "description": "Approve response?",
        "reason": "A human decision is required",
        "agent_run": True,
        "approvals": approvals,
    }

    assert raise_for_checkpoint(**args) is True
    assert raise_for_checkpoint(**args) is False
    action = approvals.actions[0]
    assert action.workflow_run_id is None
    assert action.parameters["agent_run_id"] == args["run_id"]
    assert action.parameters["checkpoint_id"] == args["checkpoint_id"]
