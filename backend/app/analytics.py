"""Load-profile summaries using the approved Pandas and NumPy stack."""
import numpy as np
import pandas as pd

def summarize_load_profile(values):
    if not values:
        return {"slot_count": 0, "peak_kw": 0.0, "average_kw": 0.0, "p95_kw": 0.0}
    series = pd.Series(values, dtype="float64")
    if not np.isfinite(series.to_numpy()).all() or (series < 0).any():
        raise ValueError("Load values must be finite and non-negative.")
    return {"slot_count": int(series.size), "peak_kw": float(np.max(series.to_numpy())),
            "average_kw": float(np.mean(series.to_numpy())), "p95_kw": float(np.percentile(series.to_numpy(), 95))}
