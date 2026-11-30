import pytest
from app import create_app, db

class TestConfig:
    TESTING = True
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    SQLALCHEMY_TRACK_MODIFICATIONS = False

@pytest.fixture()
def client():
    app = create_app(TestConfig)
    with app.test_client() as client:
        yield client
    with app.app_context():
        db.drop_all()

def test_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.get_json()["status"] == "ok"

def test_ev_create_and_list(client):
    response = client.post("/api/evs", json={
        "name": "Test EV", "battery_capacity_kwh": 50, "max_power_kw": 7.2
    })
    assert response.status_code == 201
    assert response.get_json()["name"] == "Test EV"
    listing = client.get("/api/evs")
    assert len(listing.get_json()) == 1

def test_invalid_ev_rejected(client):
    response = client.post("/api/evs", json={
        "name": "Bad EV", "battery_capacity_kwh": -10, "max_power_kw": 7
    })
    assert response.status_code == 400

def test_optimize_endpoint_reports_capacity_respecting_schedule(client):
    response = client.post("/api/schedule/optimize", json={
        "site_limit_kw": 10, "slot_minutes": 60, "building_load_kw": [8, 2],
        "evs": [{"id": "A", "arrival_slot": 0, "departure_slot": 2,
                 "required_energy_kwh": 5, "max_power_kw": 5}]
    })
    assert response.status_code == 200
    body = response.get_json()
    assert body["coordinated_total_load_kw"][0] <= 10
    assert body["metrics"]["total_energy_unmet_kwh"] == pytest.approx(0)
