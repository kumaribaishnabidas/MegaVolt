"""Authenticated API for the isolated, synthetic judge demonstration tenant."""
from datetime import datetime, timezone
import os
from types import SimpleNamespace
import uuid

from fastapi import APIRouter, Body, HTTPException, Request, Depends, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.demo_seed import DEMO_ORGANIZATION_ID, DEMO_IDENTITIES
from app.models import (
    DemoActivity, DemoAnnouncement, DemoCharger, DemoIdentity, DemoLoadProfile,
    DemoNotification, DemoOrganization, DemoOwner, DemoScenario,
    DemoSimulationRun, DemoSite, DemoVehicle,
)
from app.optimizer import optimize_schedule
from app.security import demo_access_enabled, issue_token, set_auth_cookies

router = APIRouter(prefix="/api/demo", tags=["judge demo"])
SYNTHETIC_LABEL = "Synthetic demo data — not measured site data"
OPERATOR_ROLES = {"platform_admin", "organization_admin", "facility_manager", "charging_operator"}
SITE_ADMIN_ROLES = {"platform_admin", "organization_admin", "facility_manager"}


def _demo_user(request: Request, db: Session, roles: set[str] | None = None):
    if not demo_access_enabled():
        raise HTTPException(404, "The demo environment is not enabled.")
    identity = getattr(request.state, "identity", None)
    if not identity or identity.get("demo_mode") is not True:
        raise HTTPException(403, "A signed-in demo identity is required.")
    seeded = db.query(DemoIdentity).filter(
        DemoIdentity.username == identity.get("username"),
        DemoIdentity.organization_id == DEMO_ORGANIZATION_ID,
        DemoIdentity.role == identity.get("role"),
        DemoIdentity.seeded.is_(True),
    ).first()
    if not seeded or identity.get("organization_id") != DEMO_ORGANIZATION_ID:
        raise HTTPException(403, "This session is not one of the seeded demo identities.")
    if roles is not None and seeded.role not in roles:
        raise HTTPException(403, "This demo role does not have permission for that action.")
    site = db.query(DemoSite).filter(
        DemoSite.id == identity.get("site_id"),
        DemoSite.organization_id == DEMO_ORGANIZATION_ID,
    ).first()
    if site is None:
        raise HTTPException(403, "Choose one of the demo organization’s sites to continue.")
    record_demo_activity(db)
    return identity, seeded, site


def record_demo_activity(db: Session):
    activity = db.get(DemoActivity, DEMO_ORGANIZATION_ID)
    if activity is not None:
        activity.last_activity_at = datetime.now(timezone.utc)
        db.commit()


def _new_demo_session(seeded: DemoIdentity, site_id: str, response: Response | None = None):
    identity = {
        "username": seeded.username,
        "role": seeded.role,
        "display_name": seeded.display_name,
        "demo_mode": True,
        "organization_id": DEMO_ORGANIZATION_ID,
        "site_id": site_id,
    }
    token = issue_token(identity)
    csrf_token = set_auth_cookies(response, token, remember=False) if response is not None else None
    result = {
        "token_type": "cookie",
        "expires_in": 8 * 60 * 60,
        "user": identity,
        "csrf_token": csrf_token,
    }
    if os.getenv("APP_ENV", "").strip().lower() != "production" and os.getenv("RENDER", "").strip().lower() != "true":
        result["access_token"] = token
    return result


