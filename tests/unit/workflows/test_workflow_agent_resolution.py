"""Agent prompt resolution shared by built-in and custom workflows."""

from types import SimpleNamespace

import pytest

from core.workflows.playbook_resolver import UnknownPlaybook, _prompt_for


def test_resolves_custom_agent_from_the_unified_registry(monkeypatch):
    from core.agents import manager

    manager_instance = SimpleNamespace(
        agents={"custom-reviewer": SimpleNamespace(system_prompt="Review evidence.")}
    )
    monkeypatch.setattr(manager, "AgentManager", lambda: manager_instance)

    assert _prompt_for("custom-reviewer") == "Review evidence."


def test_resolves_builtin_agent_from_the_unified_registry(monkeypatch):
    from core.agents import manager

    manager_instance = SimpleNamespace(
        agents={"triage": SimpleNamespace(system_prompt="Triage the alert.")}
    )
    monkeypatch.setattr(manager, "AgentManager", lambda: manager_instance)

    assert _prompt_for("triage") == "Triage the alert."


def test_unknown_agent_is_still_refused(monkeypatch):
    from core.agents import manager

    monkeypatch.setattr(manager, "AgentManager", lambda: SimpleNamespace(agents={}))

    with pytest.raises(UnknownPlaybook, match="missing-agent"):
        _prompt_for("missing-agent")
