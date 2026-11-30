from fastapi import Depends, FastAPI, HTTPException, Request, Query
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import Base,engine,get_db
from app.models import EV,SiteConfig,LoadPoint,SimulationRun
from app.schemas import EVCreate,EVRead,SiteConfigUpdate,LoadProfileInput,SimulationRequest
from app.optimizer import optimize_schedule
from app.analytics import summarize_load_profile
from app.demo import DEMO_SCENARIO
Base.metadata.create_all(bind=engine)

# Additive PostgreSQL schema updates keep existing installations compatible.
with engine.begin() as connection:
    connection.execute(text("ALTER TABLE evs ADD COLUMN IF NOT EXISTS arrival_slot INTEGER NOT NULL DEFAULT 17"))
    connection.execute(text("ALTER TABLE evs ADD COLUMN IF NOT EXISTS departure_slot INTEGER NOT NULL DEFAULT 24"))
    connection.execute(text("ALTER TABLE evs ADD COLUMN IF NOT EXISTS required_energy_kwh FLOAT NOT NULL DEFAULT 10.0"))
    connection.execute(text("ALTER TABLE evs ADD COLUMN IF NOT EXISTS priority FLOAT NOT NULL DEFAULT 1.0"))
    connection.execute(text("ALTER TABLE site_config ADD COLUMN IF NOT EXISTS slot_minutes INTEGER NOT NULL DEFAULT 60"))

