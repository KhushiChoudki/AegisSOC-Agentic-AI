import pytest
from unittest.mock import AsyncMock

from core.llm.defaults import TRIAGE_MODEL, TRIAGE_PROVIDER_ID
from core.llm.router.router import get_provider_spec


@pytest.mark.unit
def test_triage_target_is_gemini_and_is_independent_of_default_model():
    spec = get_provider_spec(TRIAGE_PROVIDER_ID)

    assert TRIAGE_PROVIDER_ID == "gemini-env"
    assert TRIAGE_MODEL == "gemini/gemini-3.5-flash-lite"
    assert spec is not None
    assert spec.provider_type == "gemini"
    assert spec.default_model == TRIAGE_MODEL


@pytest.mark.unit
@pytest.mark.asyncio
async def test_missing_explicit_triage_provider_does_not_fall_back_to_claude(monkeypatch):
    from services.worker import jobs

    monkeypatch.setattr("core.llm.router.router.get_provider_spec", lambda _id: None)
    result = await jobs._maybe_dispatch_via_router(
        {"llm_router": object(), "in_flight": __import__("asyncio").Semaphore(1)},
        provider_id=TRIAGE_PROVIDER_ID,
        messages=[{"role": "user", "content": "triage this"}],
        system_prompt=None,
        model=TRIAGE_MODEL,
        max_tokens=128,
        temperature=None,
        tools=None,
        enable_thinking=False,
        thinking_budget=0,
    )

    assert result is not None
    assert result["type"] == "error"
    assert "Provider configuration not found" in result["error"]


@pytest.mark.unit
@pytest.mark.asyncio
async def test_triage_dispatches_through_the_gemini_provider():
    from services.worker.jobs import _maybe_dispatch_via_router

    dispatch = AsyncMock(return_value={"content": "SEVERITY: low", "provider": "gemini"})
    router = type("Router", (), {"dispatch": dispatch})()
    result = await _maybe_dispatch_via_router(
        {"llm_router": router, "in_flight": __import__("asyncio").Semaphore(1)},
        provider_id=TRIAGE_PROVIDER_ID,
        messages=[{"role": "user", "content": "triage this"}],
        system_prompt=None,
        model=TRIAGE_MODEL,
        max_tokens=128,
        temperature=None,
        tools=None,
        enable_thinking=False,
        thinking_budget=0,
    )

    assert result["provider"] == "gemini"
    assert dispatch.await_args.kwargs["provider"].provider_type == "gemini"
    assert dispatch.await_args.kwargs["model"] == TRIAGE_MODEL
