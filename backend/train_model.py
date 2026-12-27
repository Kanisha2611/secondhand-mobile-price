"""Train and evaluate a Linear Regression model for second-hand smartphone resale prices.

The script uses the dataset in ``dataset/used_phone_price_prediction_1M.csv``
(1,000,000 rows, Indian prices in INR) and saves the complete preprocessing and
prediction pipeline to ``backend/model/price_model.pkl``.
"""

import json
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import pandas as pd
import seaborn as sns
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.inspection import permutation_importance
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

ROOT = Path(__file__).resolve().parent
DATA_PATHS = [
    ROOT.parent / "dataset" / "used_phone_price_prediction_1M.csv",
    ROOT.parent / "src" / "used_phone_price_prediction_1M.csv",
]
MODEL_PATH = ROOT / "model" / "price_model.pkl"
REPORTS_DIR = ROOT.parent / "reports"
TARGET = "resale_price"
CATEGORICAL_FEATURES = ["brand", "model", "condition"]
NUMERIC_FEATURES = [
    "ram_gb",
    "storage_gb",
    "battery_capacity",
    "age_months",
    "battery_health",
    "original_price",
    "screen_cracked",
    "body_damage",
    "repair_history",
    "water_damage",
]
FEATURES = CATEGORICAL_FEATURES + NUMERIC_FEATURES


def load_and_clean_data():
    data_path = next((path for path in DATA_PATHS if path.exists()), None)
    if data_path is None:
        expected = " or ".join(str(path) for path in DATA_PATHS)
        raise FileNotFoundError(f"Dataset not found. Place the CSV at {expected}.")

    df = pd.read_csv(data_path, low_memory=False)
    print("Dataset:", data_path)
    print("Rows:", len(df))
    print("Columns:", len(df.columns))
    print("\nFirst five rows:\n", df.head())

    print("\nDataset information:")
    df.info()

    print("\nMissing values per column:\n", df.isna().sum())
    print("\nDuplicate rows:", df.duplicated().sum())

    missing_columns = sorted(set(FEATURES + [TARGET]) - set(df.columns))
    if missing_columns:
        raise ValueError(f"The dataset is missing required columns: {missing_columns}")

    df = df[FEATURES + [TARGET]].drop_duplicates().copy()

    for column in NUMERIC_FEATURES + [TARGET]:
        df[column] = pd.to_numeric(df[column], errors="coerce")

    for column in CATEGORICAL_FEATURES:
        df[column] = df[column].astype("string").str.strip()
        df.loc[df[column].isin(["", "nan", "None"]), column] = pd.NA

    df = df.dropna(subset=CATEGORICAL_FEATURES + [TARGET])
    df = df[df[TARGET].gt(0)]
    df = df[df["original_price"].gt(0)]
    df = df[df["age_months"].between(0, 240)]
    df = df[df["battery_health"].between(0, 100)]
    df = df[df["ram_gb"].gt(0) & df["storage_gb"].gt(0)]
    df = df[df["storage_gb"].isin([64, 128, 256, 512, 1024])]
    for flag in ["screen_cracked", "body_damage", "repair_history", "water_damage"]:
        df = df[df[flag].isin([0, 1])]

    print("\nRows after cleaning:", len(df))
    if df.empty:
        raise ValueError("No usable records remain after cleaning.")
    return df


def make_pipeline():
    numeric_pipeline = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    categorical_pipeline = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("encoder", OneHotEncoder(handle_unknown="ignore")),
        ]
    )
    preprocessing = ColumnTransformer(
        [
            ("numeric", numeric_pipeline, NUMERIC_FEATURES),
            ("categorical", categorical_pipeline, CATEGORICAL_FEATURES),
        ]
    )
    return Pipeline([("preprocessing", preprocessing), ("regression", LinearRegression())])


