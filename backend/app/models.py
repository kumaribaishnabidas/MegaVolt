from datetime import datetime, timezone
from sqlalchemy import DateTime, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base
class EV(Base):
    __tablename__="evs"
    id:Mapped[int]=mapped_column(Integer,primary_key=True,index=True)
    name:Mapped[str]=mapped_column(String(80),nullable=False)
    battery_capacity_kwh:Mapped[float]=mapped_column(Float,nullable=False)
    max_power_kw:Mapped[float]=mapped_column(Float,nullable=False)
    created_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=lambda:datetime.now(timezone.utc))
class SiteConfig(Base):
    __tablename__="site_config"
    id:Mapped[int]=mapped_column(Integer,primary_key=True)
    site_limit_kw:Mapped[float]=mapped_column(Float,nullable=False,default=100.0)
class LoadPoint(Base):
    __tablename__="load_points"
    id:Mapped[int]=mapped_column(Integer,primary_key=True)
    slot:Mapped[int]=mapped_column(Integer,unique=True,nullable=False)
    building_load_kw:Mapped[float]=mapped_column(Float,nullable=False)
