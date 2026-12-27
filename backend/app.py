"""Flask API for predictions and analyses from the saved model pipeline."""

import math
import os
from pathlib import Path

import joblib
import pandas as pd
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS


ROOT = Path(__file__).resolve().parent
MODEL_PATH = ROOT / "model" / "price_model.pkl"
REPORTS_PATH = ROOT.parent / "reports"
DATASET_PATHS = [
    ROOT.parent / "dataset" / "used_phone_price_prediction_1M.csv",
    ROOT.parent / "src" / "used_phone_price_prediction_1M.csv",
]
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
app = Flask(__name__)
CORS(
    app,
    resources={
        r"/*": {
            "origins": [
                FRONTEND_ORIGIN,
                "http://127.0.0.1:5173",
                "http://localhost:5173",
            ]
        }
    },
)

artifact = None
MODEL_LOAD_ERROR = None
if MODEL_PATH.is_file():
    try:
        artifact = joblib.load(MODEL_PATH)
    except Exception as exc:
        MODEL_LOAD_ERROR = type(exc).__name__
        app.logger.exception("Could not load the saved smartphone price model.")
else:
    MODEL_LOAD_ERROR = "ModelFileMissing"


def prepare_row(payload):
    """Validate a request and return values in the saved feature schema."""
    if not isinstance(payload, dict):
        return None, ("Request body must be a JSON object.", 400)
    if artifact is None:
        return None, ("The trained price model is unavailable on the server.", 503)

    metadata = artifact["metadata"]
    missing = [name for name in metadata["features"] if name not in payload]
    if missing:
        return None, ("Some required smartphone details are missing.", 400, missing)

    row = {}
    for name in metadata["categorical_features"]:
        value = payload[name]
        if not isinstance(value, str) or value not in metadata["categories"][name]:
            return None, (f"Choose a supported value for {name}.", 400, name)
        row[name] = value

    valid_models = metadata.get("models_by_brand", {}).get(row.get("brand"), [])
    if row.get("model") not in valid_models:
        return None, ("Choose a model that matches the selected brand.", 400, "model")

    for name in metadata["numeric_features"]:
        value = payload[name]
        if isinstance(value, bool):
            return None, (f"{name} must be a number.", 400, name)
        try:
            value = float(value)
        except (TypeError, ValueError):
            return None, (f"{name} must be a number.", 400, name)
        if not math.isfinite(value):
            return None, (f"{name} must be a finite number.", 400, name)
        bounds = metadata["numeric_ranges"][name]
        if not bounds["min"] <= value <= bounds["max"]:
            return None, (f"{name} is outside the supported dataset range.", 400, name)
        row[name] = value

    return row, None


def error_response(error):
    message, status, *details = error
    response = {"error": message}
    if details:
        key = "fields" if isinstance(details[0], list) else "field"
        response[key] = details[0]
    return jsonify(response), status


def predict_rows(rows):
    frame = pd.DataFrame(rows, columns=artifact["metadata"]["features"])
    predictions = artifact["pipeline"].predict(frame)
    if any(not math.isfinite(float(value)) or float(value) < 0 for value in predictions):
        raise ValueError("The model returned a non-finite or negative price.")
    return [round(float(value), 2) for value in predictions]


@app.get("/health")
@app.get("/api/health")
def health():
    return jsonify({
        "status": "ok",
        "model_loaded": artifact is not None,
        "model_file_exists": MODEL_PATH.is_file(),
        "model_load_error": MODEL_LOAD_ERROR,
        "dataset_available": any(path.is_file() for path in DATASET_PATHS),
    })


@app.get("/metadata")
@app.get("/api/metadata")
def get_metadata():
    if artifact is None:
        return jsonify({
            "error": "The trained price model is unavailable on the server.",
            "model_load_error": MODEL_LOAD_ERROR,
        }), 503
    return jsonify({**artifact["metadata"], "metrics": artifact["metrics"]})


@app.get("/charts/<chart_name>")
@app.get("/api/charts/<chart_name>")
def get_chart(chart_name):
    allowed_charts = {"eda.png", "actual_vs_predicted.png"}
    if chart_name not in allowed_charts:
        return jsonify({"error": "Chart not found."}), 404
    if not (REPORTS_PATH / chart_name).is_file():
        return jsonify({"error": "Chart not generated yet. Run python backend/train_model.py."}), 404
    return send_from_directory(REPORTS_PATH, chart_name, mimetype="image/png")


@app.post("/predict")
@app.post("/api/predict")
def predict():
    row, error = prepare_row(request.get_json(silent=True))
    if error:
        return error_response(error)
    try:
        estimate = predict_rows([row])[0]
        return jsonify({"predicted_price": estimate, "currency": artifact["metadata"]["currency"]})
    except ValueError as error:
        return jsonify({"error": str(error)}), 422
    except Exception:
        app.logger.exception("Prediction failed")
        return jsonify({"error": "Prediction failed. Please check the details and try again."}), 500


@app.post("/analysis/depreciation")
@app.post("/api/analysis/depreciation")
def depreciation_analysis():
    row, error = prepare_row(request.get_json(silent=True))
    if error:
        return error_response(error)
    try:
        age_range = artifact["metadata"]["numeric_ranges"]["age_months"]
        end_age = int(age_range["max"])
        ages = list(range(0, end_age + 1, 6))
        if not ages or ages[-1] != end_age:
            ages.append(end_age)
        rows = [{**row, "age_months": age} for age in ages]
        prices = predict_rows(rows)
        return jsonify({"points": [{"age_months": age, "predicted_price": price} for age, price in zip(ages, prices)]})
    except ValueError as error:
        return jsonify({"error": str(error)}), 422
    except Exception:
        app.logger.exception("Depreciation analysis failed")
        return jsonify({"error": "Could not calculate the age analysis for these phone details."}), 500


@app.post("/analysis/condition")
@app.post("/api/analysis/condition")
def condition_analysis():
    row, error = prepare_row(request.get_json(silent=True))
    if error:
        return error_response(error)
    try:
        conditions = artifact["metadata"]["categories"]["condition"]
        rows = [{**row, "condition": condition} for condition in conditions]
        prices = predict_rows(rows)
        return jsonify({
            "selected_condition": row["condition"],
            "items": [
                {"condition": condition, "predicted_price": price}
                for condition, price in zip(conditions, prices)
            ],
        })
    except ValueError as error:
        return jsonify({"error": str(error)}), 422
    except Exception:
        app.logger.exception("Condition analysis failed")
        return jsonify({"error": "Could not compare condition estimates for these phone details."}), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