def save_eda(df):
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid")

    fig, axes = plt.subplots(2, 2, figsize=(13, 9))
    sns.histplot(df[TARGET], bins=50, ax=axes[0, 0], color="#3978f6")
    axes[0, 0].set(title="Resale price distribution", xlabel="Resale price (INR)", ylabel="Count")

    brand_mean = df.groupby("brand")[TARGET].mean().sort_values(ascending=False)
    sns.barplot(x=brand_mean.values, y=brand_mean.index, ax=axes[0, 1], color="#3978f6")
    axes[0, 1].set(title="Average resale price by brand", xlabel="Average price (INR)", ylabel="Brand")

    plot_sample = df.sample(min(200_000, len(df)), random_state=42)
    sns.scatterplot(
        data=plot_sample,
        x="age_months",
        y=TARGET,
        alpha=0.25,
        s=12,
        ax=axes[1, 0],
        color="#3978f6",
    )
    axes[1, 0].set(title="Phone age vs resale price", xlabel="Age (months)", ylabel="Resale price (INR)")

    sns.stripplot(
        data=plot_sample,
        x="ram_gb",
        y=TARGET,
        alpha=0.25,
        size=2,
        ax=axes[1, 1],
        color="#3978f6",
    )
    axes[1, 1].set(title="RAM vs resale price", xlabel="RAM (GB)", ylabel="Resale price (INR)")

    fig.tight_layout()
    fig.savefig(REPORTS_DIR / "eda.png", dpi=160)
    plt.close(fig)


def save_actual_vs_predicted(y_test, predictions):
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    fig, ax = plt.subplots(figsize=(7, 6))
    sns.scatterplot(x=y_test, y=predictions, s=10, alpha=0.25, ax=ax, color="#3978f6")
    limit = max(float(y_test.max()), float(predictions.max()))
    ax.plot([0, limit], [0, limit], color="#0b5cd5", linewidth=1.5, linestyle="--")
    ax.set(title="Actual vs predicted resale price", xlabel="Actual price (INR)", ylabel="Predicted price (INR)")
    fig.tight_layout()
    fig.savefig(REPORTS_DIR / "actual_vs_predicted.png", dpi=160)
    plt.close(fig)


def main():
    df = load_and_clean_data()
    X, y = df[FEATURES], df[TARGET]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    pipeline = make_pipeline()
    pipeline.fit(X_train, y_train)
    predictions = pipeline.predict(X_test)
    importance_rows = min(10_000, len(X_test))
    importance_sample = X_test.sample(importance_rows, random_state=42)
    importance_target = y_test.loc[importance_sample.index]
    permutation = permutation_importance(
        pipeline,
        importance_sample,
        importance_target,
        scoring="neg_mean_absolute_error",
        n_repeats=3,
        random_state=42,
        n_jobs=1,
    )
    positive_importance = [max(0.0, float(value)) for value in permutation.importances_mean]
    importance_total = sum(positive_importance) or 1.0
    feature_importance = [
        {
            "feature": feature,
            "importance": value / importance_total,
            "mae_increase": float(permutation.importances_mean[index]),
        }
        for index, (feature, value) in enumerate(zip(FEATURES, positive_importance))
    ]
    feature_importance.sort(key=lambda item: item["importance"], reverse=True)

    metrics = {
        "mae": float(mean_absolute_error(y_test, predictions)),
        "rmse": float(mean_squared_error(y_test, predictions) ** 0.5),
        "r2": float(r2_score(y_test, predictions)),
        "training_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
    }

    metadata = {
        "features": FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "numeric_features": NUMERIC_FEATURES,
        "categories": {
            name: sorted(df[name].astype(str).unique().tolist())
            for name in CATEGORICAL_FEATURES
        },
        "models_by_brand": {
            brand: sorted(group["model"].astype(str).unique().tolist())
            for brand, group in df.groupby("brand")
        },
        "numeric_ranges": {
            name: {"min": float(df[name].min()), "max": float(df[name].max())}
            for name in NUMERIC_FEATURES
        },
        "currency": "INR",
        "currency_note": "Displayed as INR for this project; the upstream dataset description does not explicitly document currency.",
        "feature_importance": feature_importance,
    }

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"pipeline": pipeline, "metadata": metadata, "metrics": metrics}, MODEL_PATH)

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (REPORTS_DIR / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    save_eda(df)
    save_actual_vs_predicted(y_test, predictions)

    print("\nHoldout metrics:")
    print(json.dumps(metrics, indent=2))
    print(f"\nSaved model pipeline to {MODEL_PATH}")
    print(f"Saved EDA chart to {REPORTS_DIR / 'eda.png'}")
    print(f"Saved actual vs predicted chart to {REPORTS_DIR / 'actual_vs_predicted.png'}")


if __name__ == "__main__":
    main()
