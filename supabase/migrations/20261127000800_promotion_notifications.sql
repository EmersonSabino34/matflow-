-- =============================================================================
-- MATFLOW — 0800 Notify families when a graduation is recorded
-- =============================================================================

create or replace function public.promotions_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rank text;
begin
  if new.is_initial then
    return new;
  end if;
  select name into v_rank from public.ranks where id = new.rank_id;
  perform public.notify_student(
    new.student_id,
    'promotion.recorded',
    'Parabéns pela nova graduação! 🥋',
    v_rank || case when new.degree > 0 then ' · ' || new.degree || 'º grau' else '' end,
    null,
    'promotion:' || new.id::text
  );
  return new;
end;
$$;

create trigger promotions_notify after insert on public.promotions
  for each row execute function public.promotions_notify();

revoke execute on function public.promotions_notify() from public, anon, authenticated;