@router.get("/preview")
def public_demo_preview(db: Session = Depends(get_db)):
    """Return aggregate seeded results for the public landing-page preview only."""
    if not demo_access_enabled():
        raise HTTPException(404, "The public demo preview is not enabled.")
    sites = db.query(DemoSite).filter(
        DemoSite.organization_id == DEMO_ORGANIZATION_ID
    ).order_by(DemoSite.name).all()
    if not sites:
        raise HTTPException(503, "The demo preview is still being prepared.")
    preview = []
    for site in sites:
        profile = db.query(DemoLoadProfile).filter(
            DemoLoadProfile.organization_id == DEMO_ORGANIZATION_ID,
            DemoLoadProfile.site_id == site.id,
        ).first()
        latest = db.query(DemoSimulationRun).filter(
            DemoSimulationRun.organization_id == DEMO_ORGANIZATION_ID,
            DemoSimulationRun.site_id == site.id,
        ).order_by(DemoSimulationRun.created_at.desc(), DemoSimulationRun.id.desc()).first()
        result = latest.result_json if latest else {}
        preview.append({
            "id": site.id, "name": site.name, "location": site.location,
            "site_limit_kw": site.site_limit_kw,
            "building_load_kw": profile.values_json if profile else [],
            "metrics": latest.metrics_json if latest else {},
            "baseline_kw": (result or {}).get("uncontrolled_total_load_kw", []),
            "coordinated_kw": (result or {}).get("coordinated_total_load_kw", []),
            "status": latest.solver_status if latest else "not_run",
        })
    return {"organization": "MegaVolt Smart Infrastructure Demo",
            "sites": preview, "data_label": SYNTHETIC_LABEL,
            "production_data_included": False}


@router.get("/context")
def demo_context(request: Request, db: Session = Depends(get_db)):
    identity, seeded, site = _demo_user(request, db)
    organization = db.get(DemoOrganization, DEMO_ORGANIZATION_ID)
    sites = db.query(DemoSite).filter(
        DemoSite.organization_id == DEMO_ORGANIZATION_ID
    ).order_by(DemoSite.name).all()
    return {
        "organization": {"id": organization.id, "name": organization.name},
        "active_site": {"id": site.id, "name": site.name, "location": site.location,
                        "site_limit_kw": site.site_limit_kw, "slot_minutes": site.slot_minutes},
        "sites": [{"id": item.id, "name": item.name, "location": item.location,
                   "site_limit_kw": item.site_limit_kw} for item in sites],
        "identity": {"username": seeded.username, "display_name": seeded.display_name, "role": seeded.role},
        "available_demo_identities": [
            {"username": row.username, "display_name": row.display_name, "role": row.role}
            for row in db.query(DemoIdentity).filter(
                DemoIdentity.organization_id == DEMO_ORGANIZATION_ID,
                DemoIdentity.seeded.is_(True),
            ).order_by(DemoIdentity.username).all()
        ],
        "data_label": SYNTHETIC_LABEL,
        "guided_path": [
            "Dashboard", "Organization and site selection", "Vehicle fleet",
            "Charging requests", "Smart charging coordination", "Interactive simulation",
            "Load analytics", "Simulation history and comparison", "AI assistant",
            "Notifications and announcements", "Find EV Stations",
        ],
    }


@router.post("/role")
def switch_demo_role(request: Request, payload: dict = Body(...), db: Session = Depends(get_db), response: Response = None):
    identity, current, _ = _demo_user(request, db)
    username = payload.get("username")
    target = db.query(DemoIdentity).filter(
        DemoIdentity.username == username,
        DemoIdentity.organization_id == identity["organization_id"],
        DemoIdentity.seeded.is_(True),
    ).first()
    if target is None:
        raise HTTPException(404, "That role is not part of the seeded demo identities.")
    return _new_demo_session(target, identity["site_id"], response)


@router.post("/site")
def select_demo_site(request: Request, payload: dict = Body(...), db: Session = Depends(get_db), response: Response = None):
    identity, seeded, _ = _demo_user(request, db)
    site_id = payload.get("site_id")
    target = db.query(DemoSite).filter(
        DemoSite.id == site_id,
        DemoSite.organization_id == identity["organization_id"],
    ).first()
    if target is None:
        raise HTTPException(404, "Choose a site in the MegaVolt demo organization.")
    return _new_demo_session(seeded, target.id, response)


