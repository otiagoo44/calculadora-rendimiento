import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Ruler } from 'lucide-react';
import { compositionFields, muscleFields, skinfoldFields, validateComposition } from './lib/composition.js';

const format = (value) => Number(value).toLocaleString('es-PY', { maximumFractionDigits: 1 });

export function CompositionReading({ value }) {
  return <dl className="history-values composition-reading">
    <div><dt>Grasa corporal estimada</dt><dd>{format(value.fatPercent)} %</dd></div>
    {value.musclePercent != null && <div><dt>Músculo esquelético estimado</dt><dd>{format(value.musclePercent)} %</dd></div>}
  </dl>;
}

export default function Composition({ values, age, height, weight, errors, onChange, onClear }) {
  const details = useRef(null);
  const [muscle, setMuscle] = useState(false);
  const hasErrors = Object.entries(errors).some(([key, message]) => message && (key === 'composition' || key in skinfoldFields || key in muscleFields));
  useEffect(() => { if (hasErrors) details.current.open = true; }, [hasErrors]);
  const supportsFat = !age || (age.years >= 8 && age.years <= 18);
  const supportsMuscle = !age || (age.years >= 8 && age.years <= 16);
  const preview = validateComposition(values, age, height, weight).record;
  const fields = (inputs) => <div className="grid composition-fields">{Object.entries(inputs).map(([key, [label, unit]]) =>
    <label key={key}>{label} <span>({unit})</span>
      <input name={key} inputMode="decimal" autoComplete="off" maxLength={6} value={values[key] ?? ''}
        aria-invalid={Boolean(errors[key])} onChange={(event) => onChange(key, event.target.value)} />
      {errors[key] && <small className="field-error">{errors[key]}</small>}
    </label>)}</div>;
  return <details className="method composition-control" ref={details}>
    <summary><Ruler size={17} /> Composición corporal <small className="beta-tag">Beta · Opcional</small><ChevronDown size={16} className="summary-chevron" /></summary>
    <div className="method-content">
      <p>Para estimar grasa usá un plicómetro. Registrá el pliegue posterior del brazo, a media altura, y el pliegue interno de la pantorrilla, a la altura de su perímetro máximo. Medilos en milímetros.</p>
      {!supportsFat && <p>La ecuación disponible de grasa se usa de 8 a 18 años.</p>}
      {supportsFat && fields(skinfoldFields)}
      {!supportsFat && Object.values(values).some(Boolean) && <button type="button" className="text-button" onClick={() => onClear(Object.keys(compositionFields))}>Quitar medidas de composición</button>}
      {supportsFat && (!supportsMuscle ? <p>De 17 a 18 años se muestra la estimación de grasa. La ecuación muscular se estudió entre los 7 y los 16 años. {Object.keys(muscleFields).some((key) => values[key]) && <button type="button" className="text-button" onClick={() => onClear(Object.keys(muscleFields))}>Quitar medidas de músculo</button>}</p> :
        <label className="toggle"><input type="checkbox" checked={muscle} onChange={(event) => {
          setMuscle(event.target.checked);
          if (!event.target.checked) onClear(Object.keys(muscleFields));
        }} /> Cargar medidas para estimar músculo</label>)}
      {muscle && supportsMuscle && <>
        <p>Medí el perímetro en centímetros en el mismo sitio que cada pliegue. El brazo va relajado. Tomá el pliegue en la cara anterior y media del muslo.</p>
        {fields(muscleFields)}
      </>}
      {errors.composition && <p className="field-error" role="alert">{errors.composition}</p>}
      {preview && <CompositionReading value={preview} />}
      <p>Son estimaciones dependientes de la técnica. El músculo esquelético representa solo parte de la masa libre de grasa.</p>
      <div className="method-links">
        <a href="https://pubmed.ncbi.nlm.nih.gov/3224965/" target="_blank" rel="noreferrer">Grasa · Slaughter et al.</a>
        <a href="https://pubmed.ncbi.nlm.nih.gov/15692329/" target="_blank" rel="noreferrer">Músculo · Poortmans et al.</a>
      </div>
    </div>
  </details>;
}
