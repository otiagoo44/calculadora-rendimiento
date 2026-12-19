alter table public.cancha_measurements
  drop constraint cancha_measurements_height_cm_check,
  drop constraint cancha_measurements_weight_kg_check,
  drop constraint cancha_measurements_waist_cm_check,
  drop constraint cancha_measurements_age_years_check,
  drop constraint cancha_measurements_category_check,
  alter column waist_cm drop not null,
  alter column bmi drop not null,
  alter column z_score drop not null,
  add column scope text not null default 'school',
  add column reference text not null default 'who2007',
  add check (height_cm between 35 and 275),
  add check (weight_kg between 1 and 500),
  add check (waist_cm between 18 and 275),
  add check (scope in ('school','external')),
  add check (age_years >= 0 and (scope = 'external' or age_years between 8 and 19)),
  add check (scope = 'external' or waist_cm is not null),
  add check (category in ('severe','thin','expected','risk','overweight','obesity','review','measurements')),
  add check (reference in ('who2007','who2006','adult','measurements')),
  add check ((reference = 'measurements') = (bmi is null)),
  add check ((reference in ('who2007','who2006')) = (z_score is not null));

alter table public.cancha_performance
  add column scope text not null default 'school' check (scope in ('school','external'));

create or replace function public.cancha_save_measurement(data jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  player record;
  measurement record;
begin
  insert into public.cancha_players(ci, name, birth_date)
    values (data->>'ci', data->>'name', (data->>'birthDate')::date)
    on conflict (ci) do nothing;
  select name, birth_date into strict player from public.cancha_players where ci = data->>'ci';
  if player.birth_date <> (data->>'birthDate')::date or player.name <> data->>'name' then
    raise sqlstate 'PT409' using message = 'La CI ya tiene una ficha con otros datos.';
  end if;

  insert into public.cancha_measurements (
    request_id, ci, measured_on, height_cm, weight_kg, waist_cm, age_years, age_months, bmi, z_score, category, composition, scope, reference
  ) values (
    (data->>'requestId')::uuid, data->>'ci', (data->>'measuredOn')::date,
    (data->>'heightCm')::numeric, (data->>'weightKg')::numeric, (data->>'waistCm')::numeric,
    (data->>'ageYears')::smallint, (data->>'ageMonths')::smallint,
    (data->>'bmi')::double precision, (data->>'z')::double precision, data->>'category', data->'composition',
    coalesce(data->>'scope','school'), coalesce(data->>'reference','who2007')
  ) on conflict (request_id) do nothing;

  select ci, measured_on, height_cm, weight_kg, waist_cm, composition, scope into strict measurement
    from public.cancha_measurements where request_id = (data->>'requestId')::uuid;
  if row(measurement.ci, measurement.measured_on, measurement.height_cm, measurement.weight_kg, measurement.waist_cm, measurement.composition, measurement.scope)
      is distinct from row(data->>'ci', (data->>'measuredOn')::date, (data->>'heightCm')::numeric,
        (data->>'weightKg')::numeric, (data->>'waistCm')::numeric, data->'composition', coalesce(data->>'scope','school')) then
    raise sqlstate 'PT409' using message = 'El intento anterior ya guardó otros valores.';
  end if;
end;
$$;

create or replace function public.cancha_save_performance(data jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  dob date;
  tested date := (data->>'date')::date;
  previous record;
  evaluation_scope text := coalesce(data->>'scope','school');
begin
  select birth_date into dob from public.cancha_players where ci = data->>'ci';
  if dob is null or tested < dob or tested > (now() at time zone 'America/Asuncion')::date
    or (evaluation_scope = 'school' and extract(year from age(tested, dob)) not between 8 and 19) then
    raise sqlstate 'PT422' using message = 'Revisá el jugador y la edad al realizar la prueba.';
  end if;
  insert into public.cancha_performance (request_id, ci, tested_on, position, speed, agility, jump, goals, scope)
  values (
    (data->>'requestId')::uuid, data->>'ci', tested, data->>'position',
    (data->>'speed')::numeric, (data->>'agility')::numeric, (data->>'jump')::numeric, data->'goals', evaluation_scope
  ) on conflict (request_id) do nothing;

  select ci, tested_on, position, speed, agility, jump, goals, scope into strict previous
  from public.cancha_performance where request_id = (data->>'requestId')::uuid;
  if row(previous.ci, previous.tested_on, previous.position, previous.speed, previous.agility, previous.jump, previous.goals, previous.scope)
      is distinct from row(data->>'ci', tested, data->>'position', (data->>'speed')::numeric, (data->>'agility')::numeric,
        (data->>'jump')::numeric, data->'goals', evaluation_scope) then
    raise sqlstate 'PT409' using message = 'El intento anterior ya guardó otros valores.';
  end if;
end;
$$;

create or replace function cancha_private.registro(token text, operation text, payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
  target text := payload->>'ci';
  cursor_id bigint;
begin
  if token is null or length(token) <> 64 or not exists (
    select 1 from cancha_private.server_access
    where token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex')
  ) then
    raise sqlstate 'PT403' using message = 'Acceso denegado.';
  end if;
  if operation in ('measurements','performance') then
    cursor_id := coalesce((payload->>'after')::bigint, 0);
    if operation = 'measurements' then
      select jsonb_agg(to_jsonb(r) order by r.id) into result from (
        select m.id, m.request_id as "requestId", m.ci, p.name, p.birth_date as "birthDate",
          m.measured_on as "measuredOn", m.height_cm as "heightCm", m.weight_kg as "weightKg",
          m.waist_cm as "waistCm", m.age_years as "ageYears", m.age_months as "ageMonths",
          m.bmi, m.z_score as z, m.category, m.composition, m.scope, m.reference
        from public.cancha_measurements m join public.cancha_players p using (ci)
        where m.id > cursor_id and (target is null or m.ci = target) order by m.id limit 300
      ) r;
    else
      select jsonb_agg(to_jsonb(r) order by r.id) into result from (
        select id, request_id as "requestId", ci, tested_on as date, position, speed, agility, jump, goals, scope
        from public.cancha_performance where id > cursor_id and (target is null or ci = target) order by id limit 300
      ) r;
    end if;
    return coalesce(result, '[]'::jsonb);
  elsif operation = 'save-measurement' then
    perform public.cancha_save_measurement(payload);
  elsif operation = 'save-performance' then
    perform public.cancha_save_performance(payload);
    return (select to_jsonb(id) from public.cancha_performance where request_id = (payload->>'requestId')::uuid);
  elsif operation = 'goal-settings' then
    return coalesce((select jsonb_object_agg(ci, goals) from cancha_private.player_goals where target is null or ci = target), '{}'::jsonb);
  elsif operation = 'save-goals' then
    perform 1 from public.cancha_players where ci = target for update;
    if not found then raise sqlstate 'PT404' using message = 'La ficha ya no existe.'; end if;
    select id into cursor_id from public.cancha_performance
      where ci = target order by tested_on desc, id desc limit 1;
    select jsonb_object_agg(key,jsonb_build_object('goal',value,'afterTestId',cursor_id))
      into result from jsonb_each(payload->'goals');
    insert into cancha_private.player_goals (ci,goals) values (target,result)
      on conflict (ci) do update set goals = cancha_private.player_goals.goals || excluded.goals
      returning goals into result;
    return result;
  elsif operation = 'talk' then
    return (select content from public.cancha_talk where id = 1);
  elsif operation = 'save-talk' then
    insert into public.cancha_talk(id,content) values (1,payload)
    on conflict (id) do update set content = excluded.content;
  elsif operation in ('delete-preview','delete-player') then
    perform 1 from public.cancha_players where ci = target for update;
    if not found then raise sqlstate 'PT404' using message = 'La ficha ya no existe.'; end if;
    select jsonb_build_object('ci',target,'measurements',count(*),'lastMeasurement',max(id))
      into result from public.cancha_measurements where ci = target;
    select result || jsonb_build_object('performance',count(*),'lastPerformance',max(id))
      into result from public.cancha_performance where ci = target;
    if operation = 'delete-preview' then return result; end if;
    if result is distinct from payload->'snapshot' then
      raise sqlstate 'PT409' using message = 'La ficha cambió.';
    end if;
    delete from public.cancha_performance where ci = target;
    delete from public.cancha_measurements where ci = target;
    delete from public.cancha_players where ci = target;
  else
    raise sqlstate 'PT400' using message = 'Operación desconocida.';
  end if;
  return 'true'::jsonb;
end;
$$;