@router.put("/site-config")
def update_demo_site_config(request: Request, payload: dict = Body(...), db: Session = Depends(get_db)):
    _, _, site = _demo_user(request, db, SITE_ADMIN_ROLES)
    try:
        limit_kw = float(payload.get("site_limit_kw"))
    except (TypeError, ValueError) as exc:
        raise HTTPException(422, "Site capacity must be a number.") from exc
    if not 10 <= limit_kw <= 100000:
        raise HTTPException(422, "Site capacity must be between 10 and 100,000 kW.")
    site.site_limit_kw = limit_kw
    db.commit()
    return {"site_id": site.id, "site_limit_kw": site.site_limit_kw,
            "data_label": SYNTHETIC_LABEL}


@router.get("/fleet")
def demo_fleet(request: Request, db: Session = Depends(get_db)):
    identity, _, site = _demo_user(request, db)
    vehicles = db.query(DemoVehicle).filter(
        DemoVehicle.organization_id == identity["organization_id"],
        DemoVehicle.site_id == site.id,
    ).order_by(DemoVehicle.id).all()
    owners = {row.id: row for row in db.query(DemoOwner).filter(
        DemoOwner.organization_id == identity["organization_id"]
    ).all()}
    chargers = db.query(DemoCharger).filter(
        DemoCharger.organization_id == identity["organization_id"],
        DemoCharger.site_id == site.id,
    ).order_by(DemoCharger.id).all()
    return {
        "vehicles": [{
            "id": row.id, "owner": owners[row.owner_id].display_name,
            "name": row.name, "vehicle_type": row.vehicle_type,
            "battery_capacity_kwh": row.battery_capacity_kwh,
            "max_power_kw": row.max_power_kw, "arrival_slot": row.arrival_slot,
            "departure_slot": row.departure_slot,
            "required_energy_kwh": row.required_energy_kwh, "priority": row.priority,
        } for row in vehicles],
        "chargers": [{"id": row.id, "name": row.name, "connector": row.connector,
                      "rated_power_kw": row.rated_power_kw, "data_label": row.data_label} for row in chargers],
        "owner_count": db.query(DemoOwner).filter(
            DemoOwner.organization_id == identity["organization_id"]
        ).count(),
        "data_label": SYNTHETIC_LABEL,
    }


@router.get("/scenarios")
def demo_scenarios(request: Request, db: Session = Depends(get_db)):
    identity, _, site = _demo_user(request, db)
    return [{"id": row.id, "name": row.name, "description": row.description,
             "request_count": len(row.requests_json), "data_label": row.data_label}
            for row in db.query(DemoScenario).filter(
                DemoScenario.organization_id == identity["organization_id"],
                DemoScenario.site_id == site.id,
            ).order_by(DemoScenario.id).all()]


@router.post("/simulations")
def run_demo_simulation(request: Request, payload: dict = Body(...), db: Session = Depends(get_db)):
    identity, _, site = _demo_user(request, db, OPERATOR_ROLES)
    scenario = db.query(DemoScenario).filter(
        DemoScenario.id == payload.get("scenario_id"),
        DemoScenario.organization_id == identity["organization_id"],
        DemoScenario.site_id == site.id,
    ).first()
    if scenario is None:
        raise HTTPException(404, "Choose a saved scenario for the current demo site.")
    try:
        requested_limit = float(payload.get("site_limit_kw", site.site_limit_kw))
    except (TypeError, ValueError) as exc:
        raise HTTPException(422, "Site capacity must be a number.") from exc
    if not 10 <= requested_limit <= 100000:
        raise HTTPException(422, "Site capacity must be between 10 and 100,000 kW.")
    profile = db.query(DemoLoadProfile).filter(
        DemoLoadProfile.organization_id == identity["organization_id"],
        DemoLoadProfile.site_id == site.id,
    ).first()
    requests = [SimpleNamespace(**item) for item in scenario.requests_json]
    result = optimize_schedule(requested_limit, site.slot_minutes, profile.values_json, requests)
    result.update({"simulation_type": "synthetic_demo", "data_provenance": "synthetic_demo",
                   "data_note": SYNTHETIC_LABEL, "scenario_id": scenario.id})
    row = DemoSimulationRun(
        id=f"demo-run-{uuid.uuid4().hex[:12]}",
        organization_id=identity["organization_id"], site_id=site.id,
        scenario_id=scenario.id, solver_status=result["status"],
        site_limit_kw=requested_limit, slot_minutes=site.slot_minutes,
        ev_count=len(requests), metrics_json=result["metrics"], result_json=result,
        data_label=SYNTHETIC_LABEL,
    )
    db.add(row)
    db.commit()
    return {"id": row.id, "scenario": scenario.name, "metrics": result["metrics"],
            "result": result, "data_label": SYNTHETIC_LABEL}


