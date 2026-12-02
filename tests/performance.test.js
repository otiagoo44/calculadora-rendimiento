import assert from 'node:assert/strict';
import { test } from 'node:test';
import { performanceAnalysis, validatePerformance } from '../src/lib/performance.js';

test('compares three marks in the correct directions and weighs position', () => {
  const previous = [{ speed: 2.0, agility: 6.2, jump: 160 }];
  const latest = { position: 'extremo', speed: 2.2, agility: 5.5, jump: 140, goals: { agility: 6 } };
  const reading = performanceAnalysis(latest, previous);
  assert.equal(reading.focus.key, 'speed');
  assert.ok(reading.rows.find((row) => row.key === 'agility').delta > 0);
  assert.ok(reading.rows.find((row) => row.key === 'jump').delta < 0);
  assert.equal(performanceAnalysis({ ...latest, position: 'central' }, previous).focus.key, 'jump');
  assert.equal(performanceAnalysis({ position: 'lateral', speed: 2.2, goals: {} }, []).focus, undefined);
});

test('accepts one or more tests using decimal comma and validates units', () => {
  const base = { ci: '9.012.347', date: '2026-11-20', position: 'portero' };
  assert.ok(validatePerformance(base).errors.scores);
  assert.equal(validatePerformance({ ...base, speed: '2,15' }).record.speed, 2.15);
  assert.equal(validatePerformance({ ...base, jump: '10' }).record.jump, 10);
  assert.ok(validatePerformance({ ...base, jump: '0' }).errors.jump);
  assert.ok(validatePerformance({ ...base, speed: '150' }).errors.speed);
  assert.ok(validatePerformance({ ...base, jump: 180, goals: { agility: 'diez' } }).errors.agilityGoal);
});

test('each test keeps its latest mark and its own previous control', () => {
  const reading = performanceAnalysis({ position:'medio', date:'2026-11-23', agility:6.1, goals:{speed:2.4} }, [
    { date:'2026-11-22', speed:2.6 }, { date:'2026-11-21', speed:2.7, jump:10 },
  ]);
  const [speed, agility, jump] = reading.rows;
  assert.deepEqual([speed.current,speed.previous,speed.goal,speed.date], [2.6,2.7,2.4,'2026-11-22']);
  assert.equal(agility.delta,null);
  assert.equal(jump.current,10);
  assert.equal(jump.delta,null);
});
