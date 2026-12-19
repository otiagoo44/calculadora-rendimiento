import { ageAt, parseDecimal, validateMeasurement } from './measurement.js';

export const skinfoldFields = {
  triceps: ['Pliegue de tríceps', 'mm', 2, 60],
  calf: ['Pliegue de pantorrilla', 'mm', 2, 60],
};
export const muscleFields = {
  thigh: ['Pliegue del muslo', 'mm', 2, 60],
  armGirth: ['Perímetro de brazo relajado', 'cm', 10, 75],
  thighGirth: ['Perímetro medio de muslo', 'cm', 15, 120],
  calfGirth: ['Perímetro de pantorrilla', 'cm', 12, 85],
};
export const compositionFields = { ...skinfoldFields, ...muscleFields };

export function validateComposition(input, age, heightCm, weightKg) {
  const entered = (key) => String(input?.[key] ?? '').trim().length > 0;
  if (!Object.keys(compositionFields).some(entered)) return {};
  const includeMuscle = Object.keys(muscleFields).some(entered);
  const errors = {};
  const values = {};
  for (const [key, [label, unit, min, max]] of Object.entries(includeMuscle ? compositionFields : skinfoldFields)) {
    const value = parseDecimal(input?.[key]);
    if (value >= min && value <= max) values[key] = value;
    else errors[key] = entered(key) ? 'Revisá la medida en ' + unit + ' (' + min + '–' + max + ').' : 'Completá ' + label.toLowerCase() + '.';
  }
  if (!age) errors.composition = 'Revisá las fechas de nacimiento y de medición.';
  else if (age.years < 8 || age.years > 18) errors.composition = 'Esta estimación de grasa se usa de 8 a 18 años. Podés quitar los pliegues para guardar.';
  else if (includeMuscle && age.years > 16) errors.composition = 'De 17 a 18 está disponible la estimación de grasa. Quitá las medidas de músculo para guardar.';
  if (Object.keys(errors).length) return { errors };

  const fatPercent = 0.735 * (values.triceps + values.calf) + 1;
  let musclePercent;
  if (includeMuscle) {
    if (!Number.isFinite(heightCm) || !Number.isFinite(weightKg) || heightCm <= 0 || weightKg <= 0) {
      return { errors: { composition: 'Completá la altura y el peso para estimar el músculo.' } };
    }
    const arm = values.armGirth - Math.PI * values.triceps / 10;
    const thigh = values.thighGirth - Math.PI * values.thigh / 10;
    const calf = values.calfGirth - Math.PI * values.calf / 10;
    const muscleKg = heightCm / 100 * (0.0064 * arm ** 2 + 0.0032 * thigh ** 2 + 0.0015 * calf ** 2)
      + 2.56 + 0.136 * (age.years + age.months / 12);
    musclePercent = 100 * muscleKg / weightKg;
    if (Math.min(arm, thigh, calf) <= 0 || musclePercent + fatPercent >= 100) {
      return { errors: { composition: 'Las medidas combinadas dan un resultado incompatible. Revisá las unidades, los pliegues y el peso.' } };
    }
  }
  return { record: {
    ...values, fatMethod: 'slaughter-triceps-calf', fatPercent,
    ...(includeMuscle ? { muscleMethod: 'poortmans-2005', musclePercent } : {}),
  } };
}

export function validateControl(input) {
  const base = validateMeasurement(input);
  const extra = validateComposition(input.composition, ageAt(input.birthDate, input.measuredOn),
    parseDecimal(input.height), parseDecimal(input.weight));
  if (base.errors || extra.errors) return { errors: { ...base.errors, ...extra.errors } };
  return { record: { ...base.record, ...(extra.record && { composition: extra.record }) } };
}
