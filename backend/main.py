from fastapi import Depends,FastAPI,HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from app.database import Base,engine,get_db
from app.models import EV,SiteConfig,LoadPoint
from app.schemas import EVCreate,EVRead,SiteConfigUpdate,LoadProfileInput,SimulationRequest
from app.optimizer import optimize_schedule
Base.metadata.create_all(bind=engine)
app=FastAPI(title="MegaVolt API",version="2.0.0",description="EV charging load coordination API")
app.add_middleware(CORSMiddleware,allow_origins=["http://localhost:5173"],allow_credentials=True,allow_methods=["*"],allow_headers=["*"])
@app.get("/health")
def health(): return {"status":"ok","service":"MegaVolt API"}
@app.get("/api/evs",response_model=list[EVRead])
def list_evs(db:Session=Depends(get_db)): return db.query(EV).order_by(EV.id).all()
@app.post("/api/evs",response_model=EVRead,status_code=201)
def create_ev(payload:EVCreate,db:Session=Depends(get_db)):
    ev=EV(**payload.model_dump()); db.add(ev); db.commit(); db.refresh(ev); return ev
@app.delete("/api/evs/{ev_id}")
def delete_ev(ev_id:int,db:Session=Depends(get_db)):
    ev=db.get(EV,ev_id)
    if not ev: raise HTTPException(404,"EV not found")
    db.delete(ev); db.commit(); return {"deleted":ev_id}
@app.get("/api/site-config")
def get_site_config(db:Session=Depends(get_db)):
    c=db.query(SiteConfig).first(); return {"site_limit_kw":c.site_limit_kw if c else 100.0}
@app.put("/api/site-config")
def update_site_config(payload:SiteConfigUpdate,db:Session=Depends(get_db)):
    c=db.query(SiteConfig).first()
    if not c: c=SiteConfig(site_limit_kw=payload.site_limit_kw); db.add(c)
    else: c.site_limit_kw=payload.site_limit_kw
    db.commit(); return {"site_limit_kw":c.site_limit_kw}
@app.get("/api/load-profile")
def get_load_profile(db:Session=Depends(get_db)):
    return [{"slot":p.slot,"building_load_kw":p.building_load_kw} for p in db.query(LoadPoint).order_by(LoadPoint.slot).all()]
@app.post("/api/load-profile")
def save_load_profile(payload:LoadProfileInput,db:Session=Depends(get_db)):
    if any(x<0 for x in payload.building_load_kw): raise HTTPException(422,"Building load cannot be negative")
    db.query(LoadPoint).delete(); db.add_all([LoadPoint(slot=i,building_load_kw=x) for i,x in enumerate(payload.building_load_kw)])
    db.commit(); return {"saved_slots":len(payload.building_load_kw)}
@app.post("/api/schedule/optimize")
@app.post("/api/simulation/run")
def simulate(payload:SimulationRequest):
    try: return {**optimize_schedule(payload.site_limit_kw,payload.slot_minutes,payload.building_load_kw,payload.evs),"simulation_type":"synthetic_scenario"}
    except (ValueError,RuntimeError) as exc: raise HTTPException(422,str(exc)) from exc
