import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { defaultTalk } from '../src/lib/talk.js';

test('schema protects players, saves controls once and stores edited talk', async () => {
  const db = new PGlite();
  try {
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    const folder = new URL('../supabase/migrations/', import.meta.url);
    for (const file of await readdir(folder)) await db.exec(await readFile(new URL(file, folder), 'utf8'));

    const data = { requestId: '60f29863-8f4c-42de-a76a-56525457e29a', ci: '9000000', name: 'Juan Prueba',
      birthDate: '2012-07-05', measuredOn: '2026-11-30', heightCm: 150, weightKg: 47, waistCm: 70,
      ageYears: 14, ageMonths: 4, bmi: 20.8888889, z: 0.8, category: 'expected' };
    const save = (record) => db.query('select public.cancha_save_measurement($1::jsonb)', [record]);
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await assert.rejects(() => db.query('select * from public.cancha_players'), { code: '42501' });
      await assert.rejects(() => db.query('select * from public.cancha_measurements'), { code: '42501' });
      await assert.rejects(() => db.query('select * from public.cancha_talk'), { code: '42501' });
      await assert.rejects(() => save(data), { code: '42501' });
    }
    await db.exec('set role service_role');
    await save(data);
    await save(data);
    await assert.rejects(() => save({ ...data, heightCm: 149 }), { code: 'PT409' });
    await assert.rejects(() => save({ ...data, birthDate: '2012-07-01' }), { code: 'PT409' });
    await save({ ...data, requestId: 'fbb24ae9-ed04-4534-9bbd-599be77b9942', measuredOn: '2026-11-28' });
    assert.equal((await db.query('select count(*)::int as n from public.cancha_measurements')).rows[0].n, 2);
    assert.equal((await db.query('select count(*)::int as n from public.cancha_players')).rows[0].n, 1);
    const performance = { requestId: 'fbb24ae9-ed04-4534-9bbd-599be77b9942', ci: data.ci,
      date: data.measuredOn, position: 'extremo', speed: 2.6, jump: 10, goals: { speed: 2.5 } };
    const savePerformance = (value) => db.query('select public.cancha_save_performance($1::jsonb)', [value]);
    await savePerformance(performance);
    await savePerformance(performance);
    await assert.rejects(() => savePerformance({ ...performance, speed: 2.7 }), { code: 'PT409' });
    await assert.rejects(() => savePerformance({ ...performance, date: '2019-11-10' }), { code: 'PT422' });
    assert.equal((await db.query('select count(*)::int as n from public.cancha_performance')).rows[0].n, 1);
    assert.equal((await db.query('select jump from public.cancha_performance')).rows[0].jump, '10.00');
    const putTalk = (talk) => db.query('insert into public.cancha_talk values (1, $1) on conflict (id) do update set content = excluded.content', [talk]);
    await putTalk(defaultTalk);
    await putTalk({ ...defaultTalk, title: 'Nuevo título para la prueba' });
    assert.equal((await db.query('select content from public.cancha_talk')).rows[0].content.title, 'Nuevo título para la prueba');
    await db.exec('reset role; set role anon');
    await assert.rejects(() => db.query('select * from public.cancha_performance'), { code: '42501' });
    await assert.rejects(() => savePerformance(performance), { code: '42501' });
    await db.exec('reset role');
    const token = 'a'.repeat(64);
    await db.query("insert into cancha_private.server_access values (true,encode(sha256(convert_to($1,'UTF8')),'hex'))", [token]);
    await db.exec('set role anon');
    const access = async (operation, payload, key = token) => (await db.query(
      'select public.cancha_registro($1,$2,$3::jsonb) as result', [key, operation, payload]
    )).rows[0].result;
    for (const op of ['delete-player','measurements','performance','save-talk','save-measurement']) {
      await assert.rejects(() => access(op, {}, 'b'.repeat(64)), {code:'PT403'});
    }
    await assert.rejects(() => db.query('select * from cancha_private.server_access'), {code:'42501'});
    const copy = {...data, ci:'9000009', requestId:'07f59fd2-b443-4296-80e8-2ca87315fd59'};
    const invalid = {...performance,ci:copy.ci,date:'2008-11-11'};
    await assert.rejects(() => db.query('select public.cancha_import_player($1,$2::jsonb)', [
      token,{measures:[copy],tests:[invalid]}
    ]), {code:'PT422'});
    assert.equal((await access('measurements',{})).some((row) => row.ci === copy.ci),false);
    const settings = await access('save-goals', {ci:data.ci,goals:{speed:2.5}});
    assert.equal(settings.speed.goal, 2.5);
    assert.equal(settings.speed.afterTestId, (await access('performance',{}))[0].id);
    const merged = await access('save-goals', {ci:data.ci,goals:{jump:null}});
    assert.equal(merged.speed.goal, 2.5);
    assert.equal(merged.jump.goal, null);
    const optional = {
      ...data, requestId:'acbcc11c-3305-4c9f-aaa3-d59489ef1366',
      composition:{triceps:12,calf:10,fatMethod:'slaughter-triceps-calf',fatPercent:17.17}
    };
    await access('save-measurement',optional);
    await access('save-measurement',optional);
    assert.deepEqual((await access('measurements',{})).find((row) => row.requestId === optional.requestId).composition, optional.composition);
    await assert.rejects(() => access('save-measurement', {...optional,composition:{...optional.composition,calf:11}}), {code:'PT409'});
    const adult = { ...data, ci:'8121581', requestId:'984ea4ce-c617-422c-adb2-111b0798d757',
      birthDate:'1986-11-30', ageYears:40, ageMonths:0, z:null, waistCm:null, scope:'external', reference:'adult' };
    await access('save-measurement', adult);
    const adultRow = (await access('measurements', { ci:adult.ci }))[0];
    assert.equal(adultRow.scope, 'external');
    assert.equal(adultRow.z, null);
    const adultTest = { ...performance, ci:adult.ci, scope:'external', requestId:'af55804a-dcaa-4ee4-b372-18893a9985eb' };
    await access('save-performance',adultTest);
    assert.equal((await access('performance', { ci:adult.ci }))[0].scope, 'external');
    await assert.rejects(() => access('save-performance', {...adultTest,scope:'school'}), {code:'PT422'});
    await access('delete-player',{ci:adult.ci,snapshot:await access('delete-preview',{ci:adult.ci})});
    const preview = await access('delete-preview', {ci:data.ci});
    assert.equal(preview.measurements,3);
    assert.equal(preview.performance,1);
    await access('save-performance', {...performance, requestId:'980b2a2f-a3f9-4bdd-8610-794c31c5de9f'});
    await assert.rejects(() => access('delete-player', {ci:data.ci,snapshot:preview}), {code:'PT409'});
    assert.equal((await access('measurements', {})).length,3);
    const updated = await access('delete-preview', {ci:data.ci});
    await access('delete-player', {ci:data.ci,snapshot:updated});
    assert.deepEqual(await access('performance', {}),[]);
    assert.deepEqual(await access('goal-settings', {}),{});
    assert.deepEqual(await access('measurements', {}),[]);
    assert.equal((await access('talk', {})).title,'Nuevo título para la prueba');
  } finally {
    await db.close();
  }
});
