import React, { useEffect, useRef, useState } from 'react';
import { Activity, BookOpen, ChevronDown, Footprints, Gauge, MoveUpRight, Plus, Target, Timer } from 'lucide-react';
import { dateInParaguay, ageAt } from './lib/measurement.js';
import { metrics, performanceAnalysis, positions, validatePerformance } from './lib/performance.js';
import { loadPerformance, savePerformance } from './lib/storage.js';

const icons = { speed: Timer, agility: Footprints, jump: MoveUpRight };
const formatted = (value) => Number(value).toLocaleString('es-PY', { maximumFractionDigits: 2 });
const formatDate = (value) => value.split('-').reverse().join('/');
const sorted = (rows) => [...rows].reverse().sort((a, b) => b.date.localeCompare(a.date));
const entries = Object.entries(metrics);
const fresh = () => ({ date: dateInParaguay(), position: '', agility: '', speed: '', jump: '', goals: {} });

function MetricCard({ row }) {
  const Icon = icons[row.key];
  const compared = row.delta != null;
  const target = row.goal ?? row.previous;
  const reached = compared && (row.lowerIsBetter ? row.current <= target : row.current >= target);
  const percent = !compared ? 100 : 100 * (row.lowerIsBetter ? target / row.current : row.current / target);
  const reference = row.goal != null ? 'meta' : 'prueba anterior';
  return <article className="performance-metric">
    <div className="metric-title"><Icon size={18} /><div><h3>{row.label}</h3><p>{row.test}</p></div>{row.priority && <small>Prioridad</small>}</div>
    <div className="metric-score">{row.current != null ? formatted(row.current) : '—'} <small>{row.unit}</small></div>
    {row.current != null ? <>
      <div className="metric-track" data-tone={!compared ? 'baseline' : reached ? 'green' : 'gold'}>
        <progress max={125} value={Math.min(125, percent)} aria-label={row.label} aria-valuetext={compared ? formatted(percent) + '% de referencia' : 'Primera marca: ' + formatted(row.current) + ' ' + row.unit} />
        <i aria-hidden="true" />
      </div>
      <p>{!compared ? 'Primera marca · punto de partida' : row.current === target ? 'Igual a la ' : reached ? formatted(row.delta) + '% mejor que la ' : formatted(-row.delta) + '% por debajo de la '}{compared && reference}</p>
    </> : <p>Prueba sin registrar</p>}
    {row.goal != null && row.current != null && <p>{reached ? 'Meta alcanzada' :
      (row.lowerIsBetter ? 'Por recortar: ' : 'Por sumar: ') + formatted(Math.abs(row.current - row.goal)) + ' ' + row.unit}</p>}
    {row.date && <p>Medido el {formatDate(row.date)}</p>}
    {row.previous != null && <p>Anterior {formatted(row.previous)} {row.unit}{row.goal != null ? ' · Meta ' + formatted(row.goal) + ' ' + row.unit : ''}</p>}
    {row.previous == null && row.goal != null && <p>Meta {formatted(row.goal)} {row.unit}</p>}
  </article>;
}

function Dashboard({ history, position, panel }) {
  const [latest, ...previous] = history;
  const analysis = latest ? performanceAnalysis(latest, previous) : null;
  const profile = analysis?.position ?? positions[position];
  return <section ref={panel} tabIndex={-1} className="performance-results card" aria-label="Resultados de rendimiento">
    <div className="section-heading"><span className="icon-tile"><Gauge size={19} /></span><div><h2>Rendimiento en cancha</h2>
      <p>{latest ? profile.label + ' · ' + formatDate(latest.date) : 'Tus marcas frente a tu control anterior o meta.'}</p></div></div>
    {analysis ? <>
      <div className="metric-grid">{analysis.rows.map((row) => <MetricCard key={row.key} row={row} />)}</div>
      <div className="focus-card"><Target size={23} /><div>
        <h3>{analysis.focus ? 'Para trabajar primero: ' + analysis.focus.label : 'Enfoque por posición'}</h3>
        <p>{analysis.focus ? analysis.focus.focus : profile.note}</p>
        {!analysis.focus && !analysis.rows.some((row) => row.delta != null) && <p>Repetí las pruebas con el mismo método o cargá una meta para tener una comparación.</p>}
      </div></div>
      <details className="method controls-history"><summary>Historial de pruebas <ChevronDown size={16} className="summary-chevron" /></summary>
        <ul>{history.map((row) => <li key={row.requestId}><strong>{formatDate(row.date)}</strong><span>{positions[row.position].label}</span>
          <span>{entries.filter(([key]) => row[key] != null).map(([key, item]) => item.test + ' ' + formatted(row[key]) + ' ' + item.unit).join(' · ')}</span></li>)}</ul>
      </details>
    </> : <div className="focus-card"><Target size={22} /><div><h3>{profile ? profile.label : 'Medí tu punto de partida'}</h3>
      <p>{profile ? profile.note : 'Elegí un jugador y guardá al menos una prueba para ver su gráfico.'}</p></div></div>}
  </section>;
}

