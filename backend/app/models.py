from datetime import datetime, timezone
from app import db

class EV(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), nullable=False)
    battery_capacity_kwh = db.Column(db.Float, nullable=False)
    max_power_kw = db.Column(db.Float, nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    def to_dict(self):
        return {'id': self.id, 'name': self.name, 'battery_capacity_kwh': self.battery_capacity_kwh, 'max_power_kw': self.max_power_kw}

class SiteConfig(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    site_limit_kw = db.Column(db.Float, nullable=False, default=100.0)
    def to_dict(self):
        return {'site_limit_kw': self.site_limit_kw}

class LoadPoint(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    slot = db.Column(db.Integer, nullable=False, unique=True)
    building_load_kw = db.Column(db.Float, nullable=False)
    def to_dict(self):
        return {'slot': self.slot, 'building_load_kw': self.building_load_kw}
