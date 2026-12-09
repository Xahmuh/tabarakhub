do $migration$
declare
  definition text := pg_get_functiondef('public.delivery_orders_guard_branch_update()'::regprocedure);
  anchor text := 'if public.current_app_can_manage() then';
begin
  if strpos(definition, anchor) = 0 then
    raise exception 'Delivery branch guard anchor not found';
  end if;
  execute replace(definition, anchor, $guard$
  if v_role = 'branch' and old.branch_id = v_branch_id
    and delivery_customers_private.branch_feature('delivery') = 'edit'
    and old.benefit_pay_auto_confirmed_at is not null
    and old.payment_type = 'BP' and old.payment_collection_status = 'paid'
    and old.delivery_status in ('recorded', 'assigned', 'picked_up', 'delivered')
    and old.deleted_at is null
    and not exists (select 1 from public.delivery_recording_voids v where v.order_id = old.id)
    and new.benefit_pay_received_time is not null
    and (to_jsonb(new) - array['benefit_pay_received_time', 'updated_at', 'updated_by'])
      = (to_jsonb(old) - array['benefit_pay_received_time', 'updated_at', 'updated_by'])
  then
    new.updated_at := now();
    new.updated_by := auth.uid();
    return new;
  end if;

  if public.current_app_can_manage() then$guard$);
end;
$migration$;

create function public.app_delivery_edit_auto_confirmed_bp_time(
  p_order_id uuid,
  p_received_time time without time zone
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  saved_time time without time zone;
begin
  if actor is null or not coalesce(
    public.current_app_can_manage()
    or (public.current_app_role() = 'branch' and delivery_customers_private.branch_feature('delivery') = 'edit'),
    false
  ) then
    raise exception 'Delivery edit permission is required' using errcode = '42501';
  end if;
  if p_received_time is null or p_received_time >= time '24:00' then
    raise exception 'Enter a valid Benefit Pay receipt time' using errcode = '22023';
  end if;

  update public.delivery_orders o
  set benefit_pay_received_time = p_received_time,
      updated_at = now(),
      updated_by = actor
  where o.id = p_order_id
    and (public.current_app_can_manage() or o.branch_id = public.current_app_branch_id())
    and o.benefit_pay_auto_confirmed_at is not null
    and o.payment_type = 'BP' and o.payment_collection_status = 'paid'
    and o.delivery_status in ('recorded', 'assigned', 'picked_up', 'delivered')
    and o.deleted_at is null
    and not exists (select 1 from public.delivery_recording_voids v where v.order_id = o.id)
  returning o.benefit_pay_received_time into saved_time;

  if not found then
    raise exception 'This Benefit Pay receipt is unavailable for correction' using errcode = '42501';
  end if;
  return to_char(date '2000-01-01' + saved_time, 'HH24:MI');
end;
$$;

revoke all on function public.app_delivery_edit_auto_confirmed_bp_time(uuid, time without time zone) from public, anon, authenticated;
grant execute on function public.app_delivery_edit_auto_confirmed_bp_time(uuid, time without time zone) to authenticated;
