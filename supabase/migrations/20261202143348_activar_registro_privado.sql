create schema cancha_private;
revoke all on schema cancha_private from public, anon, authenticated;
create table cancha_private.server_access (
  id boolean primary key check (id),
  token_hash text not null check (length(token_hash) = 64)
);
revoke all on cancha_private.server_access from public, anon, authenticated;
alter table cancha_private.server_access enable row level security;

-- Every call is authenticated before the privileged operation is selected.
create function cancha_private.registro(token text, operation text, payload jsonb)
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
          m.bmi, m.z_score as z, m.category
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

create function public.cancha_registro(token text, operation text, payload jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select cancha_private.registro(token,operation,payload);
$$;
revoke all on function cancha_private.registro(text,text,jsonb), public.cancha_registro(text,text,jsonb)
  from public, anon, authenticated, service_role;
grant usage on schema cancha_private to anon;
grant execute on function cancha_private.registro(text,text,jsonb), public.cancha_registro(text,text,jsonb) to anon;
