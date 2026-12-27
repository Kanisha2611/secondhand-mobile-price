function money(value, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value)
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
  const firstAge = Number(points[0].age_months ?? 0)
  const lastAge = Number(points[points.length - 1].age_months ?? 0)

  return <section className="analysis-chart-card">
    <div className="analysis-card-heading"><div><span>MODEL ESTIMATES</span><h3>Estimated price by age</h3></div><span className="chart-context">Other details held constant</span></div>
    <svg className="line-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Line chart of estimated resale price by phone age">
      {[0, 1, 2, 3].map((step) => {
        const y = top + step * (bottom - top) / 3
        const value = max - step * spread / 3
        return <g key={step}><line x1={left} x2={right} y1={y} y2={y} stroke="#e8edf5" strokeDasharray="3 4" /><text x={left - 7} y={y + 3} textAnchor="end" className="chart-axis-label">{money(value)}</text></g>
      })}
      <polyline points={line} fill="none" stroke="#3978e7" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {coords.map(({ x, y }, index) => <circle key={index} cx={x} cy={y} r="3.5" fill="#fff" stroke="#3978e7" strokeWidth="2" />)}
      <text x={left} y={height - 7} className="chart-axis-label">{(firstAge / 12).toFixed(1)} years</text>
      <text x={right} y={height - 7} textAnchor="end" className="chart-axis-label">{(lastAge / 12).toFixed(1)} years</text>
    </svg>
    <p className="analysis-explanation">The saved model re-scores this phone at different ages. This is an estimate, not a guaranteed future price.</p>
  </section>
}

export function ConditionComparisonChart({ items = [], selectedCondition = '' }) {
  const values = items.map((item) => Number(item.predicted_price)).filter(Number.isFinite)
  const maximum = Math.max(...values, 1)
  return <section className="analysis-chart-card">
    <div className="analysis-card-heading"><div><span>MODEL ESTIMATES</span><h3>Price by condition</h3></div><span className="chart-context">Same phone details</span></div>
    {items.length ? <div className="condition-list">{items.map((item) => {
      const value = Number(item.predicted_price)
      const selected = item.condition === selectedCondition
      return <div className={`condition-row${selected ? ' selected' : ''}`} key={item.condition}>
        <span>{item.condition}</span>
        <div className="condition-track"><i style={{ width: `${Math.max(2, value / maximum * 100)}%` }} /></div>
        <strong>{money(value)}</strong>
        {selected && <em>Selected</em>}
      </div>
    })}</div> : <p className="analysis-explanation">Run a prediction to compare the supported conditions.</p>}
    <p className="analysis-explanation">Each bar is a separate prediction with only condition changed.</p>
  </section>
}

export function PriceComparison({ first, second, firstInput, secondInput }) {
  if (!first) return null
  const priceA = Number(first.predicted_price)
  const priceB = Number(second?.predicted_price)
  const delta = priceA - priceB
  const label = delta > 0 ? 'Phone A estimate is higher' : delta < 0 ? 'Phone B estimate is higher' : 'Estimates are equal'
  const summary = (input) => [input?.brand, input?.model].filter(Boolean).join(' ')

  return <div className="comparison-results" aria-live="polite">
    <div className="comparison-result-card"><span>PHONE A</span><strong>{summary(firstInput) || 'First phone'}</strong><b>{money(priceA, first.currency)}</b><small>Model estimate</small></div>
    <div className="comparison-delta"><span>ESTIMATE DIFFERENCE</span>{second ? <><strong>{money(Math.abs(delta), first.currency)}</strong><small>{label}</small></> : <small>Submit Phone B details to compare model estimates.</small>}</div>
    <div className="comparison-result-card"><span>PHONE B</span><strong>{summary(secondInput) || 'Second phone'}</strong><b>{second ? money(priceB, second.currency) : '—'}</b><small>Model estimate</small></div>
  </div>
}
