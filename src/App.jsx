import { useEffect, useState } from 'react'
import Navbar from './components/Navbar'
import PredictionForm from './components/PredictionForm'
import PredictionResult from './components/PredictionResult'
import { ConnectivityComparisonChart, DepreciationChart, FeatureImportanceChart, PriceComparison } from './components/AnalysisCharts'
import './App.css'

const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

async function readApiResponse(response) {
  const body = await response.text()
  let data
  try {
    data = body ? JSON.parse(body) : null
  } catch {
    const detail = body.trim().slice(0, 180)
    throw new Error(
      `The prediction API returned a non-JSON response (HTTP ${response.status}). ` +
      (detail || 'Check that Flask is running and the Vite /api proxy can reach it.'),
    )
  }
  if (!response.ok) {
    throw new Error(data?.error || `The prediction API returned HTTP ${response.status}.`)
  }
  if (data === null) throw new Error('The prediction API returned an empty response. Check that Flask is running.')
  return data
}

function ArrowIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function App() {
  const [metadata, setMetadata] = useState(null)
  const [connectionError, setConnectionError] = useState('')
  const [formError, setFormError] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [apiStatus, setApiStatus] = useState('checking')
  const [connectionRetry, setConnectionRetry] = useState(0)
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [depreciation, setDepreciation] = useState([])
  const [connectivityComparison, setConnectivityComparison] = useState([])
  const [selected5g, setSelected5g] = useState('')
  const [lastInput, setLastInput] = useState(null)
  const [comparisonOpen, setComparisonOpen] = useState(false)
  const [comparisonInput, setComparisonInput] = useState(null)
  const [comparisonResult, setComparisonResult] = useState(null)
  const [comparisonLoading, setComparisonLoading] = useState(false)
  const [comparisonError, setComparisonError] = useState('')

  useEffect(() => {
    let active = true
    async function loadMetadata() {
      try {
        const response = await fetch(`${API_URL}/metadata`)
        const data = await readApiResponse(response)
        if (!data.features || !data.numeric_ranges || !data.categories) {
          throw new Error('The model response is missing its input schema. Restart Flask and reload the page.')
        }
        if (active) {
          setMetadata(data)
          setApiStatus('online')
          setConnectionError('')
        }
      } catch (error) {
        if (active) {
          setApiStatus('offline')
          setConnectionError(error instanceof TypeError
            ? `Cannot reach Flask at ${API_URL}. Make sure the backend terminal is running, then retry.`
            : error.message || 'Could not load the trained model details.')
        }
      }
    }
    loadMetadata()
    return () => { active = false }
  }, [connectionRetry])

  async function predict(values) {
    setLoading(true)
    setFormError('')
    setResult(null)
    try {
      const response = await fetch(`${API_URL}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      const data = await readApiResponse(response)
      setResult(data)
      setLastInput(values)
      setComparisonResult(null)
      setComparisonInput(null)
      setComparisonOpen(false)
      setApiStatus('online')
      setAnalysisLoading(true)
      setAnalysisError('')
      try {
        const [ageResponse, connectivityResponse] = await Promise.all([
          fetch(`${API_URL}/analysis/depreciation`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) }),
          fetch(`${API_URL}/analysis/connectivity`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) }),
        ])
        const [ageData, connectivityData] = await Promise.all([
          readApiResponse(ageResponse),
          readApiResponse(connectivityResponse),
        ])
        setDepreciation(ageData.points)
        setConnectivityComparison(connectivityData.items)
        setSelected5g(connectivityData.selected_value)
      } catch (error) {
        setAnalysisError(error.message || 'Could not calculate the model analyses.')
      } finally {
        setAnalysisLoading(false)
      }
      window.setTimeout(() => document.getElementById('estimate-result')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80)
    } catch (error) {
      setApiStatus('offline')
      setFormError(error.message || 'Could not connect to the prediction service. Check that Flask is running.')
    } finally {
      setLoading(false)
    }
  }

  async function comparePhone(values) {
    setComparisonLoading(true)
    setComparisonError('')
    try {
      const response = await fetch(`${API_URL}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      const data = await readApiResponse(response)
      setComparisonInput(values)
      setComparisonResult(data)
    } catch (error) {
      setComparisonError(error.message || 'Could not reach the prediction service.')
    } finally {
      setComparisonLoading(false)
    }
  }

  function toggleComparison() {
    if (!comparisonOpen && lastInput && metadata && !comparisonInput) {
      setComparisonInput({ ...lastInput })
    }
    setComparisonOpen((open) => !open)
  }

  const metricItems = [
    { value: '01', label: 'Clear estimate', icon: 'A' },
    { value: String(metadata?.features.length ?? '?'), label: 'Dataset inputs', icon: 'DB' },
    { value: 'ML', label: 'Linear Regression', icon: 'ML' },
    { value: 'SCORE', label: 'Normalized estimate', icon: 'S' },
  ]
  const modelMetrics = metadata?.metrics

  return (
    <>
      <Navbar />
      <main>
        <section className="hero-section" id="home">
          <div className="hero-copy">
            <div className="hero-kicker"><span className={`status-dot ${apiStatus}`} />{apiStatus === 'online' ? 'MODEL READY' : apiStatus === 'checking' ? 'CONNECTING TO MODEL' : 'PREDICTION SERVICE OFFLINE'}</div>
            <h1>Good phones<br />deserve <span>a second</span><br /><span>a good price.</span></h1>
            <p className="hero-description">Get a considered resale estimate for your smartphone, powered by machine learning and the details that matter.</p>
            <div className="hero-actions">
              <a className="primary-button" href="#predict">Estimate your phone <ArrowIcon /></a>
              <a className="text-link" href="#about">How it works <span aria-hidden="true">↓</span></a>
            </div>
            <div className="hero-note"><span className="avatar-stack"><i>R</i><i>IDX</i><i>ML</i></span><span>A simple estimate.<br /><strong>A smarter next step.</strong></span></div>
          </div>
          <div className="hero-visual" aria-label="Illustration of a smartphone with a resale value estimate">
            <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
            <div className="visual-tag tag-top"><span className="tag-mini-icon">↗</span><span><small>YOUR PHONE,</small><strong>REVALUED.</strong></span></div>
            <div className="visual-phone"><div className="phone-camera"><i /><i /><i /></div><div className="phone-screen"><div className="screen-top"><span>revalue.</span><span>●●●</span></div><div className="screen-label">MODEL ESTIMATE</div><div className="screen-value screen-placeholder">YOUR PRICE</div><div className="screen-chart"><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /></div><div className="screen-foot"><span>Based on your device</span><span>Model ready</span></div></div><div className="phone-side-button" /></div>
            <div className="visual-tag tag-bottom"><span className="tag-check">✓</span><span><small>BUILT WITH</small><strong>REAL MODEL INPUTS</strong></span></div>
            <div className="visual-star star-one">✳</div><div className="visual-star star-two">✦</div>
          </div>
        </section>

        <section className="proof-strip" aria-label="Project highlights">
          {metricItems.map((item) => <div className="proof-item" key={item.label}><span className="proof-symbol">{item.icon}</span><span className="proof-value">{item.value}</span><span className="proof-label">{item.label}</span></div>)}
        </section>

        <section className="insights-section" id="insights">
          <div className="insights-heading">
            <div><p className="eyebrow">THE DATA BEHIND THE ESTIMATE</p><h2>What the model<br /><span>learned from.</span></h2></div>
            <p>Explore the training data patterns and compare the model’s predictions with held-out prices. These charts are generated by the Python training script.</p>
          </div>
          <div className="chart-grid">
            <figure className="chart-card chart-wide"><figcaption><span>01 / EXPLORATORY ANALYSIS</span><strong>Used-device dataset patterns</strong></figcaption><img src={`${API_URL}/charts/eda.png`} alt="Charts showing normalized used-price score distribution, brand differences, days used, and RAM." loading="lazy" /></figure>
            <figure className="chart-card chart-model"><figcaption><span>02 / MODEL CHECK</span><strong>Actual score vs model estimate</strong></figcaption><img src={`${API_URL}/charts/actual_vs_predicted.png`} alt="Actual normalized used-price scores compared with Linear Regression estimates on the test split." loading="lazy" /><p>A closer scatter along the dashed line means estimates are closer to actual test scores.</p></figure>
          </div>
          <FeatureImportanceChart items={metadata?.feature_importance || []} />
          {lastInput ? <div className="personal-analysis">
            <div className="personal-analysis-heading"><div><p className="eyebrow">BASED ON YOUR PHONE</p><h3>Explore the estimate</h3></div>{analysisLoading && <span className="analysis-loading"><i />Recalculating model estimates...</span>}</div>
            {analysisError ? <div className="form-error" role="alert">{analysisError}</div> : <div className="personal-analysis-grid"><DepreciationChart points={depreciation} /><ConnectivityComparisonChart items={connectivityComparison} selectedValue={selected5g} /></div>}
          </div> : <p className="analysis-prompt">Run a prediction to see usage-time and 5G comparisons for your selected device.</p>}
          <div className="chart-disclaimer">Charts summarize the supplied dataset and one fixed train/test split; they do not guarantee a current marketplace price.</div>
        </section>

        <section className="predict-section" id="predict">
          <div className="section-heading">
            <div><p className="eyebrow">THE PHONE ESTIMATOR</p><h2>Let’s find its<br /><span>next value.</span></h2></div>
            <p className="section-intro">A few quick details help the model understand what your phone is worth today. It takes less than a minute.</p>
          </div>
          <div className="predict-layout">
            <div className="form-card">
              {metadata ? <PredictionForm metadata={metadata} onPredict={predict} loading={loading} error={formError} /> : (
                <div className="connection-panel" role="status">
                  <span className="connection-icon">⌁</span><h3>Waiting for the model</h3><p>{connectionError || 'Loading the supported phone details from the prediction service.'}</p>
                  <div className="terminal-note"><span>1</span><code>python backend/app.py</code></div>
                  <button className="retry-button" type="button" onClick={() => { setApiStatus('checking'); setConnectionRetry((attempt) => attempt + 1) }}>Try connecting again <span>↻</span></button>
                </div>
              )}
            </div>
            <div id="estimate-result" className="result-slot"><PredictionResult result={result} /></div>
          </div>
          {result && lastInput && <div className="compare-launch"><div><span>PRICE COMPARISON</span><strong>Curious how another device compares?</strong></div><button className="secondary-button" type="button" onClick={toggleComparison}>{comparisonOpen ? 'Close comparison' : 'Compare another device'} <span aria-hidden="true">&rarr;</span></button></div>}
          {comparisonOpen && metadata && lastInput && <div className="comparison-panel">
            <div className="comparison-panel-heading"><div><p className="eyebrow">SIDE BY SIDE</p><h3>Compare two devices</h3><p>Device A keeps its score. Change Device B details and ask the same model to score it.</p></div><div className="comparison-status">Same trained model · same dataset</div></div>
            <div className="comparison-form-wrap"><PredictionForm metadata={metadata} initialValues={comparisonInput || lastInput} idPrefix="comparison-" heading="Device B details" subheading="Edit any supported detail for the comparison." onPredict={comparePhone} loading={comparisonLoading} error={comparisonError} submitLabel="Estimate device B" /></div>
            <PriceComparison first={result} second={comparisonResult} firstInput={lastInput} secondInput={comparisonInput} />
          </div>}
          <div className="form-bottom-note"><span>✳</span> Estimates are based on model patterns and aren’t a guaranteed offer.</div>
        </section>

        <section className="about-section" id="about">
          <div className="about-topline"><p className="eyebrow">A LITTLE ABOUT THE PROJECT</p><span className="about-index">PROJECT / 001</span></div>
          <div className="about-layout"><h2>A little data.<br />A lot more <span>clarity.</span></h2><div className="about-copy"><p>This college project uses device specifications and usage time from the supplied CSV to estimate its normalized used-price score. A Linear Regression model learns from those records, then the website sends device details to a Flask API.</p><p>The form follows the saved model schema and includes only supported dataset fields.</p><p className="data-note">The target is a normalized score, not a currency amount. Treat the result as an estimate on the dataset scale.</p></div></div>
          {modelMetrics && <div className="model-metrics"><div className="metrics-label"><span className="status-dot online" />MODEL EVALUATION<span className="metrics-subtitle">Held-out test split | {modelMetrics.test_rows.toLocaleString()} records</span></div><div className="metric-cell"><span>MAE | normalized score</span><strong>{modelMetrics.mae.toFixed(3)}</strong></div><div className="metric-cell"><span>RMSE | normalized score</span><strong>{modelMetrics.rmse.toFixed(3)}</strong></div><div className="metric-cell"><span>R2 score</span><strong>{(modelMetrics.r2 * 100).toFixed(1)}%</strong></div></div>}
          <div className="tech-row"><span>BUILT WITH</span><div><b>React</b><i /> <b>Vite</b><i /> <b>Python</b><i /> <b>Scikit-learn</b><i /> <b>Flask</b></div><a href="#predict">Try the estimator <span>↗</span></a></div>
        </section>
      </main>
      <footer className="site-footer"><a className="brand" href="#home"><span className="brand-mark"><svg viewBox="0 0 24 24" fill="none"><rect x="6.2" y="2.8" width="11.6" height="18.4" rx="3" stroke="currentColor" strokeWidth="1.8" /><path d="M10 5.8h4M11 18.2h2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></span><span>revalue<span className="brand-period">.</span></span></a><p>Second-Hand Smartphone Price Prediction <span>·</span> College ML Project</p><a href="#home">Back to top ↑</a></footer>
    </>
  )
}

export default App
