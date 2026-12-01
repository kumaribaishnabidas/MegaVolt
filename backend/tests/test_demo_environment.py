from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.demo_router import (
    demo_assistant, demo_communications, demo_context, demo_fleet,
    demo_history, demo_history_detail, public_demo_preview, run_demo_simulation,
    select_demo_site, switch_demo_role,
)
from app.demo_seed import (
    DEMO_ORGANIZATION_ID, IT_PARK_SITE_ID, RESIDENTIAL_SITE_ID,
    ensure_demo_seeded, restore_demo_data,
)
from app.models import (
    DemoActivity, DemoAnnouncement, DemoCharger, DemoIdentity, DemoLoadProfile,
    DemoNotification, DemoOrganization, DemoOwner, DemoScenario,
    DemoSimulationRun, DemoSite, DemoVehicle, EV,
)
from app.security import verify_token


@pytest.fixture()
def demo_db(tmp_path, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("DEMO_MODE_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    engine = create_engine(f"sqlite:///{tmp_path / 'demo-test.db'}")
    Base.metadata.create_all(bind=engine)
    session_factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    with session_factory() as db:
        ensure_demo_seeded(db)
        yield db
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def demo_request(username="demo-ev-owner", role="ev_owner", site_id=RESIDENTIAL_SITE_ID):
    return SimpleNamespace(state=SimpleNamespace(identity={
        "username": username, "role": role, "demo_mode": True,
        "organization_id": DEMO_ORGANIZATION_ID, "site_id": site_id,
    }))


def test_seed_is_idempotent_and_keeps_records_out_of_production_tables(demo_db):
    assert ensure_demo_seeded(demo_db) is False
    assert demo_db.query(DemoOrganization).count() == 1
    assert demo_db.query(DemoSite).count() == 2
    assert demo_db.query(DemoIdentity).count() == 5
    assert demo_db.query(DemoOwner).count() == 8
    assert demo_db.query(DemoVehicle).count() == 12
    assert demo_db.query(DemoCharger).count() == 6
    assert demo_db.query(DemoLoadProfile).count() == 2
    assert demo_db.query(DemoScenario).count() == 4
    assert demo_db.query(DemoSimulationRun).count() == 5
    assert demo_db.query(DemoNotification).count() == 8
    assert demo_db.query(DemoAnnouncement).count() == 3
    assert demo_db.query(EV).count() == 0


def test_public_preview_contains_only_synthetic_site_results(demo_db):
    preview = public_demo_preview(demo_db)
    assert preview["production_data_included"] is False
    assert preview["data_label"].startswith("Synthetic demo data")
    assert len(preview["sites"]) == 2
    assert all(site["baseline_kw"] and site["coordinated_kw"] for site in preview["sites"])


def test_demo_context_and_site_data_are_tenant_scoped(demo_db):
    request = demo_request()
    context = demo_context(request, demo_db)
    assert context["organization"]["name"] == "MegaVolt Smart Infrastructure Demo"
    assert {item["id"] for item in context["sites"]} == {RESIDENTIAL_SITE_ID, IT_PARK_SITE_ID}
    assert len(demo_fleet(request, demo_db)["vehicles"]) == 6

    switched = select_demo_site(request, {"site_id": IT_PARK_SITE_ID}, demo_db)
    new_identity = verify_token(switched["access_token"])
    assert new_identity["site_id"] == IT_PARK_SITE_ID
    assert len(demo_fleet(demo_request(site_id=IT_PARK_SITE_ID), demo_db)["vehicles"]) == 6
    with pytest.raises(HTTPException) as exc:
        select_demo_site(request, {"site_id": "production-site"}, demo_db)
    assert exc.value.status_code == 404


def test_demo_role_switch_is_limited_to_seeded_identities(demo_db):
    switched = switch_demo_role(demo_request(), {"username": "demo-facility-manager"}, demo_db)
    claims = verify_token(switched["access_token"])
    assert claims["username"] == "demo-facility-manager"
    assert claims["role"] == "facility_manager"
    assert claims["demo_mode"] is True
    assert claims["organization_id"] == DEMO_ORGANIZATION_ID
    with pytest.raises(HTTPException) as exc:
        switch_demo_role(demo_request(), {"username": "real-admin@example.com"}, demo_db)
    assert exc.value.status_code == 404


def test_ev_owner_is_read_only_and_operator_mutations_stay_in_demo(demo_db):
    with pytest.raises(HTTPException) as exc:
        run_demo_simulation(demo_request(), {"scenario_id": "residential-evening"}, demo_db)
    assert exc.value.status_code == 403

    operator = demo_request("demo-charging-operator", "charging_operator")
    before = demo_db.query(DemoSimulationRun).filter_by(site_id=RESIDENTIAL_SITE_ID).count()
    result = run_demo_simulation(operator, {"scenario_id": "residential-evening"}, demo_db)
    assert result["data_label"].startswith("Synthetic demo data")
    assert demo_db.query(DemoSimulationRun).filter_by(site_id=RESIDENTIAL_SITE_ID).count() == before + 1
    assert demo_db.query(EV).count() == 0


def test_demo_simulation_is_reproducible(demo_db):
    operator = demo_request("demo-charging-operator", "charging_operator")
    first = run_demo_simulation(operator, {"scenario_id": "residential-evening"}, demo_db)
    second = run_demo_simulation(operator, {"scenario_id": "residential-evening"}, demo_db)
    assert first["result"]["coordinated_total_load_kw"] == second["result"]["coordinated_total_load_kw"]
    assert first["metrics"] == second["metrics"]
    assert first["data_label"] == second["data_label"]


def test_history_cross_site_access_assistant_and_no_external_delivery(demo_db):
    residential = demo_request()
    residential_runs = demo_history(residential, demo_db)
    assert len(residential_runs) == 3
    with pytest.raises(HTTPException) as exc:
        demo_history_detail("demo-run-03", residential, demo_db)
    assert exc.value.status_code == 404

    reply = demo_assistant(residential, {"message": "Compare the baseline and coordinated demand"}, demo_db)
    assert "Synthetic demo result" in reply["reply"]
    assert "baseline peak" in reply["reply"]
    assert reply["source_run_id"] == residential_runs[0]["id"]
    assert demo_communications(residential, demo_db)["external_delivery_enabled"] is False


def test_demo_restoration_rebuilds_only_demo_records(demo_db):
    demo_db.query(DemoSimulationRun).filter_by(id="demo-run-01").delete()
    demo_db.commit()
    assert demo_db.query(DemoSimulationRun).count() == 4
    with pytest.raises(RuntimeError, match="last five minutes"):
        restore_demo_data(demo_db)
    activity = demo_db.get(DemoActivity, DEMO_ORGANIZATION_ID)
    activity.last_activity_at = activity.last_activity_at.replace(year=2020)
    demo_db.commit()
    restore_demo_data(demo_db)
    assert demo_db.query(DemoSimulationRun).count() == 5
    assert demo_db.query(DemoOrganization).count() == 1
    assert demo_db.query(DemoActivity).count() == 1
    assert demo_db.query(EV).count() == 0
