create function delivery_customers_private.enforce_auto_confirmed_bp_time_edit_window()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.benefit_pay_auto_confirmed_at is not null
    and old.payment_type = 'BP' and new.payment_type = 'BP'
    and new.benefit_pay_received_time is distinct from old.benefit_pay_received_time
    and old.benefit_pay_auto_confirmed_at <= clock_timestamp() - interval '48 hours'
  then
    raise exception 'Benefit Pay receipt time is locked 48 hours after automatic confirmation'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function delivery_customers_private.enforce_auto_confirmed_bp_time_edit_window() from public, anon, authenticated;

create trigger benefit_pay_auto_receipt_time_lock
before update of benefit_pay_received_time on public.delivery_orders
for each row execute function delivery_customers_private.enforce_auto_confirmed_bp_time_edit_window();

create or replace function public.app_delivery_edit_auto_confirmed_bp_time(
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
    and o.benefit_pay_auto_confirmed_at > clock_timestamp() - interval '48 hours'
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
