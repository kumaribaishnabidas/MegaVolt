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


def _hourly_timestamps(count):
    from datetime import datetime, timedelta

    start = datetime(2026, 1, 1)
    return [(start + timedelta(hours=index)).isoformat() for index in range(count)]


def test_rolling_origin_backtest_uses_successive_future_only_windows():
    from app.forecasting import rolling_origin_backtest

    timestamps = _hourly_timestamps(28)
    values = [10 + index * 0.2 + (index % 3) for index in range(28)]
    result = rolling_origin_backtest(timestamps, values, min_train_size=12, horizon=4)

    assert result["method"] == "expanding_window_rolling_origin"
    assert result["fold_count"] == 4
    assert result["observations_evaluated"] == 16
    assert result["folds"][0]["training_slots"] == 12
    assert result["folds"][0]["test_slots"] == 4
    assert result["folds"][0]["train_end"] < result["folds"][0]["test_start"]
    assert result["folds"][1]["training_slots"] == 16
    assert result["folds"][1]["test_start"] == timestamps[16]
    assert result["linear_trend"]["mae_kw"] >= 0
    assert result["persistence_baseline"]["rmse_kw"] >= 0
    assert 0 <= result["linear_trend"]["smape_percent"] <= 200


def test_rolling_origin_first_fold_is_independent_of_future_observations():
    from app.forecasting import rolling_origin_backtest

    timestamps = _hourly_timestamps(24)
    values = [float(20 + index % 5) for index in range(24)]
    changed_future = values[:16] + [900.0] * 8
    first = rolling_origin_backtest(timestamps, values, 12, 4)["folds"][0]
    second = rolling_origin_backtest(timestamps, changed_future, 12, 4)["folds"][0]
    assert first == second


def test_rolling_origin_rejects_non_chronological_or_misaligned_history():
    from app.forecasting import rolling_origin_backtest

    timestamps = _hourly_timestamps(20)
    values = [float(index) for index in range(20)]
    with pytest.raises(ValueError, match="strictly increasing"):
        rolling_origin_backtest(timestamps[:5] + [timestamps[4]] + timestamps[6:], values)
    with pytest.raises(ValueError, match="aligned"):
        rolling_origin_backtest(timestamps, values[:-1])


def test_rolling_origin_smape_handles_zero_load_slots():
    from app.forecasting import rolling_origin_backtest

    timestamps = _hourly_timestamps(20)
    result = rolling_origin_backtest(timestamps, [0.0] * 20, 12, 4)
    assert result["linear_trend"]["smape_percent"] == 0
    assert result["persistence_baseline"]["smape_percent"] == 0


def test_rolling_origin_requires_enough_training_and_test_history():
    from app.forecasting import rolling_origin_backtest

    with pytest.raises(ValueError, match="At least 15"):
        rolling_origin_backtest(_hourly_timestamps(14), [1.0] * 14)
    with pytest.raises(ValueError, match="min_train_size"):
        rolling_origin_backtest(_hourly_timestamps(20), [1.0] * 20, min_train_size=2)


def test_forecast_rejects_boolean_load_values():
    with pytest.raises(ValueError, match="cannot be booleans"):
        forecast_load_profile([True] + [10.0] * 11)


def test_forecast_rejects_boolean_horizon():
    with pytest.raises(ValueError, match="horizon"):
        forecast_load_profile([10.0] * 12, horizon=True)


def test_rolling_origin_rejects_boolean_load_values():
    from app.forecasting import rolling_origin_backtest

    with pytest.raises(ValueError, match="cannot be booleans"):
        rolling_origin_backtest(_hourly_timestamps(20), [True] + [10.0] * 19)
