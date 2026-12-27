import { useMemo, useState } from 'react'

const FIELD_LABELS = {
  brand: 'Brand',
  model: 'Model',
  condition: 'Overall condition',
  ram_gb: 'RAM',
  storage_gb: 'Storage',
  battery_capacity: 'Battery capacity',
  age_months: 'Phone age',
  battery_health: 'Battery health',
  original_price: 'Original price',
  screen_cracked: 'Cracked screen',
  body_damage: 'Body damage',
  repair_history: 'Repair history',
  water_damage: 'Water damage',
}

const FIELD_HELP = {
  age_months: 'How long the phone has been in use',
  battery_health: 'Current battery health percentage',
  battery_capacity: 'Rated battery capacity',
  original_price: 'Approximate original retail price in ₹',
}

function getDefault(range, field) {
  const middle = range.min + (range.max - range.min) * 0.35
  if (field.endsWith('_gb') || field.endsWith('_months') || field === 'battery_capacity' || ['screen_cracked', 'body_damage', 'repair_history', 'water_damage'].includes(field)) {
    return Math.round(middle)
  }
  return Number(middle.toFixed(1))
}

const getInitialValues = (meta, supplied = {}) => {
  const initial = {}
  const brand = meta.categories.brand.includes(supplied.brand) ? supplied.brand : meta.categories.brand[0]
  for (const field of meta.categorical_features) {
    const options = field === 'model' ? meta.models_by_brand?.[brand] || meta.categories.model : meta.categories[field]
    const preferred = field === 'brand' ? brand : supplied[field]
    initial[field] = options.includes(preferred) ? preferred : options[0]
  }
  for (const field of meta.numeric_features) {
    const range = meta.numeric_ranges[field]
    const preferred = Number(supplied[field])
    initial[field] = Number.isFinite(preferred) && preferred >= range.min && preferred <= range.max
      ? preferred
      : getDefault(range, field)
  }
  return initial
}

export default function PredictionForm({ metadata, onPredict, loading, error, initialValues, idPrefix = '', heading = 'Tell us about your phone', subheading = 'More detail means a more relevant estimate.', submitLabel = 'Estimate my phone' }) {
  const [values, setValues] = useState(() => getInitialValues(metadata, initialValues))
  const availableModels = useMemo(
    () => metadata.models_by_brand?.[values.brand] || metadata.categories.model || [],
    [metadata, values.brand],
  )

  function change(field, value) {
    setValues((current) => {
      const next = { ...current, [field]: value }
      if (field === 'brand') next.model = metadata.models_by_brand?.[value]?.[0] || ''
      return next
    })
  }

  function submit(event) {
    event.preventDefault()
    onPredict(values)
  }

  // Keep visible controls aligned with the saved model schema.
  const textFields = ['brand', 'model', 'ram_gb', 'storage_gb', 'age_months', 'battery_capacity', 'condition']
    .filter((field) => metadata.features.includes(field))
  const detailFields = ['battery_health', 'original_price', 'screen_cracked', 'body_damage', 'repair_history', 'water_damage']
    .filter((field) => metadata.features.includes(field))

  const renderField = (field) => {
    const fieldId = `${idPrefix}${field}`
    const range = metadata.numeric_ranges[field]
    const isCategory = metadata.categorical_features.includes(field)
    const options = field === 'model' ? availableModels : metadata.categories[field]
    const isFlag = ['screen_cracked', 'body_damage', 'repair_history', 'water_damage'].includes(field)
    let control

    if (isCategory) {
      control = (
        <select id={fieldId} value={values[field] ?? ''} onChange={(event) => change(field, event.target.value)} required>
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      )
    } else if (isFlag) {
      control = (
        <select id={fieldId} value={values[field] ?? 0} onChange={(event) => change(field, Number(event.target.value))}>
          <option value={0}>No</option>
          <option value={1}>Yes</option>
        </select>
      )
    } else if (range) {
      const unit = field === 'ram_gb' ? 'GB' : field === 'storage_gb' ? 'GB' : field === 'age_months' ? 'months' : field === 'battery_capacity' ? 'mAh' : field === 'battery_health' ? '%' : field === 'original_price' ? '₹' : ''
      const integer = !['original_price'].includes(field)
      control = (
        <div className="number-control">
          <input
            id={fieldId}
            type="number"
            min={range.min}
            max={range.max}
            step={integer ? 1 : 'any'}
            value={values[field] ?? ''}
            onChange={(event) => change(field, event.target.value === '' ? '' : Number(event.target.value))}
            required
          />
          {unit && <span>{unit}</span>}
        </div>
      )
    } else {
      return null
    }

    return (
      <label className="field" htmlFor={fieldId} key={field}>
        <span className="field-label">{FIELD_LABELS[field] || field}</span>
        {control}
        {FIELD_HELP[field] && <span className="field-help">{FIELD_HELP[field]}</span>}
        {!isCategory && !isFlag && <span className="field-range">Dataset range: {range.min.toLocaleString()}–{range.max.toLocaleString()}</span>}
      </label>
    )
  }

  const ready = metadata.features.every((field) => values[field] !== undefined && values[field] !== null && values[field] !== '')

  return (
    <form className="prediction-form" onSubmit={submit}>
      <div className="form-section-heading">
        <span className="step-number">01</span>
        <div><h3>{heading}</h3><p>{subheading}</p></div>
      </div>
      <div className="field-grid">
        {textFields.map(renderField)}
      </div>
      <div className="form-divider" />
      <div className="form-section-heading form-section-small">
        <span className="step-number">02</span>
        <div><h3>Condition &amp; details</h3><p>Include what you know about its current state.</p></div>
      </div>
      <div className="field-grid details-grid">
        {detailFields.map(renderField)}
      </div>
      {error && <div className="form-error" role="alert"><span aria-hidden="true">!</span>{error}</div>}
      <div className="form-actions">
        <p><span className="privacy-dot" />Your details stay on this device.</p>
        <button className="primary-button predict-button" type="submit" disabled={loading || !ready}>
          {loading ? <><span className="button-spinner" />Calculating estimate</> : <>{submitLabel} <span aria-hidden="true">↗</span></>}
        </button>
      </div>
    </form>
  )
}
