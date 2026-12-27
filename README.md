# Used Device Price Score Prediction

A college-level React, Flask, and scikit-learn project. The app predicts the dataset's `normalized_used_price` score from used-device specifications. This target is a normalized dataset value, not a price in rupees or another currency.

## Dataset

The project uses `dataset/used_device_data.csv`, supplied by the project owner. It contains 3,454 records and these 15 columns:

`device_brand`, `os`, `screen_size`, `4g`, `5g`, `rear_camera_mp`, `front_camera_mp`, `internal_memory`, `ram`, `battery`, `weight`, `release_year`, `days_used`, `normalized_used_price`, and `normalized_new_price`.

The model target is `normalized_used_price`. The model inputs are the other 14 columns. Missing numeric values are median-imputed in the saved pipeline, and categories are one-hot encoded. There are no condition or exact phone-model fields in this CSV, so the app does not ask for or claim to analyze them.

## Features

- Prediction from all 14 supported dataset fields.
- A days-used analysis that re-scores one device while varying `days_used`.
- A 5G comparison that re-scores one device with the dataset's `5g` categories.
- Phone-to-phone score comparison.
- Held-out MAE, RMSE, and R2 metrics.
- Permutation-importance chart and four EDA plots.

## Run locally

Install dependencies:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
npm install
```

Train the model and generate charts:

```powershell
python backend/train_model.py
```

Start Flask in one terminal:

```powershell
python backend/app.py
```

Start Vite in another terminal:

```powershell
npm run dev
```

Open the exact local URL printed by Vite (usually `http://localhost:5173`; Vite may select another port if that one is already busy). In development, Vite forwards `/api/*` requests to Flask on port 5000, so the browser and API use the same origin.

## API

- `GET /health` - reports API and model status.
- `GET /metadata` - returns the model's exact input schema, ranges, categories, and metrics.
- `POST /predict` - predicts the normalized used-price score.
- `POST /analysis/depreciation` - returns scores across days-used values.
- `POST /analysis/connectivity` - compares the saved model's `5g` categories.
- `GET /charts/eda.png` and `GET /charts/actual_vs_predicted.png` - generated charts.

The Flask API validates values against the ranges and categories in the trained model artifact. The frontend builds its form from `/metadata` so its inputs stay aligned with that schema.

## Train and test metrics

Run `python backend/train_model.py` to recalculate metrics from the current CSV. The current values are stored in `reports/metrics.json`; MAE and RMSE are measured in normalized dataset-score units. R2 has no units.

## Vercel

The root `vercel.json` configures the Vite build and routes `/api/*` requests to the Flask function at `api/index.py`. The CSV is included in this repository for reproducible training; the running API loads the saved model artifact and does not need to retrain during a request.
