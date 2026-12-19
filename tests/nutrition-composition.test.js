import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateComposition, validateControl } from '../src/lib/composition.js';
import { nutritionReference } from '../src/lib/nutrition.js';

test('skinfolds use mm, corrected girths use cm, and muscle stops at age 17', () => {
  const age = { years: 14, months: 0 };
  const skinfolds = { triceps: '12', calf: '10' };
  const muscle = { ...skinfolds, thigh: '14', armGirth: '25', thighGirth: '48', calfGirth: '35' };
  assert.equal(validateComposition(skinfolds, age, 174, 55).record.fatPercent.toFixed(2), '17.17');
  assert.equal(Number(validateComposition(muscle, age, 174, 55).record.musclePercent.toFixed(1)), 41.3);
  assert.ok(validateComposition(muscle, { years: 17, months: 0 }, 174, 55).errors.composition);
  assert.ok(validateComposition(skinfolds, { years: 17, months: 0 }, 174, 55).record);
  assert.ok(validateComposition({ triceps: 12 }, age, 174, 55).errors.calf);
  assert.ok(validateComposition({ ...muscle, armGirth: 75 }, age, 174, 10).errors.composition);
  assert.deepEqual(validateComposition({}, age, 174, 55), {});
});

test('the nutrition reference uses age, stature, mass, activity and growth allowance', () => {
  const player = { birthDate: '2012-11-20', measuredOn: '2026-11-20', heightCm: 174, weightKg: 55 };
  assert.equal(nutritionReference(player, 'active').kcal, 3000);
  assert.equal(nutritionReference(player, 'inactive').kcal, 2600);
  assert.equal(nutritionReference(player, '').kcal, undefined);
  assert.equal(nutritionReference({ ...player, category:'review' }, 'active').kcal, undefined);
  assert.equal(nutritionReference(player, 'active').micronutrients[1][1], '11 mg');
  assert.equal(nutritionReference({ ...player, birthDate: '2013-11-21' }, 'active').micronutrients[1][1], '8 mg');
  const input = { ci:'9010028', name:'Ficha opcional', birthDate:player.birthDate, measuredOn:player.measuredOn,
    height:174, weight:55, waist:70, composition:{triceps:12, calf:10, fatPercent:99} };
  assert.equal(validateControl(input).record.composition.fatPercent.toFixed(2), '17.17');
});