export default function Performance({ players, initialCi, newPlayer, onSelect }) {
  const [ci, setCi] = useState(initialCi || '');
  const [form, setForm] = useState(fresh);
  const [rows, setRows] = useState([]);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [errors, setErrors] = useState({});
  const request = useRef(null);
  const panel = useRef(null);
  const history = sorted(rows.filter((row) => row.ci === ci));
  const previous = history[0];

  function start(playerCi, row) {
    setCi(playerCi);
    onSelect(playerCi);
    setForm({ ...fresh(), position: row?.position ?? '', goals: row?.goals ?? {} });
    setErrors({});
    setNotice('');
    request.current = null;
  }

  async function reload() {
    setNotice('');
    try {
      const available = await loadPerformance();
      setRows(available);
      const selected = players.some((row) => row.ci === initialCi) ? initialCi : players.length === 1 ? players[0].ci : '';
      start(selected, sorted(available.filter((row) => row.ci === selected))[0]);
      setReady(true);
    } catch (error) {
      setNotice(error.message);
    }
  }
  useEffect(() => { reload(); }, []);

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setNotice('');
    const snapshot = JSON.stringify({ ...form, ci });
    if (snapshot !== request.current?.snapshot) request.current = { snapshot, id: crypto.randomUUID() };
    const input = { ...form, ci, requestId: request.current.id };
    const validation = validatePerformance(input);
    const player = players.find((item) => item.ci === ci);
    const age = ageAt(player?.birthDate, form.date);
    const problems = validation.errors ?? {};
    if (player && !problems.date && (!age || age.years < 10 || age.years > 17)) {
      problems.date = 'El jugador debe tener entre 10 y 17 años en la fecha de la prueba.';
    }
    if (Object.keys(problems).length) {
      setErrors(problems);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const record = await savePerformance(input);
      setRows((current) => [...current.filter((row) => row.requestId !== record.requestId), record]);
      setForm({ ...fresh(), date: form.date, position: form.position, goals: form.goals });
      setNotice('Prueba guardada.');
      request.current = null;
    } catch (error) {
      setErrors(error.fields ?? {});
      setNotice(error.message);
    } finally {
      setSaving(false);
    }
  }
  const error = (key) => errors[key] && <small className="field-error" role="alert">{errors[key]}</small>;
  const change = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  return <div className="performance-workspace">
    <form className="card performance-form" onSubmit={submit} noValidate>
      <div className="section-heading"><span className="icon-tile"><Activity size={19} /></span><div><h2>Registrar pruebas</h2><p>Podés guardar con una sola prueba.</p></div></div>
      {players.length === 0 ? <div className="performance-empty"><p>Primero cargá la ficha de un jugador.</p><button type="button" className="secondary" onClick={newPlayer}>Cargar medición</button></div> : <>
        <fieldset disabled={!ready || saving} className="performance-fields">
          <div className="grid performance-fields-grid">
            <label className="full">Jugador<select aria-label="Jugador" aria-invalid={Boolean(errors.ci)} value={ci} onChange={(event) => start(event.target.value, sorted(rows.filter((row) => row.ci === event.target.value))[0])}>
              <option value="">Elegir de la planilla</option>{[...players].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((player) => <option key={player.ci} value={player.ci}>{player.name} · {player.ci}</option>)}
            </select>{error('ci')}</label>
            <label>Posición<select aria-label="Posición" aria-invalid={Boolean(errors.position)} value={form.position} onChange={(event) => change('position', event.target.value)}><option value="">Elegir posición</option>
              {Object.entries(positions).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}</select>{error('position')}</label>
            <label>Fecha<input type="date" value={form.date} max={dateInParaguay()} onChange={(event) => change('date', event.target.value)} />{error('date')}</label>
          </div>
          <div className="grid performance-scores">
            {entries.map(([key, item]) => <label key={key}>{item.test} <span>({item.unit})</span>
              <input inputMode="decimal" maxLength={6} placeholder={key === 'jump' ? 'Ej. 110' : undefined}
                value={form[key]} onChange={(event) => change(key, event.target.value)} />{error(key)}</label>)}
          </div>
          {error('scores')}
          <details className="method goal-method"><summary><BookOpen size={17} /> Cómo medir el salto (opcional) <ChevronDown size={16} className="summary-chevron" /></summary>
            <div className="method-content">
              <ol>
                <li>Marcá una línea en piso firme. Poné una cinta métrica en el piso con el cero a la altura de esa línea.</li>
                <li>Con los pies detrás de la línea, el jugador salta hacia adelante desde parado y cae con ambos pies.</li>
                <li>Leé la distancia hasta el talón más cercano a la línea. Hacé dos intentos válidos y anotá el mayor en centímetros. Si midió 1,10 m, cargá 110.</li>
              </ol>
              <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC11863322/#tbl3" target="_blank" rel="noreferrer">Protocolo de salto horizontal</a>
            </div>
          </details>
          <details className="method goal-method"><summary><Target size={17} /> Metas del entrenador (opcional) <ChevronDown size={16} className="summary-chevron" /></summary>
            <div className="grid performance-scores">
              {entries.map(([key, item]) => <label key={key}>{item.test} ({item.unit})<input aria-label={'Meta de ' + item.label} inputMode="decimal" maxLength={6} value={form.goals[key] ?? ''}
                onChange={(event) => change('goals', { ...form.goals, [key]: event.target.value })} />{error(key + 'Goal')}</label>)}
            </div>
          </details>
          <button className="primary" disabled={saving}><Plus size={18} /> {saving ? 'Guardando…' : 'Guardar prueba'}</button>
        </fieldset>
        {history.length > 0 && <button type="button" className="text-button graph-link" onClick={() => panel.current?.focus()}>Ver gráfico del jugador</button>}
        {notice && <p className="registry-status" role="status">{notice}</p>}
        {!ready && notice && <button className="secondary" type="button" onClick={reload}>Volver a intentar</button>}
      </>}
    </form>
    <Dashboard panel={panel} history={history} position={form.position || previous?.position} />
    <details className="method card performance-guide">
      <summary><BookOpen size={18} /> Cómo hacer las pruebas <ChevronDown size={16} className="summary-chevron" /></summary>
      <div className="method-content"><p>Hagan un calentamiento. Registrá las pruebas en terreno seguro y con supervisión del entrenador. Usá la misma superficie, calzado y método de cronometraje en los controles.</p>
        <dl><div><dt>Carrera de 10 m</dt><dd>Marcá salida y llegada. Corré desde parado y registrá el tiempo en segundos.</dd></div>
          <div><dt>Circuito 5–10–5</dt><dd>Marcá tres líneas, separadas por 5 m. Salí del centro, recorré 5 m a un lado, 10 m al otro y volvé al centro. Conservá el mismo lado de salida en cada control.</dd></div></dl>
        <p>El gráfico compara marcas propias o metas del entrenador. La primera marca aparece en azul. La línea indica la referencia personal. Para comparar con una meta, cargala en «Metas del entrenador» al guardar la prueba.</p>
        <div className="method-links"><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6538502/" target="_blank" rel="noreferrer">Estudio sobre las exigencias por posición</a></div></div>
    </details>
  </div>;
}
