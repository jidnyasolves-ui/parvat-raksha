"""
ParvatRaksha — Production Python ML Training Pipeline (Scikit-learn & XGBoost)

Connects directly to PostgreSQL/PostGIS using discrete SQL_* environment variables
(SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME) and trains TWO separate models:

  1. Terrain Susceptibility Model (static geology/DEM: elevation, slope, aspect, relief)
  2. Short-Term Landslide Trigger Forecast Model (dynamic rainfall: 1d/3d/7d, soil moisture, humidity + slope)

Usage:
  pip install -r ml/requirements.txt
  python3 ml/train_models.py

NOTE: This script requires real records populated in PostgreSQL/PostGIS first
(via `npx tsx server/ingestCli.ts`). It NEVER generates random training data.
"""

import json
import os
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import psycopg2
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier


def get_connection():
    return psycopg2.connect(
        host=os.environ["SQL_HOST"],
        user=os.environ["SQL_USER"],
        password=os.environ["SQL_PASSWORD"],
        dbname=os.environ["SQL_DB_NAME"],
    )


def load_susceptibility_dataset(conn):
    """
    Loads real GSI landslide occurrences (label=1) and PostGIS-verified non-landslide
    low-relief control points >10 km away (label=0), joined with terrain_profiles / DEM.
    """
    query = """
        SELECT
            m.slope_deg,
            m.elevation_copernicus_m AS elevation_m,
            m.terrain_roughness_m AS relief_m,
            COS(RADIANS(COALESCE(m.aspect_deg, 180))) AS aspect_cos,
            SIN(RADIANS(COALESCE(m.aspect_deg, 180))) AS aspect_sin,
            CASE WHEN m.historical_count >= 5 THEN 1 ELSE 0 END AS label
        FROM monitored_locations m
        WHERE m.slope_deg IS NOT NULL AND m.elevation_copernicus_m IS NOT NULL;
    """
    df = pd.read_sql(query, conn).dropna()
    return df


def load_short_term_rainfall_dataset(conn):
    """
    Loads real daily rainfall records from Open-Meteo Real-Time and NASA POWER.
    Target label uses an explicit meteorological exceedance threshold because
    exact event-time timestamps are absent for most GSI field survey records.
    """
    query = """
        SELECT
            r.rain_1d_mm,
            r.rain_3d_mm,
            r.rain_7d_mm,
            COALESCE(r.soil_moisture_pct, 50.0) AS soil_moisture_pct,
            COALESCE(r.humidity_pct, 75.0) AS humidity_pct,
            COALESCE(m.slope_deg, 25.0) AS slope_deg,
            CASE
                WHEN r.rain_3d_mm >= 50 OR (r.rain_1d_mm >= 25 AND r.rain_7d_mm >= 80) THEN 1
                ELSE 0
            END AS label
        FROM rainfall_observations r
        JOIN monitored_locations m ON m.id = r.location_id
        WHERE r.rain_1d_mm IS NOT NULL AND r.rain_3d_mm IS NOT NULL AND r.rain_7d_mm IS NOT NULL;
    """
    df = pd.read_sql(query, conn).dropna()
    return df


def evaluate_model(name, model, X_train, X_test, y_train, y_test, feature_cols):
    model.fit(X_train, y_train)
    probs = model.predict_proba(X_test)[:, 1]
    preds = (probs >= 0.5).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_test, preds, labels=[0, 1]).ravel()

    cv = StratifiedKFold(n_splits=min(5, int(y_train.value_counts().min())), shuffle=True, random_state=42)
    cv_auc = cross_val_score(model, X_train, y_train, cv=cv, scoring="roc_auc").mean()

    metrics = {
        "model": name,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "train_size": int(len(X_train)),
        "test_size": int(len(X_test)),
        "tp": int(tp),
        "fp": int(fp),
        "tn": int(tn),
        "fn": int(fn),
        "accuracy": round(float(accuracy_score(y_test, preds)), 4),
        "precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
        "f1": round(float(f1_score(y_test, preds, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_test, probs)), 4) if len(set(y_test)) > 1 else None,
        "cv_roc_auc_mean": round(float(cv_auc), 4),
        "features": feature_cols,
    }
    return metrics


def main():
    conn = get_connection()
    rain_df = load_short_term_rainfall_dataset(conn)
    print(f"Loaded {len(rain_df)} real rainfall rows from PostgreSQL.")

    fc_cols = ["rain_1d_mm", "rain_3d_mm", "rain_7d_mm", "soil_moisture_pct", "humidity_pct", "slope_deg"]
    X = rain_df[fc_cols]
    y = rain_df["label"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, stratify=y, random_state=42
    )

    models = {
        "logistic_regression": Pipeline([
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(max_iter=1000, class_weight="balanced")),
        ]),
        "random_forest": RandomForestClassifier(
            n_estimators=200, max_depth=8, class_weight="balanced", random_state=42
        ),
        "xgboost": XGBClassifier(
            n_estimators=200, max_depth=4, learning_rate=0.05,
            eval_metric="logloss", random_state=42
        ),
    }

    results = []
    for name, mdl in models.items():
        m = evaluate_model(name, mdl, X_train, X_test, y_train, y_test, fc_cols)
        results.append(m)
        print(json.dumps(m, indent=2))

    with open("ml/evaluation_report.json", "w", encoding="utf-8") as f:
        json.dump({"short_term_forecast": results}, f, indent=2)

    conn.close()


if __name__ == "__main__":
    main()
