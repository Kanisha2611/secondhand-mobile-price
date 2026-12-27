"""Train a Linear Regression pipeline from the supplied used-device CSV."""

import json
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

ROOT = Path(__file__).resolve().parent
DATA_PATH = ROOT.parent / "dataset" / "used_device_data.csv"
MODEL_PATH = ROOT / "model" / "price_model.pkl"
REPORTS_DIR = ROOT.parent / "reports"
TARGET = "normalized_used_price"
CATEGORICAL_FEATURES = ["device_brand", "os", "4g", "5g"]
NUMERIC_FEATURES = [
    "screen_size",
    "rear_camera_mp",
    "front_camera_mp",
    "internal_memory",
    "ram",
    "battery",
    "weight",
    "release_year",
    "days_used",
    "normalized_new_price",
]
FEATURES = CATEGORICAL_FEATURES + NUMERIC_FEATURES


def load_and_clean_data():
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Dataset not found: {DATA_PATH}")

    df = pd.read_csv(DATA_PATH, low_memory=False)
    print(f"Dataset: {DATA_PATH}")
    print(f"Rows: {len(df):,}; columns: {len(df.columns)}")
    print("Missing values before cleaning:\n", df.isna().sum().to_string())
    print("Duplicate rows:", int(df.duplicated().sum()))

    required = set(FEATURES + [TARGET])
    missing = sorted(required - set(df.columns))
    if missing:
        raise ValueError(f"The dataset is missing required columns: {missing}")

    df = df[FEATURES + [TARGET]].drop_duplicates().copy()
    for column in NUMERIC_FEATURES + [TARGET]:
        df[column] = pd.to_numeric(df[column], errors="coerce")
        df[column] = df[column].replace([np.inf, -np.inf], np.nan)
    for column in CATEGORICAL_FEATURES:
        df[column] = df[column].astype("string").str.strip()
        df.loc[df[column].isin(["", "nan", "None"]), column] = pd.NA

    df = df.dropna(subset=CATEGORICAL_FEATURES + [TARGET])
    df = df[df[TARGET] > 0]
    for column in ["screen_size", "internal_memory", "ram", "battery", "weight"]:
        df.loc[df[column] <= 0, column] = np.nan
    df.loc[df["days_used"] < 0, "days_used"] = np.nan
    df.loc[df["release_year"] < 1980, "release_year"] = np.nan

    if len(df) < 20:
        raise ValueError(f"Only {len(df)} valid rows remain; at least 20 are needed to train.")
    print(f"Rows after cleaning: {len(df):,}")
    print("Missing model inputs are imputed inside the training pipeline.")
    return df


def make_pipeline():
    numeric = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    categorical = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("encoder", OneHotEncoder(handle_unknown="ignore")),
        ]
    )
    preprocessing = ColumnTransformer(
        [
            ("numeric", numeric, NUMERIC_FEATURES),
            ("categorical", categorical, CATEGORICAL_FEATURES),
        ]
    )
    return Pipeline([("preprocessing", preprocessing), ("regression", LinearRegression())])


def save_eda(df):
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid")
    fig, axes = plt.subplots(2, 2, figsize=(13, 9))

    sns.histplot(df[TARGET], bins=35, ax=axes[0, 0], color="#3978f6")
    axes[0, 0].set(title="Used-price score distribution", xlabel="Normalized used-price score", ylabel="Devices")

    brand_means = df.groupby("device_brand")[TARGET].mean().sort_values(ascending=False).head(15)
    sns.barplot(x=brand_means.values, y=brand_means.index, ax=axes[0, 1], color="#3978f6")
    axes[0, 1].set(title="Average used-price score by brand", xlabel="Mean normalized score", ylabel="Brand")

    sample = df.sample(min(3000, len(df)), random_state=42)
    sns.scatterplot(data=sample, x="days_used", y=TARGET, alpha=0.4, s=16, ax=axes[1, 0], color="#3978f6")
    axes[1, 0].set(title="Usage time vs used-price score", xlabel="Days used", ylabel="Normalized used-price score")

    sns.scatterplot(data=sample, x="ram", y=TARGET, alpha=0.4, s=16, ax=axes[1, 1], color="#3978f6")
    axes[1, 1].set(title="RAM vs used-price score", xlabel="RAM (dataset units)", ylabel="Normalized used-price score")

    fig.tight_layout()
    fig.savefig(REPORTS_DIR / "eda.png", dpi=160)
    plt.close(fig)


def save_actual_vs_predicted(actual, predicted):
    fig, ax = plt.subplots(figsize=(7, 6))
    sns.scatterplot(x=actual, y=predicted, s=18, alpha=0.5, ax=ax, color="#3978f6")
    low = min(float(actual.min()), float(predicted.min()))
    high = max(float(actual.max()), float(predicted.max()))
    ax.plot([low, high], [low, high], color="#0b5cd5", linewidth=1.5, linestyle="--")
    ax.set(
        title="Actual vs predicted used-price score",
        xlabel="Actual normalized used-price score",
        ylabel="Predicted normalized used-price score",
    )
    fig.tight_layout()
    fig.savefig(REPORTS_DIR / "actual_vs_predicted.png", dpi=160)
    plt.close(fig)


def main():
    df = load_and_clean_data()
    X = df[FEATURES]
    y = df[TARGET]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    pipeline = make_pipeline()
    pipeline.fit(X_train, y_train)
    predictions = pipeline.predict(X_test)

    sample_count = min(1000, len(X_test))
    sample = X_test.sample(sample_count, random_state=42)
    permutation = permutation_importance(
        pipeline,
        sample,
        y_test.loc[sample.index],
        scoring="neg_mean_absolute_error",
        n_repeats=3,
        random_state=42,
        n_jobs=1,
    )
    importance_values = [max(0.0, float(value)) for value in permutation.importances_mean]
    total = sum(importance_values) or 1.0
    feature_importance = [
        {
            "feature": feature,
            "importance": value / total,
            "mae_increase": float(permutation.importances_mean[index]),
        }
        for index, (feature, value) in enumerate(zip(FEATURES, importance_values))
    ]
    feature_importance.sort(key=lambda item: item["importance"], reverse=True)

    metrics = {
        "mae": float(mean_absolute_error(y_test, predictions)),
        "rmse": float(mean_squared_error(y_test, predictions) ** 0.5),
        "r2": float(r2_score(y_test, predictions)),
        "training_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "target": TARGET,
        "target_unit": "normalized dataset score",
    }
    metadata = {
        "features": FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "numeric_features": NUMERIC_FEATURES,
        "categories": {name: sorted(df[name].astype(str).unique().tolist()) for name in CATEGORICAL_FEATURES},
        "numeric_ranges": {
            name: {"min": float(df[name].min()), "max": float(df[name].max())}
            for name in NUMERIC_FEATURES
        },
        "numeric_defaults": {name: float(df[name].median()) for name in NUMERIC_FEATURES},
        "integer_features": [
            name for name in NUMERIC_FEATURES if bool(np.allclose(df[name].dropna() % 1, 0))
        ],
        "currency": None,
        "price_unit": "normalized dataset score",
        "target": TARGET,
        "feature_importance": feature_importance,
    }

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump({"pipeline": pipeline, "metadata": metadata, "metrics": metrics}, MODEL_PATH)
    (REPORTS_DIR / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    save_eda(df)
    save_actual_vs_predicted(y_test, predictions)

    print("\nHoldout metrics (normalized dataset score):")
    print(json.dumps(metrics, indent=2))
    print(f"Saved model: {MODEL_PATH}")
    print(f"Saved charts: {REPORTS_DIR}")


if __name__ == "__main__":
    main()
