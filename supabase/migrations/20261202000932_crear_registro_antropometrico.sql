create table public.cancha_players (
  ci text primary key check (ci ~ '^[0-9]{4,12}$'),
  name text not null check (char_length(name) between 2 and 100),
  birth_date date not null
);

create table public.cancha_measurements (
  id bigint generated always as identity primary key,
  request_id uuid not null unique,
  ci text not null references public.cancha_players(ci),
  measured_on date not null,
  height_cm numeric(5,2) not null check (height_cm between 80 and 250),
  weight_kg numeric(5,2) not null check (weight_kg between 10 and 300),
  waist_cm numeric(5,2) not null check (waist_cm between 30 and 250),
  age_years smallint not null check (age_years between 10 and 17),
  age_months smallint not null check (age_months between 0 and 11),
  bmi double precision not null check (bmi > 0),
  z_score double precision not null,
  category text not null check (category in ('severe','thin','expected','overweight','obesity','review')),
  created_at timestamptz not null default now()
);

create index cancha_measurements_player_history on public.cancha_measurements (ci, measured_on desc, id desc);

alter table public.cancha_players enable row level security;
alter table public.cancha_measurements enable row level security;
revoke all on public.cancha_players, public.cancha_measurements from public, anon, authenticated, service_role;
revoke all on sequence public.cancha_measurements_id_seq from public, anon, authenticated, service_role;
grant select, insert on public.cancha_players, public.cancha_measurements to service_role;
grant usage on sequence public.cancha_measurements_id_seq to service_role;

create function public.cancha_save_measurement(data jsonb)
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
    request_id, ci, measured_on, height_cm, weight_kg, waist_cm, age_years, age_months, bmi, z_score, category
  ) values (
    (data->>'requestId')::uuid, data->>'ci', (data->>'measuredOn')::date,
    (data->>'heightCm')::numeric, (data->>'weightKg')::numeric, (data->>'waistCm')::numeric,
    (data->>'ageYears')::smallint, (data->>'ageMonths')::smallint,
    (data->>'bmi')::double precision, (data->>'z')::double precision, data->>'category'
  ) on conflict (request_id) do nothing;

  select ci, measured_on, height_cm, weight_kg, waist_cm into strict measurement
    from public.cancha_measurements where request_id = (data->>'requestId')::uuid;
  if row(measurement.ci, measurement.measured_on, measurement.height_cm, measurement.weight_kg, measurement.waist_cm)
      is distinct from row(data->>'ci', (data->>'measuredOn')::date, (data->>'heightCm')::numeric,
        (data->>'weightKg')::numeric, (data->>'waistCm')::numeric) then
    raise sqlstate 'PT409' using message = 'El intento anterior ya guardó otros valores.';
  end if;
end;
$$;

revoke all on function public.cancha_save_measurement(jsonb) from public, anon, authenticated;
grant execute on function public.cancha_save_measurement(jsonb) to service_role;

create table public.cancha_talk (
  id smallint primary key check (id = 1),
  content jsonb not null check (jsonb_typeof(content) = 'object')
);

alter table public.cancha_talk enable row level security;
revoke all on public.cancha_talk from public, anon, authenticated, service_role;
grant select, insert, update on public.cancha_talk to service_role;