@router.get("/history")
def demo_history(request: Request, db: Session = Depends(get_db)):
    identity, _, site = _demo_user(request, db)
    rows = db.query(DemoSimulationRun).filter(
        DemoSimulationRun.organization_id == identity["organization_id"],
        DemoSimulationRun.site_id == site.id,
    ).order_by(DemoSimulationRun.created_at.desc(), DemoSimulationRun.id.desc()).limit(100).all()
    scenarios = {row.id: row.name for row in db.query(DemoScenario).filter(
        DemoScenario.organization_id == identity["organization_id"],
        DemoScenario.site_id == site.id,
    ).all()}
    return [{"id": row.id, "scenario": scenarios.get(row.scenario_id, "Saved scenario"),
             "created_at": row.created_at.isoformat(), "status": row.solver_status,
             "site_limit_kw": row.site_limit_kw, "ev_count": row.ev_count,
             "metrics": row.metrics_json, "data_label": row.data_label} for row in rows]


@router.get("/history/{run_id}")
def demo_history_detail(run_id: str, request: Request, db: Session = Depends(get_db)):
    identity, _, site = _demo_user(request, db)
    row = db.query(DemoSimulationRun).filter(
        DemoSimulationRun.id == run_id,
        DemoSimulationRun.organization_id == identity["organization_id"],
        DemoSimulationRun.site_id == site.id,
    ).first()
    if row is None:
        raise HTTPException(404, "That simulation is not available for the selected demo site.")
    return {"id": row.id, "scenario_id": row.scenario_id,
            "created_at": row.created_at.isoformat(), "status": row.solver_status,
            "site_limit_kw": row.site_limit_kw, "metrics": row.metrics_json,
            "result": row.result_json, "data_label": row.data_label}


@router.get("/analytics")
def demo_analytics(request: Request, db: Session = Depends(get_db)):
    identity, _, site = _demo_user(request, db)
    profile = db.query(DemoLoadProfile).filter(
        DemoLoadProfile.organization_id == identity["organization_id"],
        DemoLoadProfile.site_id == site.id,
    ).first()
    runs = db.query(DemoSimulationRun).filter(
        DemoSimulationRun.organization_id == identity["organization_id"],
        DemoSimulationRun.site_id == site.id,
    )
    latest = runs.order_by(
        DemoSimulationRun.created_at.desc(), DemoSimulationRun.id.desc()
    ).first()
    run_count = runs.count()
    peak = max(profile.values_json) if profile and profile.values_json else 0
    return {
        "site": {"id": site.id, "name": site.name, "site_limit_kw": site.site_limit_kw,
                 "slot_minutes": site.slot_minutes},
        "profile": profile.values_json if profile else [],
        "building_peak_kw": peak,
        "capacity_headroom_kw": round(site.site_limit_kw - peak, 2),
        "latest": ({"id": latest.id, "metrics": latest.metrics_json,
                    "uncontrolled_total_load_kw": (latest.result_json or {}).get("uncontrolled_total_load_kw", []),
                    "coordinated_total_load_kw": (latest.result_json or {}).get("coordinated_total_load_kw", []),
                    "ev_energy_delivered_kwh": (latest.result_json or {}).get("ev_energy_delivered_kwh", {}),
                    "ev_energy_unmet_kwh": (latest.result_json or {}).get("ev_energy_unmet_kwh", {})}
                   if latest else None),
        "history_count": run_count, "data_label": SYNTHETIC_LABEL,
    }