app=FastAPI(title="MegaVolt API",version="1.0.0",description="EV charging load coordination for residential apartments and IT park campuses.")
app.add_middleware(CORSMiddleware,allow_origins=["http://localhost:5173","http://127.0.0.1:5173"],allow_credentials=True,allow_methods=["*"],allow_headers=["*"])

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    # Pydantic error objects can include NaN/Infinity in "input". Starlette's
    # strict JSON encoder cannot serialize those values, which would turn a
    # normal 422 validation response into a 500. Return only safe error fields.
    safe_errors = [
        {"loc": error["loc"], "msg": error["msg"], "type": error["type"]}
        for error in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": safe_errors})

@app.get("/health")
def health(): return {"status":"ok","service":"MegaVolt API"}
@app.get("/health/ready")
def readiness(db:Session=Depends(get_db)):
    db.execute(text("SELECT 1")); return {"status":"ready","database":"connected"}
@app.get("/api/evs",response_model=list[EVRead])
def list_evs(db:Session=Depends(get_db)): return db.query(EV).order_by(EV.id).all()
@app.post("/api/evs",response_model=EVRead,status_code=201)
def create_ev(payload:EVCreate,db:Session=Depends(get_db)):
    existing = db.query(EV).filter(EV.name == payload.name).first()
    if existing:
        raise HTTPException(409, "An EV with this name is already registered.")
    ev=EV(**payload.model_dump()); db.add(ev); db.commit(); db.refresh(ev); return ev
@app.put("/api/evs/{ev_id}",response_model=EVRead)
def update_ev(ev_id:int,payload:EVCreate,db:Session=Depends(get_db)):
    ev=db.get(EV,ev_id)
    if not ev:
        raise HTTPException(404,"EV not found")
    duplicate=db.query(EV).filter(EV.name==payload.name,EV.id!=ev_id).first()
    if duplicate:
        raise HTTPException(409,"An EV with this name is already registered.")
    for field,value in payload.model_dump().items():
        setattr(ev,field,value)
    db.commit()
    db.refresh(ev)
    return ev
@app.delete("/api/evs/{ev_id}")
def delete_ev(ev_id:int,db:Session=Depends(get_db)):
    ev=db.get(EV,ev_id)
    if not ev: raise HTTPException(404,"EV not found")
    db.delete(ev); db.commit(); return {"deleted":ev_id}
@app.get("/api/site-config")
def get_site_config(db:Session=Depends(get_db)):
    config=db.query(SiteConfig).first(); return {"site_limit_kw":config.site_limit_kw if config else 100.0,"slot_minutes":config.slot_minutes if config else 60}
@app.put("/api/site-config")
def update_site_config(payload:SiteConfigUpdate,db:Session=Depends(get_db)):
    config=db.query(SiteConfig).first()
    if config is None: config=SiteConfig(site_limit_kw=payload.site_limit_kw,slot_minutes=payload.slot_minutes); db.add(config)
    else:
        config.site_limit_kw=payload.site_limit_kw
        config.slot_minutes=payload.slot_minutes
    db.commit(); return {"site_limit_kw":config.site_limit_kw,"slot_minutes":config.slot_minutes}
@app.get("/api/load-profile")
def get_load_profile(db:Session=Depends(get_db)):
    return [{"slot":p.slot,"building_load_kw":p.building_load_kw} for p in db.query(LoadPoint).order_by(LoadPoint.slot).all()]
@app.post("/api/load-profile")
def save_load_profile(payload:LoadProfileInput,db:Session=Depends(get_db)):
    try: summary=summarize_load_profile(payload.building_load_kw)
    except ValueError as exc: raise HTTPException(422,str(exc)) from exc
    incompatible_ev = db.query(EV).filter(
        EV.departure_slot > summary["slot_count"]
    ).order_by(EV.departure_slot.desc()).first()
    if incompatible_ev:
        raise HTTPException(
            409,
            f"New profile has {summary['slot_count']} slots, but EV {incompatible_ev.name} "
            f"requires availability through departure slot {incompatible_ev.departure_slot}. "
            "Edit or remove that EV before shortening the profile.",
        )
    db.query(LoadPoint).delete()
    db.add_all([LoadPoint(slot=i,building_load_kw=v) for i,v in enumerate(payload.building_load_kw)])
    db.commit(); return {"saved_slots":summary["slot_count"],"summary":summary}
@app.get("/api/analytics/load-profile")
def load_profile_analytics(db:Session=Depends(get_db)):
    values=[p.building_load_kw for p in db.query(LoadPoint).order_by(LoadPoint.slot).all()]
    return summarize_load_profile(values)
@app.get("/api/demo/scenario")
def get_demo_scenario(): return DEMO_SCENARIO

@app.get("/api/simulation/registered-scenario")
def get_registered_scenario(db:Session=Depends(get_db)):
    evs = db.query(EV).order_by(EV.id).all()
    profile = db.query(LoadPoint).order_by(LoadPoint.slot).all()
    if not evs:
        raise HTTPException(409, "Register at least one EV with its charging request before using site data.")
    if not profile:
        raise HTTPException(409, "Save a building load profile before using site data.")
    horizon = len(profile)
    names = [ev.name for ev in evs]
    if len(names) != len(set(names)):
        raise HTTPException(409, "EV names must be unique before scheduling.")
    for ev in evs:
        if not 0 <= ev.arrival_slot < ev.departure_slot <= horizon:
            raise HTTPException(
                422,
                f"EV {ev.name} availability must fit within the saved profile horizon (0–{horizon} slots).",
            )
    config = db.query(SiteConfig).first()
    return {
        "site_limit_kw": config.site_limit_kw if config else 100.0,
        "slot_minutes": config.slot_minutes if config else 60,
        "building_load_kw": [point.building_load_kw for point in profile],
        "evs": [
            {
                "id": ev.name,
                "arrival_slot": ev.arrival_slot,
                "departure_slot": ev.departure_slot,
                "required_energy_kwh": ev.required_energy_kwh,
                "max_power_kw": ev.max_power_kw,
                "priority": ev.priority,
            }
            for ev in evs
        ],
        "data_note": f"User-managed EV charging requests and saved building-load profile; each slot represents {config.slot_minutes if config else 60} minutes.",
    }

@app.get("/api/simulation/history")
def list_simulation_history(limit: int = Query(default=20, ge=1, le=100), db: Session = Depends(get_db)):
    records = db.query(SimulationRun).order_by(SimulationRun.created_at.desc(), SimulationRun.id.desc()).limit(limit).all()
    return [{
        "id": row.id, "created_at": row.created_at.isoformat(),
        "simulation_type": row.simulation_type, "status": row.solver_status,
        "site_limit_kw": row.site_limit_kw, "slot_minutes": row.slot_minutes,
        "ev_count": row.ev_count, "metrics": row.metrics_json,
    } for row in records]

@app.get("/api/simulation/history/{run_id}")
def get_simulation_history_item(run_id: int, db: Session = Depends(get_db)):
    row = db.get(SimulationRun, run_id)
    if row is None:
        raise HTTPException(404, "Simulation run not found")
    return {
        "id": row.id, "created_at": row.created_at.isoformat(),
        "simulation_type": row.simulation_type, "status": row.solver_status,
        "site_limit_kw": row.site_limit_kw, "slot_minutes": row.slot_minutes,
        "ev_count": row.ev_count, "metrics": row.metrics_json, "result": row.result_json,
    }

@app.delete("/api/simulation/history/{run_id}")
def delete_simulation_history_item(run_id: int, db: Session = Depends(get_db)):
    row = db.get(SimulationRun, run_id)
    if row is None:
        raise HTTPException(404, "Simulation run not found")
    db.delete(row)
    db.commit()
    return {"deleted": run_id}

@app.post("/api/schedule/optimize")
@app.post("/api/simulation/run")
def simulate(payload:SimulationRequest, db: Session = Depends(get_db)):
    try:
        result = {**optimize_schedule(payload.site_limit_kw,payload.slot_minutes,payload.building_load_kw,payload.evs),"simulation_type":"synthetic_scenario"}
        record = SimulationRun(
            simulation_type=result["simulation_type"], solver_status=result["status"],
            site_limit_kw=payload.site_limit_kw, slot_minutes=payload.slot_minutes,
            ev_count=len(payload.evs), metrics_json=result["metrics"], result_json=result,
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        return {**result, "history_id": record.id, "history_created_at": record.created_at.isoformat()}
    except (ValueError,RuntimeError) as exc:
        db.rollback()
        raise HTTPException(422,str(exc)) from exc
