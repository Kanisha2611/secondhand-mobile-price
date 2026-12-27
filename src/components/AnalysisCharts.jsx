function score(value) {
  return Number(value).toFixed(2)
}

export function FeatureImportanceChart({ items = [] }) {
  const ranked = [...items]
    .sort((a, b) => Number(b.importance ?? b.value ?? 0) - Number(a.importance ?? a.value ?? 0))
    .slice(0, 10)
  const maximum = Math.max(...ranked.map((item) => Number(item.importance ?? item.value ?? 0)), 0.0001)

  return (
    <section className="feature-importance-card chart-card" aria-labelledby="importance-title">
      <div className="analysis-card-heading">
        <div><span>03 / MODEL EXPLANATION</span><h3 id="importance-title">What influences the estimate?</h3></div>
        <div className="importance-key"><i />Permutation importance</div>
      </div>
      <p className="analysis-explanation">Importance shows how much model error rises when a feature is shuffled in the held-out data. Larger values indicate stronger influence in this evaluation.</p>
      {ranked.length ? <div className="importance-list">
        {ranked.map((item) => {
          const value = Number(item.importance ?? item.value ?? 0)
          return <div className="importance-row" key={item.feature ?? item.name}>
            <span>{item.feature ?? item.name}</span>
            <div className="importance-track"><i style={{ width: `${Math.max(2, value / maximum * 100)}%` }} /></div>
            <strong>{(value * 100).toFixed(1)}%</strong>
          </div>
        })}
      </div> : <p className="analysis-explanation">Feature importance will appear when model metadata is available.</p>}
      <p className="importance-caveat">Permutation importance measures predictive influence, not causation. Results can vary across datasets.</p>
    </section>
  )
}

export function DepreciationChart({ points = [] }) {
  const values = points.map((point) => Number(point.predicted_price)).filter(Number.isFinite)
  if (!points.length || !values.length) return <section className="analysis-chart-card"><h3>Estimated price by age</h3><p>Run a prediction to see the model’s age analysis.</p></section>

  const width = 520
  const height = 190
  const left = 42
  const right = width - 12
  const top = 14
  const bottom = height - 30
  const min = Math.min(...values)
  const max = Math.max(...values)
  const spread = max - min || 1
  const coords = points.map((point, index) => ({
    x: left + (points.length === 1 ? 0 : index * (right - left) / (points.length - 1)),
    y: bottom - ((Number(point.predicted_price) - min) / spread) * (bottom - top),
  }))
  const line = coords.map(({ x, y }) => `${x},${y}`).join(' ')
  const firstAge = Number(points[0].days_used ?? 0)
  const lastAge = Number(points[points.length - 1].days_used ?? 0)

  return <section className="analysis-chart-card">
    <div className="analysis-card-heading"><div><span>MODEL ESTIMATES</span><h3>Estimate by days used</h3></div><span className="chart-context">Other details held constant</span></div>
    <svg className="line-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Line chart of normalized used-price estimate by days used">
      {[0, 1, 2, 3].map((step) => {
        const y = top + step * (bottom - top) / 3
        const value = max - step * spread / 3
        return <g key={step}><line x1={left} x2={right} y1={y} y2={y} stroke="#e8edf5" strokeDasharray="3 4" /><text x={left - 7} y={y + 3} textAnchor="end" className="chart-axis-label">{score(value)}</text></g>
      })}
      <polyline points={line} fill="none" stroke="#3978e7" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {coords.map(({ x, y }, index) => <circle key={index} cx={x} cy={y} r="3.5" fill="#fff" stroke="#3978e7" strokeWidth="2" />)}
      <text x={left} y={height - 7} className="chart-axis-label">{firstAge} days used</text>
      <text x={right} y={height - 7} textAnchor="end" className="chart-axis-label">{lastAge} days used</text>
    </svg>
    <p className="analysis-explanation">The saved model re-scores this phone at different ages. This is an estimate, not a guaranteed future price.</p>
  </section>
}

export function ConnectivityComparisonChart({ items = [], selectedValue = '' }) {
  const values = items.map((item) => Number(item.predicted_price)).filter(Number.isFinite)
  const maximum = Math.max(...values, 1)
  return <section className="analysis-chart-card">
    <div className="analysis-card-heading"><div><span>MODEL ESTIMATES</span><h3>5G support comparison</h3></div><span className="chart-context">Same device details</span></div>
    {items.length ? <div className="condition-list">{items.map((item) => {
      const value = Number(item.predicted_price)
      const selected = item.value === selectedValue
      return <div className={`condition-row${selected ? ' selected' : ''}`} key={item.value}>
        <span>{item.value === 'yes' ? '5G supported' : 'No 5G'}</span>
        <div className="condition-track"><i style={{ width: `${Math.max(2, value / maximum * 100)}%` }} /></div>
        <strong>{score(value)}</strong>
        {selected && <em>Selected</em>}
      </div>
    })}</div> : <p className="analysis-explanation">Run a prediction to compare the dataset’s 5G categories.</p>}
    <p className="analysis-explanation">Each estimate changes only the device’s 5G support value.</p>
  </section>
}

export function PriceComparison({ first, second, firstInput, secondInput }) {
  if (!first) return null
  const priceA = Number(first.predicted_price)
  const priceB = Number(second?.predicted_price)
  const delta = priceA - priceB
  const label = delta > 0 ? 'Device A score is higher' : delta < 0 ? 'Device B score is higher' : 'Scores are equal'
  const summary = (input) => [input?.device_brand, input?.os].filter(Boolean).join(' ')

  return <div className="comparison-results" aria-live="polite">
    <div className="comparison-result-card"><span>DEVICE A</span><strong>{summary(firstInput) || 'First device'}</strong><b>{score(priceA)}</b><small>Normalized dataset score</small></div>
    <div className="comparison-delta"><span>SCORE DIFFERENCE</span>{second ? <><strong>{score(Math.abs(delta))}</strong><small>{label}</small></> : <small>Submit Device B details to compare model scores.</small>}</div>
    <div className="comparison-result-card"><span>DEVICE B</span><strong>{summary(secondInput) || 'Second device'}</strong><b>{second ? score(priceB) : '—'}</b><small>Normalized dataset score</small></div>
  </div>
}
