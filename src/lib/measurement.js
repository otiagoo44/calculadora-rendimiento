import { whoBoys } from './who-boys.js';
import { whoPreschoolBoys } from './who-preschool-boys.js';

export const categories = {
  severe: { label: 'Delgadez severa', ends: 'Z < −3' },
  thin: { label: 'Delgadez', ends: '−3 a menos de −2' },
  expected: { label: 'Rango esperado', ends: '−2 a +1' },
  overweight: { label: 'Sobrepeso', ends: 'Más de +1 a +2' },
  obesity: { label: 'Obesidad', ends: 'Z > +2' },
  risk: { label: 'Riesgo de sobrepeso', ends: 'OMS 2006' },
  measurements: { label: 'Solo mediciones', ends: 'Primera infancia' },
  review: { label: 'Verificar medidas', ends: '|Z| > 5' },
};

export function dateInParaguay(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'America/Asuncion', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (type) => parts.find((item) => item.type === type).value;
  return [part('year'), part('month'), part('day')].join('-');
}

function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return null;
  const iso = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+iso) && iso.toISOString().slice(0, 10) === value ? iso : null;
}

export function ageAt(birthDate, measuredOn) {
  const birth = parseDate(birthDate);
  const measured = parseDate(measuredOn);
  if (!birth || !measured || measured < birth) return null;
  const displayedMonths =
    (measured.getUTCFullYear() - birth.getUTCFullYear()) * 12 +
    measured.getUTCMonth() - birth.getUTCMonth() -
    Number(measured.getUTCDate() < birth.getUTCDate());
  return {
    years: Math.floor(displayedMonths / 12),
    months: displayedMonths % 12,
    days: (measured - birth) / 86_400_000,
    exactMonths: (measured - birth) / 86_400_000 / 30.4375,
  };
}

export function categoryFor(z) {
  if (Math.abs(z) > 5) return 'review';
  if (z < -3) return 'severe';
  if (z < -2) return 'thin';
  if (z <= 1) return 'expected';
  if (z <= 2) return 'overweight';
  return 'obesity';
}

export const scopeLabels = { school: 'Escuela', external: 'Evaluación externa' };
export const referenceLabels = {
  who2007: 'IMC para la edad · OMS 2007',
  who2006: 'IMC para la edad · OMS 2006',
  adult: 'IMC · referencia OMS para adultos',
  measurements: 'Mediciones antropométricas',
};

export function evaluationAgeError(age, scope) {
  if (!age) return 'La fecha de evaluación debe ser igual o posterior al nacimiento.';
  if (scope !== 'external' && (age.years < 8 || age.years > 19)) {
    return 'La escuela evalúa de 8 a 19 años. Para otra edad elegí Evaluación externa.';
  }
  return '';
}

function lmsScore(bmi, [l, m, s]) {
  const valueAt = (z) => l === 0 ? m * Math.exp(s * z) : m * (1 + l * s * z) ** (1 / l);
  const z = l === 0 ? Math.log(bmi / m) / s : Math.expm1(l * Math.log(bmi / m)) / (l * s);
  if (z > 3) return 3 + (bmi - valueAt(3)) / (valueAt(3) - valueAt(2));
  if (z < -3) return -3 + (bmi - valueAt(-3)) / (valueAt(-2) - valueAt(-3));
  return z;
}

export function whoZScore(bmi, exactMonths) {
  if (exactMonths < 60 || exactMonths >= 229) return null;
  const lower = Math.floor(exactMonths);
  const fraction = exactMonths - lower;
  const current = whoBoys[lower - 60];
  const next = whoBoys[lower + 1 - 60];
  return lmsScore(bmi, current.map((value, index) => value + (next[index] - value) * fraction));
}

export function calculate(birthDate, measuredOn, heightCm, weightKg, scope = 'school') {
  const age = ageAt(birthDate, measuredOn);
  if (evaluationAgeError(age, scope)) return null;
  if (!(heightCm >= 35 && heightCm <= 275 && weightKg >= 1 && weightKg <= 500)) return null;
  const ages = { ageYears: age.years, ageMonths: age.months };
  if (age.years < 2) return { ...ages, bmi: null, z: null, category: 'measurements', reference: 'measurements' };

  const bmi = weightKg / (heightCm / 100) ** 2;
  if (age.years < 5) {
    // WHO Anthro tabulates standing height from day 731. Day 730 is the transition.
    const z = lmsScore(bmi, whoPreschoolBoys[Math.max(731, age.days) - 731]);
    const category = z > 5 || z < -5 ? 'review' : z > 3 ? 'obesity' : z > 2 ? 'overweight' :
      z > 1 ? 'risk' : z < -3 ? 'severe' : z < -2 ? 'thin' : 'expected';
    return { ...ages, bmi, z, category, reference: 'who2006' };
  }
  if (age.exactMonths < 229) {
    const z = whoZScore(bmi, Math.max(60, age.exactMonths));
    return { ...ages, bmi, z, category: categoryFor(z), reference: 'who2007' };
  }
  const category = bmi >= 30 ? 'obesity' : bmi >= 25 ? 'overweight' : bmi >= 18.5 ? 'expected' : 'thin';
  return { ...ages, bmi, z: null, category, reference: 'adult' };
}

export function normalizeCi(value) {
  return String(value ?? '').trim().replace(/[.\s-]/g, '');
}

export function parseDecimal(value) {
  const input = String(value ?? '').trim();
  if (!/^\d{1,3}(?:[,.]\d{1,2})?$/.test(input)) return NaN;
  return Number(input.replace(',', '.'));
}

export function validateMeasurement(input) {
  const { requestId, birthDate, measuredOn, scope = 'school' } = input;
  const ci = normalizeCi(input.ci);
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const heightCm = parseDecimal(input.height);
  const weightKg = parseDecimal(input.weight);
  const waistCm = parseDecimal(input.waist);
  const age = ageAt(birthDate, measuredOn);
  const errors = {};
  if (!/^\d{4,12}$/.test(ci)) errors.ci = 'Ingresá la cédula con 4 a 12 dígitos.';
  if (name.length < 2 || name.length > 100) errors.name = 'Ingresá entre 2 y 100 caracteres.';
  if (!parseDate(birthDate)) errors.birthDate = 'Ingresá la fecha de nacimiento.';
  if (!parseDate(measuredOn) || measuredOn > dateInParaguay()) {
    errors.measuredOn = 'Ingresá una fecha válida, hasta el día de hoy.';
  }
  if (!Object.hasOwn(scopeLabels, scope)) errors.scope = 'Elegí el tipo de evaluación.';
  if (!errors.birthDate && !errors.measuredOn) {
    const ageError = evaluationAgeError(age, scope);
    if (ageError) errors.birthDate = ageError;
  }
  if (!(heightCm >= 35 && heightCm <= 275)) errors.height = 'Revisá la longitud o altura en cm (35 a 275).';
  if (!(weightKg >= 1 && weightKg <= 500)) errors.weight = 'Revisá el peso en kg (1 a 500).';
  const waistOptional = scope === 'external' && String(input.waist ?? '').trim() === '';
  if (!waistOptional && !(waistCm >= 18 && waistCm <= 275)) errors.waist = 'Revisá la circunferencia en cm (18 a 275).';
  if (Object.keys(errors).length) return { errors };
  return { record: {
    requestId, ci, name, birthDate, measuredOn, heightCm, weightKg, waistCm: waistOptional ? null : waistCm, scope,
    ...calculate(birthDate, measuredOn, heightCm, weightKg, scope),
  } };
}
