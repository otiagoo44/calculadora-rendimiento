import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowDown, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Check, ChevronDown,
  ClipboardPlus, FileDown, Gauge, History, List, LockKeyhole, Plus, Search, UserRound, UsersRound, Utensils, X,
} from 'lucide-react';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/space-grotesk';
import { ageAt, calculate, categories, dateInParaguay, normalizeCi, parseDecimal, referenceLabels, scopeLabels } from './lib/measurement.js';
import { closeAccess, deletePlayer, previewDelete, loadGoalSettings, loadPerformance, loadRecords, saveRecord } from './lib/storage.js';
import LocalRecords from './LocalRecords.jsx';
import Talk from './Talk.jsx';
import Performance from './Performance.jsx';
import Composition, { CompositionReading } from './Composition.jsx';
import { validateControl } from './lib/composition.js';
import Nutrition from './Nutrition.jsx';
import './styles.css';

const whoReference = 'https://www.who.int/toolkits/growth-reference-data-for-5to19-years/indicators/bmi-for-age';
const waistGuide = 'https://www.who.int/docs/default-source/ncds/ncd-surveillance/steps/part3-section5.pdf#page=10';
const ageLabel = (row) => row.ageYears + ' a ' + row.ageMonths + ' m';
const number = (value, digits = 1) => value == null ? '—' : Number(value).toLocaleString('es-PY', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const formatDate = (value) => value.split('-').reverse().join('/');
const blank = () => ({ ci: '', name: '', birthDate: '', measuredOn: dateInParaguay(), height: '', weight: '', waist: '', scope: 'school', composition: {} });
const ordered = (rows) => [...rows].reverse().sort((left, right) => right.measuredOn.localeCompare(left.measuredOn));
function newest(rows) {
  const seen = new Set();
  return rows.filter((row) => {
    if (seen.has(row.ci)) return false;
    seen.add(row.ci);
    return true;
  });
}

function Brand() {
  return <div className="brand"><span className="brand-mark"><Activity size={22} /></span><span>Ficha<span className="brand-accent"> de Cancha</span></span></div>;
}

function Category({ value }) {
  return <span className="category" data-category={value}><i />{categories[value].label}</span>;
}

function Field({ name, label, values, errors, change, children, unit, ...rest }) {
  return <div className={'field field-' + name}>
    <label htmlFor={name}>{label}</label>
    <div className="input-shell">
      <input id={name} name={name} value={values[name]} onChange={(event) => change(name, event.target.value)}
        aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? name + '-error' : undefined} required {...rest} />
      {unit && <span className="unit">{unit}</span>}
    </div>
    {errors[name] && <span className="field-error" id={name + '-error'}>{errors[name]}</span>}
    {children}
  </div>;
}

function Result({ result, saved }) {
  return <aside className="result card" aria-label="Resultado" aria-live="polite">
    <div className="result-title"><span className="icon-tile"><Activity size={19} /></span><div>
      <h2>Resultado</h2><p>{referenceLabels[result?.reference ?? 'who2007']}</p>
    </div></div>
    <div className="score-box">
      <div className="score-label">Índice de masa corporal</div>
      <div className="score-number">{number(result?.bmi)} {(!result || result.bmi != null) && <span>kg/m²</span>}</div>
      {result ? <Category value={result.category} /> :
        <span className="waiting"><span /> Pendiente de datos</span>}
      {saved && <span className="saved-check"><Check size={15} /> Guardado</span>}
    </div>
    {result?.z != null && <div className="range-caption"><span>Referencia por edad</span><strong>Z {number(result.z, 3)}</strong></div>}
    {(!result || result.reference === 'who2007') && <>
    <div className="scale" aria-hidden="true">
      {Object.keys(categories).slice(0, 5).map((key) => <span key={key} data-category={key} data-active={result?.category === key} />)}
    </div>
    <div className="range-ends"><span>Delgadez severa</span><span>Obesidad</span></div></>}
    {result ? <p className="result-note">{result.category === 'review' ?
      'Repetí la medición y verificá las fechas antes de interpretar este resultado.' : result.reference === 'measurements' ? 'Para menores de 2 años, registrá longitud y peso. El crecimiento se evalúa con referencias de peso para longitud.' :
      'Edad al medir: ' + result.ageYears + ' años y ' + result.ageMonths + ' meses.'}</p> :
      <p className="result-note">Cargá fecha de nacimiento, altura y peso para ver el resultado.</p>}
  </aside>;
}

