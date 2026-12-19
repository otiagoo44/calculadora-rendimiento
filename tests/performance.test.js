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
  assert.equal(performanceAnalysis({ position: 'lateral', speed: 2.2, goals: {} }, []).focus.key, 'speed');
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
  assert.equal(agility.goal,5.98);
  assert.equal(jump.current,10);
  assert.equal(jump.goal,11);
});

test('goals advance after a qualifying test and preserve independent manual edits', () => {
  const first = {id:1, date:'2026-11-20', position:'lateral', speed:2.7, jump:100};
  const partial = {id:2, date:'2026-11-21', position:'lateral', agility:6};
  const attained = {id:3, date:'2026-11-22', position:'lateral', speed:2.5, jump:104};
  const selected = (latest, history, settings, index = 0) => performanceAnalysis(latest, history, settings).rows[index];
  assert.equal(selected(first, []).goal, 2.65);
  assert.equal(selected(partial, [first]).goal, 2.65);
  assert.equal(selected(attained, [partial, first]).goal, 2.45);
  assert.deepEqual(selected(attained, [partial, first]).lastReached, {goal:2.65,date:attained.date});
  assert.equal(selected(attained, [partial, first], {}, 2).goal,106);
  const manual = { speed: { goal:2.55, afterTestId:1 } };
  assert.equal(selected(partial, [first], manual).source,'manual');
  assert.deepEqual(selected(attained, [partial, first], manual).lastReached, {goal:2.55,date:attained.date});
  assert.equal(selected(first, [], {speed:{goal:null,afterTestId:1}}).goal,2.65);
  assert.equal(selected({...first,speed:1}, []).goal,null);
});
