alter table public.cancha_measurements add column composition jsonb
  check (composition is null or jsonb_typeof(composition) = 'object');

create table cancha_private.player_goals (
  ci text primary key references public.cancha_players(ci) on delete cascade,
  goals jsonb not null check (jsonb_typeof(goals) = 'object')
);
alter table cancha_private.player_goals enable row level security;
revoke all on cancha_private.player_goals from public, anon, authenticated;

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
    request_id, ci, measured_on, height_cm, weight_kg, waist_cm, age_years, age_months, bmi, z_score, category, composition
  ) values (
    (data->>'requestId')::uuid, data->>'ci', (data->>'measuredOn')::date,
    (data->>'heightCm')::numeric, (data->>'weightKg')::numeric, (data->>'waistCm')::numeric,
    (data->>'ageYears')::smallint, (data->>'ageMonths')::smallint,
    (data->>'bmi')::double precision, (data->>'z')::double precision, data->>'category', data->'composition'
  ) on conflict (request_id) do nothing;

  select ci, measured_on, height_cm, weight_kg, waist_cm, composition into strict measurement
    from public.cancha_measurements where request_id = (data->>'requestId')::uuid;
  if row(measurement.ci, measurement.measured_on, measurement.height_cm, measurement.weight_kg, measurement.waist_cm, measurement.composition)
      is distinct from row(data->>'ci', (data->>'measuredOn')::date, (data->>'heightCm')::numeric,
        (data->>'weightKg')::numeric, (data->>'waistCm')::numeric, data->'composition') then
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
          m.bmi, m.z_score as z, m.category, m.composition
        from public.cancha_measurements m join public.cancha_players p using (ci)
        where m.id > cursor_id order by m.id limit 300
      ) r;
    else
      select jsonb_agg(to_jsonb(r) order by r.id) into result from (
        select id, request_id as "requestId", ci, tested_on as date, position, speed, agility, jump, goals
        from public.cancha_performance where id > cursor_id order by id limit 300
      ) r;
    end if;
    return coalesce(result, '[]'::jsonb);
  elsif operation = 'save-measurement' then
    perform public.cancha_save_measurement(payload);
  elsif operation = 'save-performance' then
    perform public.cancha_save_performance(payload);
    return (select to_jsonb(id) from public.cancha_performance where request_id = (payload->>'requestId')::uuid);
  elsif operation = 'goal-settings' then
    return coalesce((select jsonb_object_agg(ci, goals) from cancha_private.player_goals), '{}'::jsonb);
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
