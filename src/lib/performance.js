import { dateInParaguay, normalizeCi, parseDecimal, scopeLabels } from './measurement.js';

export const positions = {
  portero: { label: 'Arquero', priorities: ['agility', 'jump'], note: 'Priorizá desplazarte y cambiar rápido de dirección. El salto complementa el trabajo de potencia de piernas.' },
  central: { label: 'Defensor central', priorities: ['jump', 'speed'], note: 'Dale prioridad a la potencia de piernas y a las primeras zancadas para los duelos y las coberturas.' },
  lateral: { label: 'Lateral o carrilero', priorities: ['speed', 'agility'], note: 'Entrená los primeros metros de la subida y los cambios de dirección al volver a defender.' },
  medio: { label: 'Mediocampista', priorities: ['agility', 'speed'], note: 'Practicá frenar, girar y salir rápido en espacios cortos.' },
  extremo: { label: 'Extremo', priorities: ['speed', 'agility'], note: 'Entrená la salida corta y el cambio de dirección que usás para desbordar.' },
  delantero: { label: 'Delantero centro', priorities: ['speed', 'jump'], note: 'Trabajá el arranque para desmarcarte y la potencia para saltar o salir rápido.' },
};

export const metrics = {
  speed: { label: 'Aceleración', test: 'Carrera de 10 m', unit: 's', min: 1, max: 25, lowerIsBetter: true, focus: 'Arranques cortos de 5 a 10 m con pausas y buena técnica.' },
  agility: { label: 'Cambio de dirección', test: 'Circuito 5–10–5', unit: 's', min: 2, max: 60, lowerIsBetter: true, focus: 'Practicá la frenada y el giro hacia ambos lados, primero a velocidad cómoda.' },
  jump: { label: 'Potencia de piernas', test: 'Salto horizontal', unit: 'cm', min: 1, max: 350, lowerIsBetter: false, focus: 'Practicá saltos desde parado y aterrizajes controlados con ambos pies.' },
};

export function validatePerformance(input) {
  const ci = normalizeCi(input.ci);
  const { requestId, date, position, scope = 'school' } = input;
  const errors = {};
  if (!/^\d{4,12}$/.test(ci)) errors.ci = 'Elegí un jugador de la planilla.';
  const parsedDate = new Date(String(date) + 'T00:00:00Z');
  if (!Number.isFinite(+parsedDate) || parsedDate.toISOString().slice(0, 10) !== date || date > dateInParaguay()) {
    errors.date = 'Elegí una fecha válida hasta hoy.';
  }
  if (!Object.hasOwn(positions, position)) errors.position = 'Elegí una posición.';
  if (!Object.hasOwn(scopeLabels, scope)) errors.scope = 'Elegí el tipo de evaluación.';
  const scores = {};
  const goals = {};
  for (const [key, metric] of Object.entries(metrics)) {
    const rangeMessage = 'Ingresá un valor entre ' + metric.min + ' y ' + metric.max + ' ' + metric.unit + '.';
    const score = parseDecimal(input[key]);
    if (score >= metric.min && score <= metric.max) scores[key] = score;
    else if (String(input[key] ?? '').trim()) errors[key] = rangeMessage;
    const goalInput = input.goals?.[key];
    if (String(goalInput ?? '').trim()) {
      const goal = parseDecimal(goalInput);
      if (goal >= metric.min && goal <= metric.max) goals[key] = goal;
      else errors[key + 'Goal'] = rangeMessage;
    }
  }
  if (!Object.keys(scores).length && !Object.keys(errors).some((key) => key in metrics)) {
    errors.scores = 'Ingresá al menos el resultado de una prueba.';
  }
  if (Object.keys(errors).length) return { errors };
  return { record: { requestId, ci, date, position, scope, ...scores, goals } };
}

export function validateGoals(input) {
  const errors = {};
  const goals = {};
  for (const [key, { min, max, unit }] of Object.entries(metrics)) {
    if (!String(input?.[key] ?? '').trim()) continue;
    const value = parseDecimal(input[key]);
    if (value >= min && value <= max) goals[key] = value;
    else errors[key] = 'Ingresá un valor entre ' + min + ' y ' + max + ' ' + unit + '.';
  }
  return { goals, errors };
}

function nextGoal(mark, metric) {
  const increment = metric.lowerIsBetter ? 0.01 : 1;
  const change = Math.max(increment, mark * 0.02);
  const target = metric.lowerIsBetter ? Math.max(metric.min, mark - change) : Math.min(metric.max, mark + change);
  const rounded = Number(target.toFixed(metric.lowerIsBetter ? 2 : 0));
  return rounded === mark ? null : rounded;
}

function goalProgress(controls, key, metric, setting) {
  let best;
  let goal;
  let lastReached;
  let source = 'automatic';
  let legacy;
  const pivot = setting && controls.findIndex((row) => row.id === setting.afterTestId);
  function applyOverride(value) {
    goal = value ?? (best == null ? undefined : nextGoal(best, metric));
    source = value == null ? 'automatic' : 'manual';
    lastReached = null;
  }

  // Records are newest-first. A manual change takes effect after its saved control.
  if (setting && pivot === -1) applyOverride(setting.goal);
  for (let index = controls.length - 1; index >= 0; index--) {
    const row = controls[index];
    const mark = row[key];
    const reached = (left, right) => metric.lowerIsBetter ? left <= right : left >= right;
    if (mark != null) {
      if (best == null || reached(mark, best)) best = mark;
      if (goal != null && reached(mark, goal)) {
        lastReached = { goal, date: row.date };
        goal = nextGoal(best, metric);
        source = 'automatic';
      } else if (goal === undefined) {
        goal = nextGoal(best, metric);
      }
    }

    if (!setting || (pivot >= 0 && index >= pivot)) {
      const historical = row.goals?.[key];
      if (historical != null && legacy !== historical) applyOverride(historical);
      legacy = historical;
    }
    if (setting && index === pivot) applyOverride(setting.goal);
  }
  return { goal, source, lastReached };
}

export function performanceAnalysis(latest, history, settings) {
  const position = positions[latest.position];
  const controls = [latest, ...history];
  const rows = Object.entries(metrics).map(([key, metric]) => {
    const marks = controls.filter((row) => row[key] != null);
    const current = marks[0]?.[key];
    const progress = goalProgress(controls, key, metric, settings?.[key]);
    const { goal } = progress;
    const previous = marks[1]?.[key];
    const reference = goal;
    const comparable = current != null && reference != null;
    const delta = comparable ? (current - reference) / reference * (metric.lowerIsBetter ? -100 : 100) : null;
    return { key, ...metric, current, date: marks[0]?.date, ...progress, previous, delta, priority: position.priorities.includes(key) };
  });
  const gaps = rows.filter(({ delta }) => delta < -0.05).sort((a, b) => {
    const weight = (row) => row.delta * (row.priority ? 1.5 : 1);
    return weight(a) - weight(b);
  });
  return { rows, focus: gaps[0], position };
}
