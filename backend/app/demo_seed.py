"""Deterministic, idempotent seed data for the isolated judge environment."""
from datetime import datetime, timezone
from types import SimpleNamespace

from app.models import (
    DemoActivity,
    DemoAnnouncement,
    DemoCharger,
    DemoIdentity,
    DemoLoadProfile,
    DemoNotification,
    DemoOrganization,
    DemoOwner,
    DemoScenario,
    DemoSite,
    DemoSimulationRun,
    DemoVehicle,
)
from app.optimizer import optimize_schedule

DEMO_ORGANIZATION_ID = "megavolt-smart-infrastructure-demo"
RESIDENTIAL_SITE_ID = "residential-apartment-bhubaneswar"
IT_PARK_SITE_ID = "it-park-campus-bhubaneswar"

DEMO_IDENTITIES = (
    ("demo-platform-admin", "Platform Administrator", "platform_admin"),
    ("demo-org-admin", "Organization Administrator", "organization_admin"),
    ("demo-facility-manager", "Facility Manager", "facility_manager"),
    ("demo-charging-operator", "Charging Operator", "charging_operator"),
    ("demo-ev-owner", "EV Owner", "ev_owner"),
)

SITE_DEFINITIONS = (
    (RESIDENTIAL_SITE_ID, "Residential Apartment", "Bhubaneswar, Odisha", 95.0, 60,
     [34, 31, 29, 28, 30, 35, 42, 47, 49, 46, 44, 43, 45, 48, 53, 61, 70, 77, 82, 79, 72, 61, 48, 39]),
    (IT_PARK_SITE_ID, "IT Park Campus", "Bhubaneswar, Odisha", 210.0, 60,
     [118, 110, 105, 101, 108, 126, 148, 163, 171, 168, 164, 159, 162, 167, 174, 181, 190, 198, 202, 195, 183, 160, 138, 126]),
)

SCENARIO_DEFINITIONS = (
    ("residential-evening", RESIDENTIAL_SITE_ID, "Apartment evening arrival", "Cars and two-wheelers arrive before the 6–10 PM building peak.", [0, 1, 2, 3, 4, 5]),
    ("residential-priority", RESIDENTIAL_SITE_ID, "Apartment capacity squeeze", "A tighter evening ceiling shows priority-weighted energy allocation and unmet requests.", [1, 2, 3, 5, 6, 7]),
    ("campus-shift", IT_PARK_SITE_ID, "Campus staggered arrivals", "Workplace vehicles use different arrival and departure windows after the workday.", [0, 2, 4, 6, 8, 10]),
    ("campus-peak", IT_PARK_SITE_ID, "Campus evening peak", "A high building-demand period compares unmanaged and coordinated charging.", [1, 3, 5, 7, 9, 11]),
)


def _vehicle_definitions():
    return (
        ("car", "Electric car", 52.0, 7.2),
        ("car", "Electric car", 64.0, 11.0),
        ("car", "Electric car", 40.0, 7.2),
        ("car", "Electric car", 75.0, 11.0),
        ("car", "Electric car", 58.0, 7.2),
        ("two_wheeler", "Electric two-wheeler", 3.2, 1.5),
        ("two_wheeler", "Electric two-wheeler", 4.0, 1.8),
        ("two_wheeler", "Electric two-wheeler", 2.8, 1.2),
        ("two_wheeler", "Electric two-wheeler", 3.5, 1.5),
        ("two_wheeler", "Electric two-wheeler", 4.2, 1.8),
        ("three_wheeler", "Electric three-wheeler", 8.0, 3.3),
        ("three_wheeler", "Electric three-wheeler", 10.0, 3.3),
    )


