from flask import Blueprint, jsonify, request
from app import db
from app.models import EV, SiteConfig, LoadPoint
from app.scheduler import EVRequest, optimize_schedule

api = Blueprint("api", __name__)

def error(message, status=400):
    return jsonify({"error": message}), status

@api.get("/health")
def health():
    return jsonify({"status": "ok", "service": "MegaVolt API"})

@api.get("/api/evs")
def list_evs():
    return jsonify([ev.to_dict() for ev in EV.query.order_by(EV.id).all()])

@api.post("/api/evs")
def create_ev():
    data = request.get_json(silent=True) or {}
    try:
        name = str(data["name"]).strip()
        capacity, power = float(data["battery_capacity_kwh"]), float(data["max_power_kw"])
        if not name or capacity <= 0 or power <= 0:
            raise ValueError
    except (KeyError, TypeError, ValueError):
        return error("Provide name, positive battery_capacity_kwh, and positive max_power_kw.")
    ev = EV(name=name, battery_capacity_kwh=capacity, max_power_kw=power)
    db.session.add(ev)
    db.session.commit()
    return jsonify(ev.to_dict()), 201

@api.delete("/api/evs/<int:ev_id>")
def delete_ev(ev_id):
    ev = db.session.get(EV, ev_id)
    if ev is None:
        return error("EV not found.", 404)
    db.session.delete(ev)
    db.session.commit()
    return jsonify({"deleted": ev_id})

@api.get("/api/site-config")
def get_site_config():
    config = SiteConfig.query.first()
    return jsonify(config.to_dict() if config else {"site_limit_kw": 100.0})

@api.put("/api/site-config")
def update_site_config():
    data = request.get_json(silent=True) or {}
    try:
        limit = float(data["site_limit_kw"])
        if limit <= 0:
            raise ValueError
    except (KeyError, TypeError, ValueError):
        return error("site_limit_kw must be a positive number.")
    config = SiteConfig.query.first()
    if config is None:
        config = SiteConfig(site_limit_kw=limit)
        db.session.add(config)
    else:
        config.site_limit_kw = limit
    db.session.commit()
    return jsonify(config.to_dict())

@api.post("/api/load-profile")
def save_load_profile():
    data = request.get_json(silent=True) or {}
    points = data.get("building_load_kw")
    if not isinstance(points, list) or not points or any(not isinstance(x, (int, float)) or x < 0 for x in points):
        return error("building_load_kw must be a non-empty array of non-negative numbers.")
    LoadPoint.query.delete()
    for slot, load in enumerate(points):
        db.session.add(LoadPoint(slot=slot, building_load_kw=float(load)))
    db.session.commit()
    return jsonify({"saved_slots": len(points)})

@api.get("/api/load-profile")
def get_load_profile():
    return jsonify([p.to_dict() for p in LoadPoint.query.order_by(LoadPoint.slot).all()])

def parse_payload(data):
    site_limit = float(data.get("site_limit_kw", 100))
    slot_minutes = int(data.get("slot_minutes", 60))
    loads = data["building_load_kw"]
    evs = [EVRequest(str(x["id"]), int(x["arrival_slot"]), int(x["departure_slot"]),
                     float(x["required_energy_kwh"]), float(x["max_power_kw"]),
                     float(x.get("priority", 1))) for x in data["evs"]]
    return optimize_schedule(site_limit, slot_minutes, loads, evs)

@api.post("/api/schedule/optimize")
def optimize():
    try:
        return jsonify(parse_payload(request.get_json(silent=True) or {}))
    except (KeyError, TypeError, ValueError) as exc:
        return error(str(exc))

@api.post("/api/simulation/run")
def simulate():
    try:
        result = parse_payload(request.get_json(silent=True) or {})
        result["simulation_type"] = "synthetic_scenario"
        return jsonify(result)
    except (KeyError, TypeError, ValueError) as exc:
        return error(str(exc))
