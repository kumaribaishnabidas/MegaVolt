from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator


class EVCreate(BaseModel):
    name: Annotated[str, StringConstraints(min_length=1, max_length=80, strip_whitespace=True)]
    battery_capacity_kwh: float = Field(gt=0, allow_inf_nan=False)
    max_power_kw: float = Field(gt=0, le=350, allow_inf_nan=False)
    arrival_slot: int = Field(default=17, ge=0)
    departure_slot: int = Field(default=24, gt=0)
    required_energy_kwh: float = Field(default=10, gt=0, le=10000, allow_inf_nan=False)
    priority: float = Field(default=1, gt=0, le=100, allow_inf_nan=False)

    @model_validator(mode="after")
    def validate_charging_request(self):
        if self.departure_slot <= self.arrival_slot:
            raise ValueError("Departure slot must be later than arrival slot.")
        if self.required_energy_kwh > self.battery_capacity_kwh:
            raise ValueError("Requested energy cannot exceed battery capacity.")
        return self


class EVRead(EVCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int


class SiteConfigUpdate(BaseModel):
    site_limit_kw: float = Field(gt=0, allow_inf_nan=False)
    slot_minutes: Literal[15, 20, 30, 60] = 60


class LoadProfileInput(BaseModel):
    building_load_kw: list[float] = Field(min_length=1, max_length=288)

    @field_validator("building_load_kw")
    @classmethod
    def validate_finite_non_negative_loads(cls, values: list[float]) -> list[float]:
        if any(not 0 <= value < float("inf") for value in values):
            raise ValueError("Building loads must be finite and non-negative.")
        return values


class EVRequest(BaseModel):
    id: Annotated[str, StringConstraints(min_length=1, max_length=80, strip_whitespace=True)]
    arrival_slot: int = Field(ge=0)
    departure_slot: int = Field(gt=0)
    required_energy_kwh: float = Field(ge=0, le=10000, allow_inf_nan=False)
    max_power_kw: float = Field(gt=0, le=350, allow_inf_nan=False)
    priority: float = Field(default=1, gt=0, le=100, allow_inf_nan=False)


class SimulationRequest(BaseModel):
    site_limit_kw: float = Field(default=100, gt=0, le=100000, allow_inf_nan=False)
    slot_minutes: Literal[15, 20, 30, 60] = 60
    building_load_kw: list[float] = Field(min_length=1, max_length=288)
    evs: list[EVRequest] = Field(max_length=500)
    data_provenance: Literal["synthetic_demo", "user_supplied_unverified", "unspecified"] = "unspecified"
    solar_generation_kw: list[float] | None = Field(default=None, max_length=288)
    tariff_per_kwh: list[float] | None = Field(default=None, max_length=288)

    @field_validator("building_load_kw")
    @classmethod
    def validate_finite_non_negative_loads(cls, values: list[float]) -> list[float]:
        if any(not 0 <= value < float("inf") for value in values):
            raise ValueError("Building loads must be finite and non-negative.")
        return values

    @model_validator(mode="after")
    def validate_energy_assumptions(self):
        for label, values in (
            ("Solar generation", self.solar_generation_kw),
            ("Tariffs", self.tariff_per_kwh),
        ):
            if values is not None:
                if len(values) != len(self.building_load_kw):
                    raise ValueError(f"{label} must contain the same number of slots as building load.")
                if any(not 0 <= value < float("inf") for value in values):
                    raise ValueError(f"{label} values must be finite and non-negative.")
        return self


class TelemetryMessage(BaseModel):
    device_id: Annotated[str, StringConstraints(min_length=1, max_length=80, strip_whitespace=True)]
    device_type: Literal["site_meter", "charger"]
    measured_at: datetime | None = None
    power_kw: float | None = Field(default=None, ge=0, le=100000, allow_inf_nan=False)
    energy_kwh: float | None = Field(default=None, ge=0, le=100000000, allow_inf_nan=False)
    voltage_v: float | None = Field(default=None, ge=0, le=100000, allow_inf_nan=False)
    current_a: float | None = Field(default=None, ge=0, le=100000, allow_inf_nan=False)
    charger_state: Literal["idle", "connected", "charging", "complete", "fault", "unknown"] | None = None
    boot_id: Annotated[str, StringConstraints(min_length=1, max_length=80, strip_whitespace=True)] | None = None
    sequence: int | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def require_measurement(self):
        if all(value is None for value in (
            self.power_kw, self.energy_kwh, self.voltage_v,
            self.current_a, self.charger_state,
        )):
            raise ValueError("At least one telemetry measurement or charger state is required.")
        return self


class AssistantMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: Annotated[str, StringConstraints(min_length=1, max_length=4000, strip_whitespace=True)]


class AssistantChatRequest(BaseModel):
    message: Annotated[str, StringConstraints(min_length=1, max_length=2000, strip_whitespace=True)]
    history: list[AssistantMessage] = Field(default_factory=list, max_length=12)


class RescheduleRequest(BaseModel):
    ev_ids_to_reschedule: list[Annotated[str, StringConstraints(min_length=1, max_length=80, strip_whitespace=True)]] = Field(min_length=1, max_length=500)
