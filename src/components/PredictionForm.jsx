import { useState } from 'react'

const LABELS = {
  device_brand: 'Device brand',
  os: 'Operating system',
  '4g': '4G support',
  '5g': '5G support',
  screen_size: 'Screen size',
  rear_camera_mp: 'Rear camera',
  front_camera_mp: 'Front camera',
  internal_memory: 'Internal memory',
  ram: 'RAM',
  battery: 'Battery capacity',
  weight: 'Device weight',
  release_year: 'Release year',
  days_used: 'Days used',
  normalized_new_price: 'New-price index',
}

const UNITS = {
  screen_size: 'in',
  rear_camera_mp: 'MP',
  front_camera_mp: 'MP',
  internal_memory: 'GB',
  ram: 'GB',
  battery: 'mAh',
  weight: 'g',
  days_used: 'days',
  normalized_new_price: 'index',
}

const HELP = {
  days_used: 'Approximate number of days the phone has been used.',
  normalized_new_price: 'Enter the dataset’s normalized new-price score, not a currency amount.',
}

function initialValues(metadata, supplied = {}) {
  const values = {}
  for (const field of metadata.categorical_features) {
    const options = metadata.categories[field] || []
    values[field] = options.includes(supplied[field]) ? supplied[field] : options[0]
  }
  for (const field of metadata.numeric_features) {
    const limits = metadata.numeric_ranges[field]
    const preferred = Number(supplied[field])
    const fallback = metadata.numeric_defaults[field] ?? (limits.min + limits.max) / 2
    values[field] = Number.isFinite(preferred) && preferred >= limits.min && preferred <= limits.max
      ? preferred
      : fallback
  }
  return values
}

export default function PredictionForm({
  metadata,
  onPredict,
  loading,
  error,
  initialValues: suppliedValues,
  idPrefix = '',
  heading = 'Tell us about your phone',
  subheading = 'Use the details in the dataset to get a model estimate.',
  submitLabel = 'Estimate my phone',
}) {
  const [values, setValues] = useState(() => initialValues(metadata, suppliedValues))
  const categories = metadata.categorical_features
  const numbers = metadata.numeric_features

  function change(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  function submit(event) {
    event.preventDefault()
    onPredict(values)
  }

  function renderField(field) {
    const id = `${idPrefix}${field}`
    const label = LABELS[field] || field.replaceAll('_', ' ')
    const options = metadata.categories[field]
    const range = metadata.numeric_ranges[field]
    const isCategory = categories.includes(field)
    const help = HELP[field]

    return <label className="field" htmlFor={id} key={field}>
      <span className="field-label">{label}</span>
      {isCategory ? (
        <select id={id} value={values[field] ?? ''} onChange={(event) => change(field, event.target.value)} required>
          {(options || []).map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      ) : <div className="number-control">
        <input
          id={id}
          type="number"
          min={range.min}
          max={range.max}
          step={metadata.integer_features.includes(field) ? 1 : 'any'}
          value={values[field] ?? ''}
          onChange={(event) => change(field, event.target.value === '' ? '' : Number(event.target.value))}
          required
        />
        {UNITS[field] && <span>{UNITS[field]}</span>}
      </div>}
      {help && <span className="field-help">{help}</span>}
      {!isCategory && <span className="field-range">Dataset range: {range.min.toLocaleString()}–{range.max.toLocaleString()}</span>}
    </label>
  }

  const ready = metadata.features.every((field) => values[field] !== undefined && values[field] !== null && values[field] !== '')

  return <form className="prediction-form" onSubmit={submit}>
    <div className="form-section-heading">
      <span className="step-number">01</span>
      <div><h3>{heading}</h3><p>{subheading}</p></div>
    </div>
    <div className="field-grid">{categories.map(renderField)}</div>
    <div className="form-divider" />
    <div className="form-section-heading form-section-small">
      <span className="step-number">02</span>
      <div><h3>Device specifications</h3><p>Enter values within the ranges found in the supplied CSV.</p></div>
    </div>
    <div className="field-grid details-grid">{numbers.map(renderField)}</div>
    {error && <div className="form-error" role="alert"><span aria-hidden="true">!</span>{error}</div>}
    <div className="form-actions">
      <p><span className="privacy-dot" />Your details stay on this device.</p>
      <button className="primary-button predict-button" type="submit" disabled={loading || !ready}>
        {loading ? <><span className="button-spinner" />Calculating estimate</> : <>{submitLabel} <span aria-hidden="true">→</span></>}
      </button>
    </div>
  </form>
}
