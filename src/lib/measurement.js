import { whoBoys } from './who-boys.js';

export const categories = {
  severe: { label: 'Delgadez severa', ends: 'Z < −3' },
  thin: { label: 'Delgadez', ends: '−3 a menos de −2' },
  expected: { label: 'Rango esperado', ends: '−2 a +1' },
  overweight: { label: 'Sobrepeso', ends: 'Más de +1 a +2' },
  obesity: { label: 'Obesidad', ends: 'Z > +2' },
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

export function whoZScore(bmi, exactMonths) {
  const lower = Math.floor(exactMonths);
  const fraction = exactMonths - lower;
  const current = whoBoys[lower - 119];
  const next = whoBoys[lower + 1 - 119];
  const [l, m, s] = current.map((value, index) => value + (next[index] - value) * fraction);
  const valueAt = (z) => m * (1 + l * s * z) ** (1 / l);
  const z = Math.expm1(l * Math.log(bmi / m)) / (l * s);
  if (z > 3) return 3 + (bmi - valueAt(3)) / (valueAt(3) - valueAt(2));
  if (z < -3) return -3 + (bmi - valueAt(-3)) / (valueAt(-2) - valueAt(-3));
  return z;
}

export function calculate(birthDate, measuredOn, heightCm, weightKg) {
  const age = ageAt(birthDate, measuredOn);
  if (!age || age.years < 10 || age.years > 17) return null;
  if (!(heightCm >= 80 && heightCm <= 250 && weightKg >= 10 && weightKg <= 300)) return null;
  const bmi = weightKg / (heightCm / 100) ** 2;
  const z = whoZScore(bmi, age.exactMonths);
  return { ageYears: age.years, ageMonths: age.months, bmi, z, category: categoryFor(z) };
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
  const { requestId, birthDate, measuredOn } = input;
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
  if (!errors.birthDate && !errors.measuredOn && (!age || age.years < 10 || age.years > 17)) {
    errors.birthDate = 'El jugador debe tener entre 10 y 17 años al medirlo.';
  }
  if (!(heightCm >= 80 && heightCm <= 250)) errors.height = 'Revisá la altura en cm (80 a 250).';
  if (!(weightKg >= 10 && weightKg <= 300)) errors.weight = 'Revisá el peso en kg (10 a 300).';
  if (!(waistCm >= 30 && waistCm <= 250)) errors.waist = 'Revisá la circunferencia en cm (30 a 250).';
  if (Object.keys(errors).length) return { errors };
  return { record: {
    requestId, ci, name, birthDate, measuredOn, heightCm, weightKg, waistCm,
    ...calculate(birthDate, measuredOn, heightCm, weightKg),
  } };
}
