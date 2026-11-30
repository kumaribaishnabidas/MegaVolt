from pydantic import BaseModel, Field, ConfigDict
class EVCreate(BaseModel):
    name:str=Field(min_length=1,max_length=80)
    battery_capacity_kwh:float=Field(gt=0,allow_inf_nan=False)
    max_power_kw:float=Field(gt=0,allow_inf_nan=False)
class EVRead(EVCreate):
    model_config=ConfigDict(from_attributes=True)
    id:int
class SiteConfigUpdate(BaseModel):
    site_limit_kw:float=Field(gt=0,allow_inf_nan=False)
class LoadProfileInput(BaseModel):
    building_load_kw:list[float]=Field(min_length=1,max_length=288)
class EVRequest(BaseModel):
    id:str=Field(min_length=1,max_length=80)
    arrival_slot:int=Field(ge=0)
    departure_slot:int=Field(gt=0)
    required_energy_kwh:float=Field(ge=0,le=10000,allow_inf_nan=False)
    max_power_kw:float=Field(gt=0,le=350,allow_inf_nan=False)
    priority:float=Field(default=1,gt=0,le=100,allow_inf_nan=False)
class SimulationRequest(BaseModel):
    site_limit_kw:float=Field(default=100,gt=0,le=100000,allow_inf_nan=False)
    slot_minutes:int=Field(default=60,gt=0,le=60)
    building_load_kw:list[float]=Field(min_length=1,max_length=288)
    evs:list[EVRequest]=Field(max_length=500)
