"""Capacity-constrained EV charging allocation and baseline comparison."""
from dataclasses import dataclass
from math import isfinite

EPSILON = 1e-9

@dataclass
class EVRequest:
    id: str
    arrival_slot: int
    departure_slot: int
    required_energy_kwh: float
    max_power_kw: float
    priority: float = 1.0

def _validate(site_limit_kw, slot_minutes, building_load_kw, evs):
    if isinstance(site_limit_kw, bool) or not isinstance(site_limit_kw, (int, float)) or not isfinite(site_limit_kw) or site_limit_kw <= 0:
        raise ValueError("site_limit_kw must be greater than zero")
    if isinstance(slot_minutes, bool) or not isinstance(slot_minutes, int) or slot_minutes <= 0:
        raise ValueError("slot_minutes must be a positive integer")
    if not isinstance(building_load_kw, list) or not building_load_kw:
        raise ValueError("building_load_kw must be a non-empty list")
    if any(isinstance(x, bool) or not isinstance(x, (int, float)) or not isfinite(x) or x < 0 for x in building_load_kw):
        raise ValueError("building loads must be non-negative numbers")
    horizon = len(building_load_kw)
    seen = set()
    for ev in evs:
        if not ev.id or ev.id in seen:
            raise ValueError("EV ids must be non-empty and unique")
        seen.add(ev.id)
        if (isinstance(ev.arrival_slot, bool) or isinstance(ev.departure_slot, bool)
                or not isinstance(ev.arrival_slot, int) or not isinstance(ev.departure_slot, int)
                or not (0 <= ev.arrival_slot < ev.departure_slot <= horizon)):
            raise ValueError(f"Invalid arrival/departure window for {ev.id}")
        values = (ev.required_energy_kwh, ev.max_power_kw, ev.priority)
        if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not isfinite(v) for v in values):
            raise ValueError(f"Energy, max_power_kw, and priority must be finite numbers for {ev.id}")
        if ev.required_energy_kwh < 0 or ev.max_power_kw <= 0 or ev.priority <= 0:
            raise ValueError(f"Invalid energy, max_power_kw, or priority for {ev.id}")

def _uncontrolled_baseline(evs, horizon, hours):
    """Charge each EV at rated power from arrival until its requested energy is met."""
    baseline = {ev.id: [0.0] * horizon for ev in evs}
    for ev in evs:
        energy_left = ev.required_energy_kwh
        for slot in range(ev.arrival_slot, ev.departure_slot):
            if energy_left <= EPSILON:
                break
            power = min(ev.max_power_kw, energy_left / hours)
            baseline[ev.id][slot] = power
            energy_left -= power * hours
    return baseline

def optimize_schedule(site_limit_kw, slot_minutes, building_load_kw, evs):
    _validate(site_limit_kw, slot_minutes, building_load_kw, evs)
    horizon, hours = len(building_load_kw), slot_minutes / 60.0
    schedule = {ev.id: [0.0] * horizon for ev in evs}
    remaining = {ev.id: float(ev.required_energy_kwh) for ev in evs}
    ordered = sorted(evs, key=lambda e: (e.departure_slot, -e.priority, e.arrival_slot, e.id))

    for slot, building_kw in enumerate(building_load_kw):
        available_kw = max(0.0, site_limit_kw - float(building_kw))
        active = [e for e in ordered if e.arrival_slot <= slot < e.departure_slot and remaining[e.id] > EPSILON]
        while available_kw > EPSILON and active:
            weight_sum = sum(e.priority for e in active)
            used_kw = 0.0
            for ev in list(active):
                add_kw = min(available_kw * ev.priority / weight_sum,
                             ev.max_power_kw - schedule[ev.id][slot],
                             remaining[ev.id] / hours)
                if add_kw > EPSILON:
                    schedule[ev.id][slot] += add_kw
                    remaining[ev.id] -= add_kw * hours
                    used_kw += add_kw
                if schedule[ev.id][slot] >= ev.max_power_kw - EPSILON or remaining[ev.id] <= EPSILON:
                    active.remove(ev)
            available_kw -= used_kw
            if used_kw <= EPSILON:
                break

    baseline_by_ev = _uncontrolled_baseline(evs, horizon, hours)
    uncontrolled_ev = [sum(baseline_by_ev[e.id][s] for e in evs) for s in range(horizon)]
    coordinated_ev = [sum(schedule[e.id][s] for e in evs) for s in range(horizon)]
    uncontrolled = [float(building_load_kw[s]) + uncontrolled_ev[s] for s in range(horizon)]
    coordinated = [float(building_load_kw[s]) + coordinated_ev[s] for s in range(horizon)]
    delivered = {e.id: e.required_energy_kwh - max(0.0, remaining[e.id]) for e in evs}
    unmet = {e.id: max(0.0, remaining[e.id]) for e in evs}
    requested_total, delivered_total = sum(e.required_energy_kwh for e in evs), sum(delivered.values())
    uncontrolled_peak, coordinated_peak = max(uncontrolled), max(coordinated)
    baseline_overloads = sum(x > site_limit_kw + EPSILON for x in uncontrolled)
    coordinated_overloads = sum(x > site_limit_kw + EPSILON for x in coordinated)
    building_overloads = sum(x > site_limit_kw + EPSILON for x in building_load_kw)

    return {
        "slot_minutes": slot_minutes, "site_limit_kw": site_limit_kw,
        "building_load_kw": list(building_load_kw), "ev_charge_kw": schedule,
        "uncontrolled_ev_charge_kw": baseline_by_ev,
        "total_ev_charge_kw": coordinated_ev, "coordinated_total_load_kw": coordinated,
        "uncontrolled_total_load_kw": uncontrolled,
        "metrics": {
            "uncontrolled_peak_kw": uncontrolled_peak,
            "coordinated_peak_kw": coordinated_peak,
            "peak_reduction_kw": uncontrolled_peak - coordinated_peak,
            "peak_reduction_percent": ((uncontrolled_peak - coordinated_peak) / uncontrolled_peak * 100.0) if uncontrolled_peak else 0.0,
            "uncontrolled_overload_slots": baseline_overloads,
            "coordinated_overload_slots": coordinated_overloads,
            "building_overload_slots": building_overloads,
            "uncontrolled_overload_duration_hours": baseline_overloads * hours,
            "coordinated_overload_duration_hours": coordinated_overloads * hours,
            "total_energy_requested_kwh": requested_total,
            "total_energy_delivered_kwh": delivered_total,
            "total_energy_unmet_kwh": sum(unmet.values()),
            "completion_rate_percent": delivered_total / requested_total * 100.0 if requested_total else 100.0
        },
        "ev_energy_delivered_kwh": delivered, "ev_energy_unmet_kwh": unmet,
        "notes": ["Uncontrolled baseline charges each EV at rated maximum power from arrival until its requested energy is met or it departs.",
                  "EV charging is limited to available site headroom. If building demand alone exceeds the site limit, that pre-existing overload is reported and cannot be corrected by EV scheduling.",
                  "Infeasible EV energy requests are reported as unmet."]
    }
