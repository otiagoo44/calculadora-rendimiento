import { ageAt } from './measurement.js';

export const activityLevels = {
  inactive: ['Inactivo', 'Poco movimiento fuera de las actividades cotidianas.'],
  low: ['Poco activo', 'Movimiento ligero o moderado adicional en una semana habitual.'],
  active: ['Activo', 'Movimiento moderado o vigoroso frecuente durante la semana.'],
  very: ['Muy activo', 'Entrenamiento intenso y frecuente, con mucha actividad a lo largo del día.'],
};
const coefficients = {
  inactive: [-447.51, 13.01, 13.15],
  low: [19.12, 8.62, 20.28],
  active: [-388.19, 12.66, 20.46],
  very: [-671.75, 15.38, 23.25],
};

export function nutritionReference(player, activity) {
  const age = ageAt(player.birthDate, player.measuredOn);
  if (!age || age.years < 8 || age.years > 18) return null;
  const adolescent = age.years >= 14;
  const micronutrients = [
    ['Calcio', age.years === 8 ? '1.000 mg' : '1.300 mg', 'Leche, yogur o bebidas de soja fortificadas.'],
    ['Hierro', adolescent ? '11 mg' : age.years === 8 ? '10 mg' : '8 mg', 'Carne, porotos o lentejas. Una fruta cítrica acompaña bien a las legumbres.'],
    ['Vitamina D', '15 µg', 'Pescados grasos y alimentos fortificados según la etiqueta.'],
    ['Vitamina C', adolescent ? '75 mg' : age.years === 8 ? '25 mg' : '45 mg', 'Naranja, mandarina, guayaba o locote.'],
  ];
  const limits = Object.hasOwn(coefficients, activity) && coefficients[activity];
  if (!limits || player.category === 'review') return { micronutrients };
  const [intercept, heightFactor, weightFactor] = limits;
  const energy = intercept + 3.68 * (age.exactMonths / 12)
    + heightFactor * player.heightCm + weightFactor * player.weightKg + (adolescent ? 20 : age.years === 8 ? 15 : 25);
  const grams = (min, max, kcalPerGram) => [min, max].map((fraction) => Math.round(energy * fraction / kcalPerGram / 5) * 5);
  return { micronutrients, kcal: Math.round(energy / 100) * 100, macros: [
    ['Carbohidratos', grams(.45, .65, 4), 'Arroz, mandioca, papa, avena, pan o fruta.'],
    ['Proteínas', grams(.10, .30, 4), 'Huevo, pescado, pollo, lácteos o legumbres.'],
    ['Grasas', grams(.25, .35, 9), 'Aceites vegetales, aguacate, semillas o maní si lo tolera.'],
  ] };
}