def ensure_demo_seeded(db):
    """Seed once. Existing demo activity is never overwritten on login/startup."""
    if db.get(DemoOrganization, DEMO_ORGANIZATION_ID) is not None:
        return False

    organization = DemoOrganization(
        id=DEMO_ORGANIZATION_ID,
        name="MegaVolt Smart Infrastructure Demo",
        data_label="Synthetic demonstration data — not measured site data",
    )
    db.add(organization)
    db.flush()
    db.add(DemoActivity(
        organization_id=DEMO_ORGANIZATION_ID,
        last_activity_at=datetime.now(timezone.utc),
    ))

    profiles = {}
    for site_id, name, location, limit_kw, slot_minutes, profile in SITE_DEFINITIONS:
        db.add(DemoSite(
            id=site_id, organization_id=DEMO_ORGANIZATION_ID, name=name,
            location=location, site_limit_kw=limit_kw, slot_minutes=slot_minutes,
        ))
        profiles[site_id] = profile
        db.add(DemoLoadProfile(
            id=f"{site_id}-weekday", organization_id=DEMO_ORGANIZATION_ID,
            site_id=site_id, label="Illustrative weekday demand profile",
            values_json=profile,
        ))

    for username, display_name, role in DEMO_IDENTITIES:
        db.add(DemoIdentity(
            username=username, display_name=display_name, role=role,
            organization_id=DEMO_ORGANIZATION_ID,
        ))

    for index in range(8):
        vehicle_type = _vehicle_definitions()[index][1]
        db.add(DemoOwner(
            id=f"owner-{index + 1:02d}", organization_id=DEMO_ORGANIZATION_ID,
            display_name=f"Demo EV owner {index + 1:02d}", vehicle_type=vehicle_type,
        ))

    vehicles = []
    definitions = _vehicle_definitions()
    # Six requests per site: every site demonstrates all vehicle classes.
    for index, (kind, label, battery, power) in enumerate(definitions):
        site_id = RESIDENTIAL_SITE_ID if index < 6 else IT_PARK_SITE_ID
        arrival = (16 + (index % 4)) if site_id == RESIDENTIAL_SITE_ID else (17 + (index % 3))
        departure = min(24, arrival + (5 if kind == "car" else 4))
        requested = round(min(battery * 0.32, power * (departure - arrival) * 0.72), 1)
        vehicle = {
            "id": f"demo-ev-{index + 1:02d}",
            "arrival_slot": arrival,
            "departure_slot": departure,
            "required_energy_kwh": requested,
            "max_power_kw": power,
            "priority": [3.0, 1.0, 2.0, 1.5, 2.5, 1.0, 2.0, 1.2, 1.8, 1.0, 2.5, 1.4][index],
        }
        vehicles.append((site_id, vehicle))
        db.add(DemoVehicle(
            id=vehicle["id"], organization_id=DEMO_ORGANIZATION_ID,
            site_id=site_id, owner_id=f"owner-{index % 8 + 1:02d}",
            name=f"{label} {index + 1:02d}", vehicle_type=kind,
            battery_capacity_kwh=battery, max_power_kw=power,
            arrival_slot=arrival, departure_slot=departure,
            required_energy_kwh=requested, priority=vehicle["priority"],
        ))

    for site_id, _, _, _, _, _ in SITE_DEFINITIONS:
        for number, (connector, power) in enumerate((("AC Type 2", 7.2), ("AC Type 2", 11.0), ("Two-wheeler AC", 1.8)), 1):
            db.add(DemoCharger(
                id=f"{site_id}-charger-{number}", organization_id=DEMO_ORGANIZATION_ID,
                site_id=site_id, name=f"Illustrative charger {number}",
                connector=connector, rated_power_kw=power,
            ))

    scenario_requests = {}
    for scenario_id, site_id, name, description, vehicle_indexes in SCENARIO_DEFINITIONS:
        requests = [request for vehicle_site, request in vehicles if vehicle_site == site_id and int(request["id"][-2:]) - 1 in vehicle_indexes]
        scenario_requests[scenario_id] = requests
        db.add(DemoScenario(
            id=scenario_id, organization_id=DEMO_ORGANIZATION_ID,
            site_id=site_id, name=name, description=description,
            requests_json=requests,
        ))

    db.flush()
    scenario_by_id = {item[0]: item for item in SCENARIO_DEFINITIONS}
    history_plan = (
        ("residential-evening", 1.0),
        ("residential-priority", 0.8),
        ("campus-shift", 1.0),
        ("campus-peak", 0.9),
        ("residential-evening", 0.9),
    )
    for index, (scenario_id, capacity_factor) in enumerate(history_plan, 1):
        _, site_id, _, _, _ = scenario_by_id[scenario_id]
        site = next(item for item in SITE_DEFINITIONS if item[0] == site_id)
        limit_kw = site[3] * capacity_factor
        requests = [SimpleNamespace(**request) for request in scenario_requests[scenario_id]]
        result = optimize_schedule(limit_kw, site[4], profiles[site_id], requests)
        result.update({"simulation_type": "synthetic_demo", "data_provenance": "synthetic_demo"})
        db.add(DemoSimulationRun(
            id=f"demo-run-{index:02d}", organization_id=DEMO_ORGANIZATION_ID,
            site_id=site_id, scenario_id=scenario_id,
            created_at=datetime(2026, 11, 20 + index, 12, 0, tzinfo=timezone.utc),
            solver_status=result["status"], site_limit_kw=limit_kw,
            slot_minutes=site[4], ev_count=len(requests),
            metrics_json=result["metrics"], result_json=result,
        ))

    notification_messages = (
        (RESIDENTIAL_SITE_ID, "Evening peak watch", "Illustrative building demand rises between 6 PM and 10 PM."),
        (RESIDENTIAL_SITE_ID, "Charging window closes soon", "A synthetic EV request has a departure window ending at 10 PM."),
        (RESIDENTIAL_SITE_ID, "Priority allocation updated", "A capacity-constrained run gave higher-priority requests earlier allocation."),
        (RESIDENTIAL_SITE_ID, "Demo schedule ready", "A coordinated schedule is available for review."),
        (IT_PARK_SITE_ID, "Campus arrival wave", "Synthetic workplace vehicle arrivals overlap during the evening period."),
        (IT_PARK_SITE_ID, "Capacity headroom check", "Review the 6 PM to 10 PM site demand and configured ceiling."),
        (IT_PARK_SITE_ID, "Simulation comparison ready", "Compare uncoordinated and coordinated demand curves."),
        (IT_PARK_SITE_ID, "Demo data reminder", "All profiles and results in this environment are synthetic."),
    )
    for index, (site_id, title, message) in enumerate(notification_messages, 1):
        db.add(DemoNotification(
            id=f"demo-notification-{index:02d}", organization_id=DEMO_ORGANIZATION_ID,
            site_id=site_id, title=title, message=message,
            created_at=datetime(2026, 11, 28, 8 + index, 0, tzinfo=timezone.utc),
        ))

    announcement_messages = (
        (RESIDENTIAL_SITE_ID, "Apartment demo scenario", "Start with the evening-arrival profile, then compare the allocation when the site ceiling is tightened."),
        (IT_PARK_SITE_ID, "Campus comparison", "Try the campus peak scenario to inspect the baseline and coordinated load curves."),
        (IT_PARK_SITE_ID, "Synthetic data notice", "This is an educational software demonstration, not live equipment or verified site information."),
    )
    for index, (site_id, title, message) in enumerate(announcement_messages, 1):
        db.add(DemoAnnouncement(
            id=f"demo-announcement-{index:02d}", organization_id=DEMO_ORGANIZATION_ID,
            site_id=site_id, title=title, message=message,
            created_at=datetime(2026, 11, 29, 9 + index, 0, tzinfo=timezone.utc),
        ))

    db.commit()
    return True


