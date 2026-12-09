create extension if not exists pg_cron;

alter table public.delivery_orders
  add column benefit_pay_auto_confirmed_at timestamptz;

alter table public.benefit_pay_transfers
  alter column transfer_time drop not null,
  add constraint benefit_pay_manual_transfer_time_required
    check (source = 'delivery' or transfer_time is not null);

create or replace function public.benefit_pay_sync_delivery_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_should_sync boolean;
  v_value numeric(10,3);
  v_pharmacist_name text;
begin
  if tg_op = 'DELETE' then
    delete from public.benefit_pay_transfers
    where delivery_order_id = old.id;
    return old;
  end if;

  v_should_sync :=
    coalesce(new.order_kind, 'actual_delivery') = 'actual_delivery'
    and upper(btrim(coalesce(new.payment_type, ''))) = 'BP'
    and (new.benefit_pay_received_time is not null
      or (new.benefit_pay_auto_confirmed_at is not null and new.payment_collection_status = 'paid'))
    and new.deleted_at is null;

  if not v_should_sync then
    delete from public.benefit_pay_transfers
    where delivery_order_id = new.id;
    return new;
  end if;

  v_value := round(greatest(coalesce(new.amount_received_bhd, new.value_bhd, 0), 0)::numeric, 3);
  if v_value <= 0 then
    v_value := round(greatest(coalesce(new.value_bhd, 0), 0)::numeric, 3);
  end if;

  if v_value <= 0 then
    delete from public.benefit_pay_transfers
    where delivery_order_id = new.id;
    return new;
  end if;

  select ph.name
  into v_pharmacist_name
  from public.pharmacists ph
  where ph.id = new.pharmacist_id;

  delete from public.benefit_pay_transfers bpt
  where bpt.delivery_order_id = new.id
    and (
      bpt.branch_id is distinct from new.branch_id
      or bpt.transfer_date is distinct from new.order_date
    );

  insert into public.benefit_pay_transfers (
    branch_id,
    transfer_date,
    pharmacist_id,
    pharmacist_name,
    transfer_type,
    value_bhd,
    transfer_time,
    source,
    delivery_order_id,
    notes,
    created_by,
    updated_by
  )
  values (
    new.branch_id,
    new.order_date,
    new.pharmacist_id,
    coalesce(v_pharmacist_name, new.pharmacist_name),
    'IBAN',
    v_value,
    new.benefit_pay_received_time,
    'delivery',
    new.id,
    concat_ws(
      ' ',
      'Auto from delivery order',
      coalesce(new.order_number, '#' || left(new.id::text, 8)),
      case when new.benefit_pay_received_time is null then '(confirmed automatically at day-end)' else null end,
      case when coalesce(new.delivery_status, 'recorded') = 'cancelled' then '(cancelled delivery)' else null end
    ),
    coalesce(new.created_by, auth.uid()),
    coalesce(new.updated_by, new.created_by, auth.uid())
  )
  on conflict (delivery_order_id)
  do update set
    pharmacist_id = excluded.pharmacist_id,
    pharmacist_name = excluded.pharmacist_name,
    transfer_type = 'IBAN',
    value_bhd = excluded.value_bhd,
    transfer_time = excluded.transfer_time,
    notes = excluded.notes,
    updated_by = excluded.updated_by,
    updated_at = now();

  return new;
end;
$$;

drop trigger benefit_pay_sync_delivery_order_trigger on public.delivery_orders;
create trigger benefit_pay_sync_delivery_order_trigger
after insert or update of branch_id, order_date, order_kind, payment_type,
  benefit_pay_received_time, benefit_pay_auto_confirmed_at, payment_collection_status,
  amount_received_bhd, value_bhd, delivery_status, deleted_at, pharmacist_id, pharmacist_name, order_number
or delete on public.delivery_orders
for each row execute function public.benefit_pay_sync_delivery_order();

create function delivery_customers_private.guard_benefit_pay_auto_confirmation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if ((tg_op = 'INSERT' and new.benefit_pay_auto_confirmed_at is not null)
      or (tg_op = 'UPDATE' and new.benefit_pay_auto_confirmed_at is distinct from old.benefit_pay_auto_confirmed_at))
    and not (
      session_user = 'postgres' and current_setting('role') = 'none'
      and coalesce(current_setting('app.benefit_pay_midnight_job', true), '') = 'true'
    )
  then
    raise exception 'Benefit Pay automatic confirmation is reserved for the scheduled job' using errcode = '42501';
  end if;

  if new.payment_type is distinct from 'BP' or new.payment_collection_status is distinct from 'paid'
    or coalesce(new.order_kind, 'actual_delivery') <> 'actual_delivery'
  then
    new.benefit_pay_auto_confirmed_at := null;
  end if;
  return new;
end;
$$;

revoke all on function delivery_customers_private.guard_benefit_pay_auto_confirmation() from public, anon, authenticated;

create trigger zzzzz_benefit_pay_confirmation_guard
before insert or update on public.delivery_orders
for each row execute function delivery_customers_private.guard_benefit_pay_auto_confirmation();

do $migration$
declare
  definition text := pg_get_functiondef('public.delivery_orders_guard_branch_update()'::regprocedure);
  anchor text := 'if public.current_app_can_manage() then';
begin
  if strpos(definition, anchor) = 0 then
    raise exception 'Delivery branch guard anchor not found';
  end if;
  execute replace(definition, anchor, $guard$
  if session_user = 'postgres' and current_setting('role') = 'none'
    and coalesce(current_setting('app.benefit_pay_midnight_job', true), '') = 'true'
    and old.benefit_pay_auto_confirmed_at is null and new.benefit_pay_auto_confirmed_at is not null
  then
    return new;
  end if;

  if public.current_app_can_manage() then$guard$);
end;
$migration$;

create function delivery_customers_private.confirm_overdue_benefit_pay()
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  confirmed_count bigint;
  local_today date := (statement_timestamp() at time zone 'Asia/Bahrain')::date;
begin
  perform set_config('app.benefit_pay_midnight_job', 'true', true);
  update public.delivery_orders o
  set payment_collection_status = 'paid',
      amount_received_bhd = o.value_bhd,
      cash_handed_to_driver_bhd = 0,
      benefit_pay_auto_confirmed_at = statement_timestamp(),
      updated_at = statement_timestamp(),
      updated_by = null
  where o.payment_type = 'BP'
    and o.order_date < local_today
    and o.payment_collection_status in ('collect_on_delivery', 'partial')
    and o.benefit_pay_received_time is null
    and o.benefit_pay_auto_confirmed_at is null
    and coalesce(o.order_kind, 'actual_delivery') = 'actual_delivery'
    and o.delivery_status in ('recorded', 'assigned', 'picked_up', 'delivered')
    and o.deleted_at is null
    and o.value_bhd > 0
    and not exists (select 1 from public.delivery_recording_voids v where v.order_id = o.id);
  get diagnostics confirmed_count = row_count;
  perform set_config('app.benefit_pay_midnight_job', '', true);
  return confirmed_count;
end;
$$;

revoke all on function delivery_customers_private.confirm_overdue_benefit_pay() from public, anon, authenticated, service_role;

-- pg_cron runs in GMT. 21:00 GMT is 00:00 in Bahrain.
select cron.schedule(
  'benefit-pay-midnight-confirmation',
  '0 21 * * *',
  'select delivery_customers_private.confirm_overdue_benefit_pay()'
);
