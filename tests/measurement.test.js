import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ageAt, calculate, categoryFor, validateMeasurement, whoZScore } from '../src/lib/measurement.js';

test('WHO AnthroPlus v1.1.0 male sample z-scores', () => {
  const source = [
    [166.59, 50.7, 153.7, 0.94],
    [184.09, 84.6, 181.7, 1.66],
  ];
  for (const [age, weight, height, expected] of source) {
    assert.equal(Number(whoZScore(weight / (height / 100) ** 2, age).toFixed(2)), expected);
  }
});

test('enforces calendar age and handles leap years and invalid dates', () => {
  assert.equal(calculate('2016-12-01', '2026-11-30', 150, 45), null);
  assert.equal(calculate('2016-12-01', '2026-12-01', 150, 45).ageYears, 10);
  assert.equal(calculate('2008-12-01', '2026-11-30', 150, 45).ageYears, 17);
  assert.equal(calculate('2008-12-01', '2026-12-01', 150, 45), null);
  assert.equal(ageAt('2012-02-29', '2024-02-29').years, 12);
  assert.equal(ageAt('2012-02-30', '2024-02-29'), null);
});

test('same BMI changes interpretation by age', () => {
  const younger = calculate('2014-12-01', '2026-12-01', 160, 56);
  const older = calculate('2010-12-01', '2026-12-01', 160, 56);
  assert.equal(older.bmi, younger.bmi);
  assert.equal(younger.category, 'overweight');
  assert.equal(older.category, 'expected');
});

test('cuts use unrounded scores and flag extremes', () => {
  for (const [z, expected] of [
    [-5.01, 'review'], [-5, 'severe'], [-3.001, 'severe'], [-3, 'thin'], [-2.001, 'thin'],
    [-2, 'expected'], [1, 'expected'], [1.001, 'overweight'], [2, 'overweight'],
    [2.001, 'obesity'], [5, 'obesity'], [5.01, 'review'],
  ]) assert.equal(categoryFor(z), expected);
});

test('accepts Paraguayan CI formatting and decimals', () => {
  const input = { ci: ' 5.981.324 ', name: ' Samuel Ejemplo ', birthDate: '2010-01-11', measuredOn: '2025-11-20',
    height: '171,4', weight: '55.5', waist: '67,00' };
  const { record } = validateMeasurement(input);
  assert.equal(record.ci, '5981324');
  assert.equal(record.name, 'Samuel Ejemplo');
  assert.equal(record.heightCm, 171.4);
  assert.equal(record.waistCm, 67);
  assert.ok(validateMeasurement({ ...input, height: '1,71' }).errors.height);
});
