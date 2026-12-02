alter table public.cancha_performance
  drop constraint cancha_performance_jump_check,
  add constraint cancha_performance_jump_check check (jump between 1 and 350);
