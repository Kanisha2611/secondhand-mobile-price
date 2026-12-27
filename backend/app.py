"""Flask API for the used-device normalized price estimator."""

import math
import os
from pathlib import Path

import joblib
import pandas as pd
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

ROOT = Path(__file__).resolve().parent
MODEL_PATH = ROOT / "model" / "price_model.pkl"
DATASET_PATH = ROOT.parent / "dataset" / "used_device_data.csv"
REPORTS_PATH = ROOT.parent / "reports"
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
app = Flask(__name__)
CORS(
    app,
    resources={
        r"/*": {
            "origins": [FRONTEND_ORIGIN, "http://localhost:5173", "http://127.0.0.1:5173"]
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
        app.logger.exception("Could not load the saved used-device model.")
else:
    MODEL_LOAD_ERROR = "ModelFileMissing"


def prepare_row(payload):
    if not isinstance(payload, dict):
        return None, ("Request body must be a JSON object.", 400)
    if artifact is None:
        return None, ("Trained model not found. Run python backend/train_model.py first.", 503)

    metadata = artifact["metadata"]
    missing = [feature for feature in metadata["features"] if feature not in payload]
    if missing:
        return None, ("Some device details are missing.", 400, missing)

    row = {}
    for name in metadata["categorical_features"]:
        value = payload[name]
        if not isinstance(value, str) or value not in metadata["categories"][name]:
            return None, (f"Choose a supported value for {name}.", 400, name)
        row[name] = value

    for name in metadata["numeric_features"]:
        value = payload[name]
        if isinstance(value, bool):
            return None, (f"{name} must be a number.", 400, name)
        try:
            value = float(value)
        except (TypeError, ValueError):
            return None, (f"{name} must be a number.", 400, name)
        if not math.isfinite(value):
            return None, (f"{name} must be finite.", 400, name)
        limits = metadata["numeric_ranges"][name]
        if not limits["min"] <= value <= limits["max"]:
            return None, (f"{name} is outside the range found in the dataset.", 400, name)
        row[name] = value
    return row, None


def error_response(error):
    message, status, *details = error
    response = {"error": message}
    if details:
        response["fields" if isinstance(details[0], list) else "field"] = details[0]
    return jsonify(response), status


def predict_rows(rows):
    frame = pd.DataFrame(rows, columns=artifact["metadata"]["features"])
    values = artifact["pipeline"].predict(frame)
    if any(not math.isfinite(float(value)) for value in values):
        raise ValueError("The model returned an invalid estimate.")
    return [round(float(value), 4) for value in values]


@app.get("/health")
@app.get("/api/health")
def health():
    return jsonify({
        "status": "ok" if artifact is not None else "degraded",
        "model_loaded": artifact is not None,
        "model_file_exists": MODEL_PATH.is_file(),
        "model_load_error": MODEL_LOAD_ERROR,
        "dataset_available": DATASET_PATH.is_file(),
    })


@app.get("/metadata")
@app.get("/api/metadata")
def get_metadata():
    if artifact is None:
        return jsonify({
            "error": "The trained used-device model is unavailable.",
            "model_load_error": MODEL_LOAD_ERROR,
        }), 503
    return jsonify({**artifact["metadata"], "metrics": artifact["metrics"]})


@app.get("/charts/<chart_name>")
@app.get("/api/charts/<chart_name>")
def get_chart(chart_name):
    allowed = {"eda.png", "actual_vs_predicted.png"}
    if chart_name not in allowed or not (REPORTS_PATH / chart_name).is_file():
        return jsonify({"error": "Chart not found. Train the model to generate charts."}), 404
    return send_from_directory(REPORTS_PATH, chart_name, mimetype="image/png")


@app.post("/predict")
@app.post("/api/predict")
def predict():
    row, error = prepare_row(request.get_json(silent=True))
    if error:
        return error_response(error)
    try:
        return jsonify({
            "predicted_price": predict_rows([row])[0],
            "price_unit": artifact["metadata"]["price_unit"],
        })
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 422
    except Exception:
        app.logger.exception("Prediction failed")
        return jsonify({"error": "Prediction failed. Check the device details and try again."}), 500


@app.post("/analysis/depreciation")
@app.post("/api/analysis/depreciation")
def depreciation_analysis():
    row, error = prepare_row(request.get_json(silent=True))
    if error:
        return error_response(error)
    try:
        limits = artifact["metadata"]["numeric_ranges"]["days_used"]
        start, end = int(limits["min"]), int(limits["max"])
        step = max(1, (end - start) // 12)
        days = list(range(start, end + 1, step))
        if not days or days[-1] != end:
            days.append(end)
        rows = [{**row, "days_used": day} for day in days]
        prices = predict_rows(rows)
        return jsonify({"points": [{"days_used": day, "predicted_price": price} for day, price in zip(days, prices)]})
    except Exception:
        app.logger.exception("Usage-time analysis failed")
        return jsonify({"error": "Could not calculate the usage-time analysis."}), 500


@app.post("/analysis/connectivity")
@app.post("/api/analysis/connectivity")
def connectivity_analysis():
    row, error = prepare_row(request.get_json(silent=True))
    if error:
        return error_response(error)
    try:
        values = artifact["metadata"]["categories"].get("5g", [])
        if len(values) < 2:
            return jsonify({"error": "The dataset does not support a 5G comparison."}), 400
        rows = [{**row, "5g": value} for value in values]
        predictions = predict_rows(rows)
        return jsonify({
            "selected_value": row["5g"],
            "items": [{"value": value, "predicted_price": estimate} for value, estimate in zip(values, predictions)],
        })
    except Exception:
        app.logger.exception("Connectivity analysis failed")
        return jsonify({"error": "Could not calculate the 5G comparison."}), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