function Method() {
  return <details className="method card">
    <summary><BookOpen size={18} /> Cómo medir e interpretar <ChevronDown size={16} className="summary-chevron" /></summary>
    <div className="method-content">
      <dl>
        <div><dt>Altura</dt><dd>De pie, sin calzado y mirando al frente. Registrá en centímetros.</dd></div>
        <div><dt>Peso</dt><dd>Sin calzado y con ropa liviana, en una balanza sobre piso firme. Registrá en kilos.</dd></div>
        <div><dt>Circunferencia abdominal</dt><dd>Cinta horizontal entre la última costilla palpable y la parte superior de la cadera, al final de una espiración normal. Registrá en centímetros.</dd></div>
      </dl>
      <p>Dividimos el peso en kilos por la altura en metros al cuadrado. La referencia depende de la edad. Usamos las curvas OMS para varones en edad pediátrica y los puntos de corte de adultos cuando termina la curva. La cintura queda como dato de seguimiento.</p>
      <p>El IMC orienta el control. En deportistas conviene interpretarlo junto con el crecimiento y la masa muscular.</p>
      <div className="method-links">
        <a href={whoReference} target="_blank" rel="noreferrer">Referencia de IMC <ArrowUpRight size={14} /></a>
        <a href={waistGuide} target="_blank" rel="noreferrer">Guía de cintura <ArrowUpRight size={14} /></a>
      </div>
    </div>
  </details>;
}

