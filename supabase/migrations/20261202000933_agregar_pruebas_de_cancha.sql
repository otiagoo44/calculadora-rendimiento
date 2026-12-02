create table public.cancha_performance (
  id bigint generated always as identity primary key,
  request_id uuid not null unique,
  ci text not null references public.cancha_players(ci),
  tested_on date not null,
  position text not null check (position in ('portero','central','lateral','medio','extremo','delantero')),
  speed numeric(5,2) check (speed between 1 and 25),
  agility numeric(5,2) check (agility between 2 and 60),
  jump numeric(5,2) check (jump between 15 and 350),
  goals jsonb not null check (jsonb_typeof(goals) = 'object'),
  check (num_nonnulls(speed, agility, jump) > 0)
);

create index cancha_performance_history on public.cancha_performance (ci, tested_on desc, id desc);
alter table public.cancha_performance enable row level security;
revoke all on public.cancha_performance from public, anon, authenticated, service_role;
revoke all on sequence public.cancha_performance_id_seq from public, anon, authenticated, service_role;
grant select, insert on public.cancha_performance to service_role;
grant usage on sequence public.cancha_performance_id_seq to service_role;

create function public.cancha_save_performance(data jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  dob date;
  tested date := (data->>'date')::date;
  previous record;
begin
  select birth_date into dob from public.cancha_players where ci = data->>'ci';
  if dob is null or extract(year from age(tested, dob)) not between 10 and 17 then
    raise sqlstate 'PT422' using message = 'Revisá el jugador y la edad al realizar la prueba.';
  end if;
  insert into public.cancha_performance (request_id, ci, tested_on, position, speed, agility, jump, goals)
  values (
    (data->>'requestId')::uuid, data->>'ci', tested, data->>'position',
    (data->>'speed')::numeric, (data->>'agility')::numeric, (data->>'jump')::numeric, data->'goals'
  ) on conflict (request_id) do nothing;

  select ci, tested_on, position, speed, agility, jump, goals into strict previous
  from public.cancha_performance where request_id = (data->>'requestId')::uuid;
  if row(previous.ci, previous.tested_on, previous.position, previous.speed, previous.agility, previous.jump, previous.goals)
      is distinct from row(data->>'ci', tested, data->>'position', (data->>'speed')::numeric, (data->>'agility')::numeric,
        (data->>'jump')::numeric, data->'goals') then
    raise sqlstate 'PT409' using message = 'El intento anterior ya guardó otros valores.';
  end if;
end;
$$;

revoke all on function public.cancha_save_performance(jsonb) from public, anon, authenticated;
grant execute on function public.cancha_save_performance(jsonb) to service_role;
