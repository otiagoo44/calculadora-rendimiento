-- All of a player's locally recorded controls are imported in one transaction.
create function public.cancha_import_player(token text, payload jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare entry jsonb;
begin
  if coalesce(jsonb_array_length(payload->'measures'), 0) + coalesce(jsonb_array_length(payload->'tests'), 0) < 1 then
    raise sqlstate 'PT400' using message = 'Ficha vacía.';
  end if;
  for entry in select value from jsonb_array_elements(payload->'measures') loop
    perform cancha_private.registro(token, 'save-measurement', entry);
  end loop;
  for entry in select value from jsonb_array_elements(payload->'tests') loop
    perform cancha_private.registro(token, 'save-performance', entry);
  end loop;
  return 'true'::jsonb;
end;
$$;
revoke all on function public.cancha_import_player(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.cancha_import_player(text,jsonb) to anon;
