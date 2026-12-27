from datetime import datetime, timedelta
from types import SimpleNamespace

from core.cases.case_metrics_router import _case_mttd_seconds, _case_mttr_seconds


def test_mttd_falls_back_to_oldest_linked_finding():
    detected = datetime(2026, 9, 1, 8)
    case = SimpleNamespace(
        created_at=detected + timedelta(days=2),
        findings=[SimpleNamespace(created_at=detected + timedelta(days=1)), SimpleNamespace(created_at=detected)],
    )

    assert _case_mttd_seconds(case, None) == 2 * 24 * 60 * 60


def test_mttd_prefers_saved_detection_metric():
    case = SimpleNamespace(created_at=datetime(2026, 9, 1), findings=[])
    metrics = SimpleNamespace(time_to_detect=7200)

    assert _case_mttd_seconds(case, metrics) == 7200


def test_mttr_uses_resolved_case_interval_when_metric_missing():
    created = datetime(2026, 9, 1)
    case = SimpleNamespace(
        status="closed",
        created_at=created,
        updated_at=created + timedelta(hours=6),
    )

    assert _case_mttr_seconds(case, None) == 6 * 60 * 60


def test_mttr_does_not_treat_open_case_age_as_resolution_time():
    created = datetime(2026, 9, 1)
    case = SimpleNamespace(
        status="investigating",
        created_at=created,
        updated_at=created + timedelta(days=10),
    )

    assert _case_mttr_seconds(case, None) is None