def restore_demo_data(db):
    """Remove only the seeded demo tenant, then recreate its initial state."""
    activity = db.get(DemoActivity, DEMO_ORGANIZATION_ID)
    if activity is not None:
        last_activity = activity.last_activity_at
        if last_activity.tzinfo is None:
            last_activity = last_activity.replace(tzinfo=timezone.utc)
        if (datetime.now(timezone.utc) - last_activity).total_seconds() < 300:
            raise RuntimeError("Demo data was used in the last five minutes. Wait until the demo is idle before restoring it.")
    if db.get(DemoOrganization, DEMO_ORGANIZATION_ID) is not None:
        for model in (DemoAnnouncement, DemoNotification, DemoSimulationRun, DemoScenario,
                      DemoLoadProfile, DemoCharger, DemoVehicle, DemoOwner, DemoIdentity, DemoSite):
            db.query(model).filter(model.organization_id == DEMO_ORGANIZATION_ID).delete(synchronize_session=False)
        db.query(DemoOrganization).filter(DemoOrganization.id == DEMO_ORGANIZATION_ID).delete(synchronize_session=False)
        db.query(DemoActivity).filter(DemoActivity.organization_id == DEMO_ORGANIZATION_ID).delete(synchronize_session=False)
        db.commit()
    return ensure_demo_seeded(db)