function Capture({ records, onSaved, initial, onSeePlan, viewPerformance }) {
  const [values, setValues] = useState(() => ({ ...blank(), ...initial }));
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState(null);
  const [sending, setSending] = useState(false);
  const [optionalKey, setOptionalKey] = useState(0);
  const attempt = useRef(null);
  const form = useRef(null);
  const ciInput = () => form.current.elements.ci;
  const player = records.find((item) => item.ci === normalizeCi(values.ci));
  const age = ageAt(values.birthDate, values.measuredOn);
  const preview = calculate(values.birthDate, values.measuredOn, parseDecimal(values.height), parseDecimal(values.weight), values.scope);

  function change(name, value) {
    const match = name === 'ci' && records.find((item) => item.ci === normalizeCi(value));
    setErrors((previous) => ({ ...previous, [name]: undefined, ...(name === 'ci' || name === 'measuredOn' || name === 'scope' ? { birthDate: undefined } : {}) }));
    setMessage('');
    setSaved(null);
    setValues((current) => ({
      ...current, [name]: value,
      ...(match ? { name: match.name, birthDate: match.birthDate, scope: match.scope ?? 'school' } : name === 'ci' && player ? { name: '', birthDate: '' } : {}),
    }));
  }

  async function submit(event) {
    event.preventDefault();
    if (sending) return;
    setMessage('');
    const snapshot = JSON.stringify({ ...values, ci: normalizeCi(values.ci), name: values.name.trim() });
    if (attempt.current?.snapshot !== snapshot) attempt.current = { snapshot, id: crypto.randomUUID() };
    const input = { ...values, requestId: attempt.current.id };
    const validation = validateControl(input);
    if (validation.errors) {
      setErrors(validation.errors);
      form.current.elements[Object.keys(validation.errors)[0]]?.focus();
      return;
    }
    setSending(true);
    try {
      const result = await saveRecord(input);
      onSaved(result);
      setSaved(result);
      setOptionalKey((key) => key + 1);
      setValues({ ...blank(), measuredOn: values.measuredOn });
      setErrors({});
      attempt.current = null;
      requestAnimationFrame(() => ciInput()?.focus());
    } catch (error) {
      setErrors(error.fields ?? {});
      setMessage(error.status === 401 ? 'Volvé a abrir el enlace privado en este dispositivo y reintentá.' :
        error.name === 'TypeError' || error.name === 'TimeoutError' ? 'No hay conexión. Conservamos los datos en pantalla. Volvé a intentar.' : error.message);
    } finally {
      setSending(false);
    }
  }

  const fieldProps = { values, errors, change, disabled: sending };
  return <div className="workspace">
    <form className="capture card" ref={form} onSubmit={submit} noValidate autoComplete="off">
      <section className="form-section" aria-labelledby="player-heading">
        <div className="section-heading"><span className="icon-tile"><UserRound size={19} /></span>
          <div><h2 id="player-heading">Datos del jugador</h2><p>Ingresá la CI para recuperar una ficha existente.</p></div>
        </div>
        <div className="grid identity">
          <Field {...fieldProps} name="ci" label="Cédula de identidad" inputMode="numeric" maxLength={19} placeholder="Ej. 5432100" />
          <Field {...fieldProps} name="name" label="Nombre y apellido" maxLength={100} readOnly={Boolean(player)} placeholder="Nombre completo" />
          <Field {...fieldProps} name="birthDate" label="Fecha de nacimiento" type="date" max={dateInParaguay()} readOnly={Boolean(player)} />
          <Field {...fieldProps} name="measuredOn" label="Fecha de medición" type="date" max={dateInParaguay()} />
          <div className="field"><label htmlFor="scope">Tipo de evaluación</label>
            <select id="scope" value={values.scope} disabled={sending} onChange={(event) => change('scope', event.target.value)}>
              {Object.entries(scopeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
        </div>
        <div className="field-status" aria-live="polite">
          {player && <span className="found"><Check size={15} /> Ficha encontrada</span>}
          {age && <span>{age.years} años y {age.months} meses al medir</span>}
        </div>
      </section>
      <section className="form-section measurements" aria-labelledby="measure-heading">
        <div className="section-heading"><span className="icon-tile"><ClipboardPlus size={19} /></span>
          <div><h2 id="measure-heading">Medidas</h2><p>{values.scope === 'external' ? 'En evaluaciones externas la cintura es opcional.' : 'Podés usar coma o punto para los decimales.'}</p></div>
        </div>
        <div className="grid measures">
          <Field {...fieldProps} name="height" label={age?.years < 2 ? "Longitud acostado" : "Altura"} inputMode="decimal" maxLength={6} placeholder="Ej. 158,5" unit="cm" />
          <Field {...fieldProps} name="weight" label="Peso" inputMode="decimal" maxLength={6} placeholder="Ej. 48,2" unit="kg" />
          <Field {...fieldProps} name="waist" label="Circunf. abdominal" required={values.scope === 'school'} inputMode="decimal" maxLength={6} placeholder="Ej. 70" unit="cm" />
        </div>
      </section>
      <Composition key={optionalKey} values={values.composition} age={age}
        height={parseDecimal(values.height)} weight={parseDecimal(values.weight)} errors={errors}
        onChange={(key, value) => {
          setErrors((current) => ({ ...current, [key]: undefined, composition: undefined }));
          change('composition', { ...values.composition, [key]: value });
        }}
        onClear={(keys) => {
          setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key) && key !== 'composition')));
          change('composition', Object.fromEntries(Object.entries(values.composition).filter(([key]) => !keys.includes(key))));
        }} />
      <div className="mobile-result"><Result result={preview ?? saved} saved={Boolean(saved)} /></div>
      <div className="form-footer">
        {message && <p className="error-banner" role="alert">{message}</p>}
        <button type="submit" className="primary" disabled={sending}><Plus size={19} />{sending ? 'Guardando…' : 'Guardar y cargar otro'}<ArrowRight size={18} /></button>
        {saved && <div className="save-feedback" role="status"><Check size={17} /> <span>Medición guardada.</span><button type="button" className="text-button" onClick={onSeePlan}>Ver planilla <ArrowRight size={14} /></button><button type="button" className="text-button" onClick={() => viewPerformance(saved)}>Ver rendimiento</button></div>}
      </div>
    </form>
    <div className="support">
      <div className="desktop-result"><Result result={preview ?? saved} saved={Boolean(saved)} /></div>
      <Method />
    </div>
  </div>;
}

