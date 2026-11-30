from pydantic import BaseModel, Field, ConfigDict
class EVCreate(BaseModel):
    name:str=Field(min_length=1,max_length=80)
    battery_capacity_kwh:float=Field(gt=0)
    max_power_kw:float=Field(gt=0)
class EVRead(EVCreate):
    model_config=ConfigDict(from_attributes=True)
    id:int
class SiteConfigUpdate(BaseModel):
    site_limit_kw:float=Field(gt=0)
class LoadProfileInput(BaseModel):
    building_load_kw:list[float]=Field(min_length=1)
class EVRequest(BaseModel):
    id:str=Field(min_length=1)
    arrival_slot:int=Field(ge=0)
    departure_slot:int=Field(gt=0)
    required_energy_kwh:float=Field(ge=0)
    max_power_kw:float=Field(gt=0)
    priority:float=Field(default=1,gt=0)
class SimulationRequest(BaseModel):
    site_limit_kw:float=Field(default=100,gt=0)
    slot_minutes:int=Field(default=60,gt=0,le=60)
    building_load_kw:list[float]=Field(min_length=1)
    evs:list[EVRequest]