@router.get("/communications")
def demo_communications(request: Request, db: Session = Depends(get_db)):
    identity, _, site = _demo_user(request, db)
    notifications = db.query(DemoNotification).filter(
        DemoNotification.organization_id == identity["organization_id"],
        DemoNotification.site_id == site.id,
    ).order_by(DemoNotification.created_at.desc()).all()
    announcements = db.query(DemoAnnouncement).filter(
        DemoAnnouncement.organization_id == identity["organization_id"],
        DemoAnnouncement.site_id == site.id,
    ).order_by(DemoAnnouncement.created_at.desc()).all()
    return {
        "notifications": [{"id": row.id, "title": row.title, "message": row.message,
                           "created_at": row.created_at.isoformat(), "data_label": row.data_label}
                          for row in notifications],
        "announcements": [{"id": row.id, "title": row.title, "message": row.message,
                            "created_at": row.created_at.isoformat(), "data_label": row.data_label}
                           for row in announcements],
        "external_delivery_enabled": False,
    }


@router.post("/assistant")
def demo_assistant(request: Request, payload: dict = Body(...), db: Session = Depends(get_db)):
    identity, _, site = _demo_user(request, db)
    question = str(payload.get("message", "")).strip().lower()
    if not question or len(question) > 2000:
        raise HTTPException(422, "Add a question of up to 2,000 characters.")
    latest = db.query(DemoSimulationRun).filter(
        DemoSimulationRun.organization_id == identity["organization_id"],
        DemoSimulationRun.site_id == site.id,
    ).order_by(DemoSimulationRun.created_at.desc(), DemoSimulationRun.id.desc()).first()
    label = "Synthetic demo result — not measured site evidence. "
    if latest is None:
        reply = label + "Run one of the sample scenarios to see a result for this site."
    else:
        result = latest.result_json or {}
        metrics = latest.metrics_json or {}
        if "less energy" in question or "unmet" in question or "received less" in question:
            unmet = result.get("ev_energy_unmet_kwh", {})
            short = sorted(((key, float(value)) for key, value in unmet.items() if float(value) > 0.001), key=lambda item: (-item[1], item[0]))
            reply = ("The latest saved run shows unmet requests for " + ", ".join(f"{key} ({value:.1f} kWh unmet)" for key, value in short[:5]) + "." if short else "The latest saved run delivered all requested energy.")
        elif "capacity" in question or "reach" in question or "peak" in question:
            curve = result.get("coordinated_total_load_kw", [])
            peak_slot = max(range(len(curve)), key=curve.__getitem__) if curve else 0
            value = curve[peak_slot] if curve else 0
            clock_hour = (peak_slot * site.slot_minutes) // 60
            reply = f"In the latest synthetic run, the coordinated curve peaks at {value:.1f} kW in slot {peak_slot} (about {clock_hour:02d}:00). The configured site ceiling is {latest.site_limit_kw:.1f} kW; this is a software scenario input, not a verified electrical rating."
        elif "baseline" in question or "compare" in question or "coordinated" in question:
            reply = (f"For the latest saved synthetic run, the baseline peak was {metrics.get('uncontrolled_peak_kw', 0):.1f} kW and the coordinated peak was {metrics.get('coordinated_peak_kw', 0):.1f} kW. "
                     f"The model allocated {metrics.get('total_energy_delivered_kwh', 0):.1f} kWh and left {metrics.get('total_energy_unmet_kwh', 0):.1f} kWh unmet.")
        elif "benefit" in question or "why" in question:
            reply = "Coordination moves flexible charging into available time slots and makes capacity trade-offs visible. The demo shows a simulated outcome; it does not guarantee a real-world peak reduction or control chargers."
        else:
            reply = (f"The latest run for {site.name} is {latest.solver_status}. It requested {metrics.get('total_energy_requested_kwh', 0):.1f} kWh, delivered {metrics.get('total_energy_delivered_kwh', 0):.1f} kWh, and left {metrics.get('total_energy_unmet_kwh', 0):.1f} kWh unmet. "
                     "Try asking which EVs received less energy, when the demand peaked, or how the baseline compares.")
        reply = label + reply
    return {"reply": reply, "data_label": SYNTHETIC_LABEL, "source_run_id": latest.id if latest else None}
