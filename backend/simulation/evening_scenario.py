"""Reproducible 24-hour synthetic campus scenario; values are illustrative only."""
import json
from app.scheduler import EVRequest, optimize_schedule

def build_scenario():
    # Illustrative 24-hour non-EV building demand, kW; not measured utility data.
    building_kw = [38, 35, 33, 32, 32, 35, 42, 50, 58, 62, 65, 67,
                   68, 66, 64, 63, 66, 72, 80, 84, 78, 65, 52, 44]
    evs = [
        EVRequest("APT-01", 17, 23, 22, 7.2, 2.0),
        EVRequest("APT-02", 18, 24, 28, 11.0, 1.0),
        EVRequest("APT-03", 16, 22, 16, 7.2, 1.5),
        EVRequest("ITPARK-01", 15, 21, 32, 11.0, 1.0),
        EVRequest("ITPARK-02", 17, 24, 18, 7.2, 1.0),
        EVRequest("APT-04", 19, 24, 12, 3.3, 1.2),
    ]
    return {"site_limit_kw": 110, "slot_minutes": 60,
            "building_load_kw": building_kw, "evs": evs}

if __name__ == "__main__":
    scenario = build_scenario()
    result = optimize_schedule(**scenario)
    result["scenario_name"] = "synthetic_24_hour_evening_peak"
    result["data_disclaimer"] = "Synthetic illustrative data only; not measured Bhubaneswar or utility data."
    print(json.dumps(result, indent=2))
