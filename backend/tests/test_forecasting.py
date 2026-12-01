import pytest

from app.forecasting import forecast_load_profile


def test_forecast_includes_non_negative_heuristic_uncertainty_band():
    result = forecast_load_profile([10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21], horizon=3)
    interval = result["forecast_interval"]
    assert interval["nominal_coverage_percent"] == 80
    assert len(interval["lower_kw"]) == 3
    assert len(interval["upper_kw"]) == 3
    assert all(low <= forecast <= high for low, forecast, high in zip(
        interval["lower_kw"], result["forecast_kw"], interval["upper_kw"]
    ))


def test_forecast_interval_is_labelled_as_heuristic_not_calibrated():
    result = forecast_load_profile([10, 12, 11, 13, 12, 14, 13, 15, 14, 16, 15, 17])
    assert "not a calibrated" in result["forecast_interval"]["caveat"]


def test_forecast_rejects_invalid_horizon():
    with pytest.raises(ValueError, match="horizon"):
        forecast_load_profile([float(value) for value in range(12)], horizon=25)