function DeleteControl({ player, onDeleted }) {
  const [snapshot, setSnapshot] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function run(confirm) {
    setBusy(true);
    setMessage('');
    try {
      if (confirm) {
        await deletePlayer(player.ci, snapshot);
        onDeleted(player.ci);
      } else setSnapshot(await previewDelete(player.ci));
    } catch (error) {
      setSnapshot(null);
      setMessage(error.message);
    } finally { setBusy(false); }
  }
  return <div className="delete-control">
    {snapshot ? <><strong>¿Eliminar la ficha de {player.name}?</strong>
      <p>CI {player.ci} · {snapshot.measurements} {snapshot.measurements === 1 ? 'medición' : 'mediciones'} y {snapshot.performance} {snapshot.performance === 1 ? 'prueba' : 'pruebas'} de rendimiento. El borrado es definitivo.</p>
      <div className="talk-actions"><button className="secondary" disabled={busy} onClick={() => setSnapshot(null)}>Cancelar</button>
        <button className="secondary danger" disabled={busy} onClick={() => run(true)}>Sí, eliminar ficha</button></div></> :
      <button className="text-button danger" disabled={busy} onClick={() => run(false)}>Eliminar ficha</button>}
    {message && <p role="alert">{message}</p>}</div>;
}

function HistoryDialog({ player, rows, close, newMeasure, viewPerformance, viewNutrition, onDeleted }) {
  const dialog = useRef(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  async function download() {
    setExportError('');
    setExporting(true);
    try {
      const [{ downloadPlayerPdf }, tests, goals] = await Promise.all([
        import('./lib/player-pdf.js'), loadPerformance(player.ci), loadGoalSettings(player.ci),
      ]);
      const history = tests.filter((test) => test.ci === player.ci).reverse().sort((a, b) => b.date.localeCompare(a.date));
      downloadPlayerPdf(player, ordered(rows), history, goals[player.ci]);
    } catch (error) { setExportError(error.message || 'No se pudo generar el PDF.'); }
    finally { setExporting(false); }
  }
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return <dialog ref={dialog} className="history-dialog" onCancel={(event) => { event.preventDefault(); close(); }} aria-labelledby="history-title">
    <div className="dialog-content">
      <header className="dialog-header"><div><p>Ficha del jugador</p><h2 id="history-title">{player.name}</h2></div>
        <button className="icon-button" aria-label="Cerrar ficha" onClick={close}><X size={21} /></button></header>
      <div className="history-meta"><span>CI {player.ci}</span><span>Nacimiento {formatDate(player.birthDate)}</span></div>
      <button className="primary download-ficha" onClick={download} disabled={exporting}>
        <FileDown size={18} /> {exporting ? 'Preparando PDF…' : 'Descargar ficha en PDF'}
      </button>
      {exportError && <p role="alert" className="field-error">{exportError}</p>}
      <div className="history-title"><History size={17} /><h3>Historial de mediciones</h3></div>
      <ul className="history-list">
        {ordered(rows).map((row) => <li key={row.requestId}>
          <div className="history-row-top"><strong>{formatDate(row.measuredOn)}{row.scope === 'external' ? ' · Evaluación externa' : ''}</strong><Category value={row.category} /></div>
          <dl className="history-values"><div><dt>Edad</dt><dd>{ageLabel(row)}</dd></div><div><dt>Altura</dt><dd>{number(row.heightCm)} cm</dd></div>
            <div><dt>Peso</dt><dd>{number(row.weightKg)} kg</dd></div><div><dt>Cintura</dt><dd>{row.waistCm == null ? '—' : number(row.waistCm) + ' cm'}</dd></div>
            <div><dt>IMC</dt><dd>{number(row.bmi)}</dd></div>{row.z != null && <div><dt>Puntaje Z</dt><dd>{number(row.z, 3)}</dd></div>}</dl>
          {row.composition && <CompositionReading value={row.composition} />}
        </li>)}
      </ul>
      <div className="talk-actions"><button className="primary" onClick={() => newMeasure(player)}><Plus size={18} /> Nueva medición</button>
        <button className="secondary" onClick={() => viewPerformance(player)}><Gauge size={18} /> Ver rendimiento</button>
        <button className="secondary" onClick={() => viewNutrition(player)}><Utensils size={18} /> Ver alimentación</button></div>
      <DeleteControl player={player} onDeleted={onDeleted} />
    </div>
  </dialog>;
}

function Registry({ records, refresh, newMeasure, viewPerformance, viewNutrition, onDeleted }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [age, setAge] = useState('');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const fold = (value) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const term = fold(search.trim());
  const sorted = ordered(records).filter((row) => (!from || row.measuredOn >= from) && (!until || row.measuredOn <= until));
  const latest = newest(sorted);
  const visible = (showAll ? sorted : latest).filter((row) =>
    (!category || row.category === category) && (!age || row.ageYears === Number(age)) &&
    (!term || fold(row.name).includes(term) || (/^\d+$/.test(normalizeCi(term)) && row.ci.includes(normalizeCi(term)))));
  const hasFilters = Boolean(search || category || age || from || until);

  async function reload() {
    setRefreshing(true);
    setStatus('');
    try {
      await refresh();
      setStatus('Planilla actualizada.');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setRefreshing(false);
    }
  }
  function reset() {
    setSearch(''); setCategory(''); setAge(''); setFrom(''); setUntil('');
  }
  return <>
    <div className="overview">
      <div className="summary-tile"><UsersRound size={18} /><span>Jugadores</span><strong>{newest(ordered(records)).length}</strong></div>
      <div className="summary-tile"><ClipboardPlus size={18} /><span>Mediciones</span><strong>{records.length}</strong></div>
      <div className="summary-tile"><Activity size={18} /><span>En rango esperado</span><strong>{newest(ordered(records)).filter((row) => row.category === 'expected').length}</strong></div>
    </div>
    <section className="registry card" aria-label="Planilla de mediciones">
      <div className="registry-head"><div><h2>Registros</h2><p aria-live="polite">{visible.length} {visible.length === 1 ? 'resultado' : 'resultados'}</p></div>
        <button className="secondary" onClick={reload} disabled={refreshing}>{refreshing ? 'Actualizando…' : 'Actualizar'}</button></div>
      <div className="filters">
        <label className="search"><span>Buscar</span><div><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre o CI" /></div></label>
        <label>Clasificación<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Todas</option>{Object.entries(categories).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}</select></label>
        <label>Edad<select value={age} onChange={(event) => setAge(event.target.value)}><option value="">Todas</option>{[...new Set([...Array.from({ length: 12 }, (_, i) => i + 8), ...records.map((row) => row.ageYears)])].sort((a, b) => a - b).map((year) => <option key={year} value={year}>{year} años</option>)}</select></label>
      </div>
      <div className="date-filters">
        <label>Desde<input aria-label="Desde" type="date" value={from} max={until || undefined} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>Hasta<input aria-label="Hasta" type="date" value={until} min={from || undefined} onChange={(event) => setUntil(event.target.value)} /></label>
        <label className="toggle"><input type="checkbox" checked={showAll} onChange={(event) => setShowAll(event.target.checked)} /> Mostrar todos los controles</label>
        {hasFilters && <button className="text-button clear" onClick={reset}>Limpiar filtros</button>}
      </div>
      {status && <p className="registry-status" role="status">{status}</p>}
      {visible.length > 0 ? <table className="data-table">
        <thead><tr><th scope="col">Jugador</th><th scope="col">Fecha <ArrowDown size={13} /></th><th scope="col">Edad</th><th scope="col">Altura</th><th scope="col">Peso</th><th scope="col">Cintura</th><th scope="col">IMC</th><th scope="col">Resultado</th></tr></thead>
        <tbody>{visible.map((row) => <tr key={row.requestId}>
          <td data-label="Jugador"><button className="player-button" onClick={() => setSelected(row)}>{row.name} <ArrowRight size={14} /><small>CI {row.ci}</small></button></td>
          <td className="date-cell" data-label="Fecha">{formatDate(row.measuredOn)}</td><td data-label="Edad">{ageLabel(row)}</td>
          <td data-label="Altura">{number(row.heightCm)} cm</td><td data-label="Peso">{number(row.weightKg)} kg</td>
          <td data-label="Cintura">{row.waistCm == null ? '—' : number(row.waistCm) + ' cm'}</td><td data-label="IMC"><strong>{number(row.bmi)}</strong></td>
          <td className="category-cell" data-label="Resultado"><Category value={row.category} /></td>
        </tr>)}</tbody>
      </table> : <div className="empty"><List size={27} /><h3>{hasFilters ? 'Sin coincidencias' : 'Todavía no hay mediciones'}</h3>
        <button className="secondary" onClick={hasFilters ? reset : () => newMeasure()}>{hasFilters ? 'Limpiar filtros' : 'Cargar medición'}</button></div>}
    </section>
    <LocalRecords refresh={refresh} records={records} />
    {selected && <HistoryDialog onDeleted={(ci) => { onDeleted(ci); setSelected(null); setStatus('Ficha eliminada.'); }} player={selected} rows={records.filter((row) => row.ci === selected.ci)} close={() => setSelected(null)} newMeasure={newMeasure} viewPerformance={viewPerformance} viewNutrition={viewNutrition} />}
  </>;
}

function App() {
  const [publicTalk] = useState(() => new URLSearchParams(location.search).get('vista') === 'charla');
  const [tab, setTab] = useState('capture');
  const [records, setRecords] = useState([]);
  const [access, setAccess] = useState('loading');
  const [accessInput, setAccessInput] = useState('');
  const [notice, setNotice] = useState('');
  const [initial, setInitial] = useState({});
  const [captureKey, setCaptureKey] = useState(0);
  const revision = useRef(0);
  const [performanceCi, setPerformanceCi] = useState('');
  useEffect(() => {
    if (publicTalk) return;
    const reload = () => refresh().catch(() => {});
    reload();
    window.addEventListener('hashchange', reload);
    return () => window.removeEventListener('hashchange', reload);
  }, [publicTalk]);

  async function refresh({ background = false, privateInput } = {}) {
    const version = ++revision.current;
    if (!background) setNotice('');
    try {
      const rows = await loadRecords(privateInput);
      if (version !== revision.current) return;
      setNotice('');
      setRecords(rows);
      setAccess('ready');
    } catch (error) {
      if (version !== revision.current) return;
      setNotice(error.message);
      if (error.status === 401) { setAccess('locked'); setRecords([]); }
      else if (!background) setAccess((current) => current === 'ready' ? current : 'error');
      throw error;
    }
  }

  function go(next) {
    setTab(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function newMeasure(player) {
    setInitial(player ? { ci: player.ci, name: player.name, birthDate: player.birthDate, scope: player.scope ?? 'school' } : {});
    setCaptureKey((key) => key + 1);
    go('capture');
  }
  function viewNutrition(player) {
    if (player) setPerformanceCi(player.ci);
    go('nutrition');
  }
  function viewPerformance(player) {
    if (player) setPerformanceCi(player.ci);
    go('performance');
  }
  return <>
    <header className="topbar"><div className="shell topbar-inner"><Brand />
      {!publicTalk && <div className="app-status"><span><LockKeyhole size={14} /> Registro privado</span>
        {access === 'ready' && <button type="button" className="text-button" onClick={async () => {
          try { await closeAccess(); revision.current++; setRecords([]); setAccess('locked'); setNotice('Acceso cerrado en este dispositivo.'); }
          catch (error) { setNotice(error.message); }
        }}>Cerrar acceso</button>}
      </div>}
    </div></header>
    <main className="shell main">
      {publicTalk ? <Talk editable={false} /> : <>
      <div className="hero">
        <div className="pitch" aria-hidden="true"><span /><span /><span /></div>
        <div className="hero-copy">
          {(tab === 'capture' || tab === 'registry') && <p className="hero-label"><Activity size={15} /> Control antropométrico</p>}
          <h1>{{ talk: 'Charla para jugadores', capture: 'Mediciones de jugadores',
            registry: 'Planilla de mediciones', performance: 'Rendimiento por posición', nutrition: 'Alimentación para el fútbol' }[tab]}</h1>
          <p>{{ talk: 'Hábitos simples para antes y después de entrenar.', capture: 'Registrá las medidas y consultá el IMC para la edad.',
            registry: 'Buscá jugadores, filtrá resultados y descargá su ficha.', performance: 'Compará tus marcas y elegí qué trabajar primero.', nutrition: 'Organizá las comidas alrededor del entrenamiento.' }[tab]}</p>
        </div>
        {(tab === 'capture' || tab === 'registry') && <div className="reference-tag"><span><CalendarDays size={16} /> Escuela · 8 a 19 años</span><span>Evaluación externa disponible</span></div>}
      </div>
      {access === 'ready' ? <>
        <nav className="nav-tabs" aria-label="Vistas del registro">
          <button className={tab === 'capture' ? 'active' : ''} aria-current={tab === 'capture' ? 'page' : undefined} onClick={() => go('capture')}><ClipboardPlus size={18} /> Cargar medición</button>
          <button className={tab === 'registry' ? 'active' : ''} aria-current={tab === 'registry' ? 'page' : undefined} onClick={() => {
            go('registry');
            refresh({ background: true }).catch(() => {});
          }}><List size={19} /> Planilla</button>
          <button className={tab === 'performance' ? 'active' : ''} aria-current={tab === 'performance' ? 'page' : undefined} onClick={() => viewPerformance()}><Gauge size={18} /> Rendimiento</button>
          <button className={tab === 'nutrition' ? 'active' : ''} aria-current={tab === 'nutrition' ? 'page' : undefined} onClick={() => viewNutrition()}><Utensils size={18} /> Alimentación</button>
          <button className={tab === 'talk' ? 'active' : ''} aria-current={tab === 'talk' ? 'page' : undefined} onClick={() => go('talk')}><BookOpen size={18} /> Charla</button>
        </nav>
        {notice && <p className="error-banner" role="alert">{notice}</p>}
        <div hidden={tab !== 'capture'}>
          <Capture key={captureKey} records={records} initial={initial} onSaved={(row) => {
            revision.current++; setPerformanceCi(row.ci);
            setRecords((current) => [...current.filter((item) => item.requestId !== row.requestId), row]);
          }}
            viewPerformance={viewPerformance} onSeePlan={() => go('registry')} />
        </div>
        {tab === 'registry' && <Registry onDeleted={(ci) => {
          revision.current++;
          setRecords((current) => current.filter((row) => row.ci !== ci));
          if (performanceCi === ci) setPerformanceCi('');
          setInitial({}); setCaptureKey((key) => key + 1);
        }} records={records} refresh={refresh} newMeasure={newMeasure} viewPerformance={viewPerformance} viewNutrition={viewNutrition} />}
        {tab === 'performance' && <Performance onSelect={setPerformanceCi} players={newest(ordered(records))} initialCi={performanceCi} newPlayer={() => newMeasure()} />}
        {tab === 'nutrition' && <Nutrition players={newest(ordered(records))} ci={performanceCi} onSelect={setPerformanceCi} newPlayer={() => newMeasure()} />}
        {tab === 'talk' && <Talk editable />}
      </> : <section className="access card">
        <span className="icon-tile"><LockKeyhole size={20} /></span>
        <h2>{access === 'loading' ? 'Abriendo registro…' : access === 'error' ? 'Registro no disponible' : 'Ingresá con el enlace privado'}</h2>
        <p role="status">{notice || (access === 'locked' ? 'Abrí el enlace privado que te compartieron.' : 'Conectando con la planilla.')}</p>
        {access === 'locked' && <form className="access-form" onSubmit={(event) => {
          event.preventDefault();
          setAccess('loading');
          const privateInput = accessInput;
          setAccessInput('');
          refresh({ privateInput }).catch(() => {});
        }}>
          <label htmlFor="private-link">Enlace privado</label>
          <input id="private-link" type="password" value={accessInput} onChange={(event) => setAccessInput(event.target.value)}
            autoComplete="off" autoCapitalize="none" spellCheck={false} required />
          <button className="primary" type="submit">Abrir planilla</button>
        </form>}
        {access === 'locked' && location.hostname === '127.0.0.1' && <button className="primary" onClick={async () => {
          try {
            const reply = await fetch('/api/acceso-local', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
            if (!reply.ok) throw new Error('Abrí el enlace privado para entrar.');
            await refresh();
          } catch (error) { setNotice(error.message); }
        }}>Abrir registro en este equipo</button>}
        {access === 'error' && <button className="secondary" onClick={() => { setAccess('loading'); refresh().catch(() => {}); }}>Volver a intentar</button>}
      </section>}
      </>}
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
