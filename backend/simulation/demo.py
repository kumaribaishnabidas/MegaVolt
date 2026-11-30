"""Illustrative synthetic apartment / campus evening scenario."""
import json
from app.scheduler import EVRequest, optimize_schedule

if __name__ == "__main__":
    building = [48, 55, 68, 76, 82, 78, 65, 54]
    evs = [EVRequest("EV-01", 0, 5, 24, 7.2, 2),
           EVRequest("EV-02", 1, 7, 30, 11, 1),
           EVRequest("EV-03", 2, 8, 18, 7.2, 1.5),
           EVRequest("EV-04", 0, 8, 20, 3.3, 1)]
    print(json.dumps(optimize_schedule(100, 60, building, evs), indent=2))
