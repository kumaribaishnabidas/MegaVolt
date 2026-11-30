"""Capacity-constrained EV scheduling using Google OR-Tools CP-SAT."""
from ortools.sat.python import cp_model
def optimize_schedule(site_limit_kw,slot_minutes,building_load_kw,evs):
    if slot_minutes<=0 or 60%slot_minutes: raise ValueError("slot_minutes must divide 60 (15, 20, 30, or 60).")
    if not building_load_kw or any(x<0 for x in building_load_kw): raise ValueError("Building loads must be non-empty and non-negative.")
    horizon=len(building_load_kw); ids=[e.id for e in evs]
    if len(ids)!=len(set(ids)): raise ValueError("EV ids must be unique.")
    for e in evs:
        if not (0<=e.arrival_slot<e.departure_slot<=horizon): raise ValueError(f"Invalid availability window for {e.id}.")
    model=cp_model.CpModel(); power={}; unmet={}
    for e in evs:
        unmet[e.id]=model.new_int_var(0,round(e.required_energy_kwh*60000),f"unmet_{e.id}")
        for t in range(horizon):
            cap=round(e.max_power_kw*1000) if e.arrival_slot<=t<e.departure_slot else 0
            power[e.id,t]=model.new_int_var(0,cap,f"p_{e.id}_{t}")
        model.add(sum(power[e.id,t]*slot_minutes for t in range(horizon))+unmet[e.id]>=round(e.required_energy_kwh*60000))
    for t,building in enumerate(building_load_kw):
        model.add(sum(power[e.id,t] for e in evs)<=max(0,round((site_limit_kw-building)*1000)))
    objective=sum(unmet[e.id]*10_000_000 for e in evs)+sum(power[e.id,t]*(100+round(building_load_kw[t]*10)+t) for e in evs for t in range(horizon))
    model.minimize(objective); solver=cp_model.CpSolver(); solver.parameters.max_time_in_seconds=5; solver.parameters.num_search_workers=8
    status=solver.solve(model)
    if status not in (cp_model.OPTIMAL,cp_model.FEASIBLE): raise RuntimeError("OR-Tools could not find a feasible schedule.")
    schedule={e.id:[solver.value(power[e.id,t])/1000 for t in range(horizon)] for e in evs}
    delivered={e.id:sum(schedule[e.id])*slot_minutes/60 for e in evs}
    requested=sum(e.required_energy_kwh for e in evs); total=sum(delivered.values())
    ev_total=[sum(schedule[e.id][t] for e in evs) for t in range(horizon)]
    coordinated=[building_load_kw[t]+ev_total[t] for t in range(horizon)]
    baseline={e.id:[0.0]*horizon for e in evs}
    for e in evs:
        left=e.required_energy_kwh
        for t in range(e.arrival_slot,e.departure_slot):
            baseline[e.id][t]=min(e.max_power_kw,left*60/slot_minutes); left-=baseline[e.id][t]*slot_minutes/60
            if left<=1e-9: break
    uncontrolled=[building_load_kw[t]+sum(baseline[e.id][t] for e in evs) for t in range(horizon)]
    up,peak=max(uncontrolled),max(coordinated); ou=sum(x>site_limit_kw+1e-6 for x in uncontrolled); oc=sum(x>site_limit_kw+1e-6 for x in coordinated)
    return {"solver":"Google OR-Tools CP-SAT","status":solver.status_name(status),"slot_minutes":slot_minutes,"site_limit_kw":site_limit_kw,
      "building_load_kw":building_load_kw,"ev_charge_kw":schedule,"total_ev_charge_kw":ev_total,"coordinated_total_load_kw":coordinated,
      "uncontrolled_total_load_kw":uncontrolled,"ev_energy_delivered_kwh":delivered,
      "ev_energy_unmet_kwh":{e.id:max(0,e.required_energy_kwh-delivered[e.id]) for e in evs},
      "metrics":{"uncontrolled_peak_kw":up,"coordinated_peak_kw":peak,"peak_reduction_kw":up-peak,"peak_reduction_percent":(up-peak)/up*100 if up else 0,
      "uncontrolled_overload_slots":ou,"coordinated_overload_slots":oc,"uncontrolled_overload_duration_hours":ou*slot_minutes/60,
      "coordinated_overload_duration_hours":oc*slot_minutes/60,"total_energy_requested_kwh":requested,"total_energy_delivered_kwh":total,
      "total_energy_unmet_kwh":max(0,requested-total),"completion_rate_percent":total/requested*100 if requested else 100},
      "data_note":"Illustrative simulation output; not measured site telemetry."}
