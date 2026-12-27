# Second-Hand Smartphone Price Prediction

A beginner-friendly college machine learning project. Enter a phone's specifications and condition to get an estimated resale price from a trained scikit-learn Linear Regression pipeline served by a Flask API and shown in a React + Vite + Tailwind website.

## What it does

- Smartphone prediction form: brand, model, condition, RAM, storage, age, battery health, original price, and damage flags.
- "Estimate my phone" button sends the details to Flask `POST /predict`.
- Flask loads the saved pipeline (`backend/model/price_model.pkl`) and returns the predicted resale price in INR.
- Result card shows the estimate; loading and error states included.
- About section and navigation.

## Technology stack

- Frontend: React.js + Vite + Tailwind CSS (plain CSS here), JavaScript
- Backend: Python + Flask + Flask-CORS
- Machine Learning: scikit-learn, Linear Regression, Pandas, NumPy, Joblib
- Visualization: Matplotlib, Seaborn (EDA charts generated during training)
- No database, no authentication, no external API, no deep learning

## Dataset

Training uses `dataset/used_phone_price_prediction_1M.csv` (1,000,000 rows, 28 columns). It contains real listing values with the target column `resale_price`. The source does not document the collection method or explicitly state a currency; this project displays prices in INR as a convention and does not claim the records are verified completed transactions.

Used model inputs (all present in the CSV):

| Input | CSV column | Type |
| --- | --- | --- |
| Brand | `brand` | Category |
| Model | `model` | Category (filtered by brand) |
| Condition | `condition` | Category |
| RAM | `ram_gb` | Number, GB |
| Storage | `storage_gb` | Number, GB |
| Battery capacity | `battery_capacity` | Number, mAh |
| Phone age | `age_months` | Number, months |
| Battery health | `battery_health` | Number, percent |
| Original price | `original_price` | Number |
| Cracked screen | `screen_cracked` | Yes / no |
| Body damage | `body_damage` | Yes / no |
| Repair history | `repair_history` | Yes / no |
| Water damage | `water_damage` | Yes / no |

Target: `resale_price`.

## Project layout

```text
smartphone-price-prediction/
├── dataset/used_phone_price_prediction_1M.csv   # training data (gitignored, 121 MB)
├── backend/
│   ├── app.py                      # Flask API: GET /health, GET /metadata, POST /predict
│   ├── train_model.py              # clean, train, evaluate, save pipeline + EDA charts
│   ├── requirements.txt            # Python dependencies
│   └── model/price_model.pkl       # saved pipeline + metadata (created by train_model.py)
├── src/                            # React + Vite frontend
│   ├── App.jsx, main.jsx, index.css, App.css
│   └── components/Navbar.jsx, PredictionForm.jsx, PredictionResult.jsx
├── reports/                        # metrics.json, eda.png, actual_vs_predicted.png
├── package.json, vite.config.js, vercel.json
├── .gitignore
└── README.md
```

## Run locally

Train the model and start the API:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
python backend\train_model.py
python backend\app.py
```

`train_model.py` prints dataset info, missing values, duplicates, cleans invalid rows, splits 80/20, fits the preprocessing + Linear Regression pipeline, and saves `backend/model/price_model.pkl`, `reports/metrics.json`, and EDA charts.

Start the website in a second terminal:

```powershell
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. In development, the frontend calls Flask directly at `http://127.0.0.1:5000`; in production it calls the same-origin `/api` routes configured in `vercel.json`.

## API

- `GET /health` — whether the saved model loaded.
- `GET /metadata` — model schema, categories, numeric ranges, currency, metrics.
- `POST /predict` — accepts the 13 model fields as JSON, validates them, returns `predicted_price` and `currency`.

## Model evaluation

Holdout metrics (800k train / 200k test), regenerate with `python backend\train_model.py`:

- MAE ≈ ₹6,509
- RMSE ≈ ₹8,803
- R² ≈ 0.72

Linear Regression is a simple baseline; estimates are educational and may differ from current local sale prices.

## Deployment

### GitHub

1. Create an empty repository on GitHub (do not initialize with a README).
2. In this folder:

   ```powershell
   git init
   git add .
   git commit -m "Initial commit: smartphone price prediction project"
   git branch -M main
   git remote add origin https://github.com/<your-user>/<your-repo>.git
   git push -u origin main
   ```

   The 121 MB dataset CSV and the trained `.pkl` are gitignored; recipients run `train_model.py` after placing the CSV in `dataset/`.

### Frontend on Vercel

1. Install the Vercel CLI: `npm i -g vercel` (or run `npx vercel`).
2. From the project root: `vercel` and follow the login/link prompts.
3. Vercel detects Vite from `package.json`/`vite.config.js` and builds `dist`.
4. Set the `VITE_API_URL` environment variable in the Vercel project settings to your deployed backend URL so the frontend can call `POST /predict`.

### Backend

Flask is a Python server, so it is not deployed to Vercel. Host `backend/app.py` on a Python-capable service (e.g. Render, Railway, Fly.io) and point `VITE_API_URL` at that URL. The backend reads `price_model.pkl`, which you regenerate by running `train_model.py` on the host (or bundle it with the repo).

## Checks

```powershell
npm run build
npm run lint
Invoke-RestMethod http://127.0.0.1:5000/health
Invoke-RestMethod http://127.0.0.1:5000/metadata
```

## Caveats

- The dataset source is not independently verified; treat results as educational estimates.
- Negative predictions can occur for extreme input combinations; the API returns an error when no valid price is produced.
- Model options are filtered by the selected brand to match trained pairs.
