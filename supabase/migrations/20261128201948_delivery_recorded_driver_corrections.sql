create or replace function public.delivery_recording_guard() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if tg_op='UPDATE' then
    if new.dispatch_mode is distinct from old.dispatch_mode
      or new.external_source is distinct from old.external_source then
      raise exception 'Recording source and dispatch mode are immutable; create a reviewed correction instead' using errcode='42501';
    end if;
    if new.recorded_driver_id is distinct from old.recorded_driver_id then
      if auth.uid() is null or not coalesce((
        public.current_app_can_manage()
        or (
          public.current_app_role() = 'branch'
          and old.branch_id = public.current_app_branch_id()
          and delivery_customers_private.branch_feature('delivery') = 'edit'
          and old.order_date between (now() at time zone 'Asia/Bahrain')::date - 1
                                 and (now() at time zone 'Asia/Bahrain')::date
        )
      ), false) then
        raise exception 'Delivery edit permission is required' using errcode='42501';
      end if;
      if old.dispatch_mode <> 'log_only'
        or coalesce(old.order_kind, 'actual_delivery') <> 'actual_delivery'
        or coalesce(old.external_source, '') in ('talabat', 'woocommerce')
        or upper(coalesce(old.payment_type, '')) = 'TALABAT'
        or upper(coalesce(new.payment_type, '')) = 'TALABAT'
        or old.delivery_status not in ('recorded', 'delivered')
        or new.delivery_status is distinct from old.delivery_status
        or new.branch_id is distinct from old.branch_id
        or old.deleted_at is not null or new.deleted_at is not null
        or exists (select 1 from public.delivery_recording_voids v where v.order_id = old.id) then
        raise exception 'Only active manual Log Only orders can change the recorded driver' using errcode='42501';
      end if;
      if new.recorded_driver_id is null or not exists (
        select 1 from public.delivery_drivers d where d.id = new.recorded_driver_id and d.is_active
      ) then
        raise exception 'Choose an active recorded driver' using errcode='22023';
      end if;
    end if;
    new.dispatch_revision := old.dispatch_revision;
  else
    new.dispatch_revision := 0;
    if new.dispatch_mode='log_only' and not public.app_delivery_recording_enabled() then
      raise exception 'Manual recording is not enabled' using errcode='42501';
    end if;
    if new.external_source='woocommerce' and public.app_delivery_recording_enabled()
      and (coalesce(auth.role(),'')<>'service_role' or new.external_order_id is null) then
      raise exception 'WooCommerce source requires the trusted commerce bridge' using errcode='42501';
    end if;
    if public.app_delivery_recording_enabled() and coalesce(new.order_kind,'actual_delivery')='actual_delivery'
      and coalesce(new.external_source,'') <> 'woocommerce'
      and coalesce(current_setting('app.recording_command',true),'') <> 'v1' then
      raise exception 'Update the recording client: use the idempotent recording command' using errcode='42501';
    end if;
  end if;
  if new.dispatch_mode='log_only' then
    if new.driver_id is not null or new.delivery_status in ('assigned','picked_up')
      or new.pickup_batch_id is not null or new.assigned_at is not null or new.picked_up_at is not null then
      raise exception 'Log Only records cannot enter dispatch or driver pickup' using errcode='42501';
    end if;
  end if;
  if new.recorded_driver_id is not null and new.external_source='talabat' then
    raise exception 'Talabat cannot record an external driver' using errcode='22023';
  end if;
  if tg_op='INSERT' and new.external_source='talabat' then
    if upper(new.payment_type)<>'TALABAT' or new.dispatch_mode<>'log_only' then
      raise exception 'Talabat recording requires paid, delivered Log Only' using errcode='22023';
    end if;
    new.delivery_status:='delivered'; new.delivered_at:=now();
  end if;
  if tg_op='INSERT' or new.delivery_status is distinct from old.delivery_status or new.driver_id is distinct from old.driver_id then
    new.dispatch_revision := new.dispatch_revision + 1;
  end if;
  return new;
end $$;

create function public.audit_delivery_recorded_driver_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.admin_record_corrections
    (actor_id, action, target_id, reason, before_row, after_row)
  values (
    auth.uid(), 'delivery_recorded_driver_change', new.id, 'Recorded driver changed from delivery history',
    jsonb_build_object('order_number', old.order_number, 'recorded_driver_id', old.recorded_driver_id),
    jsonb_build_object('order_number', new.order_number, 'recorded_driver_id', new.recorded_driver_id)
  );
  return null;
end;
$$;

revoke all on function public.audit_delivery_recorded_driver_change() from public, anon, authenticated;

create trigger audit_delivery_recorded_driver_change
after update of recorded_driver_id on public.delivery_orders
for each row
when (old.recorded_driver_id is distinct from new.recorded_driver_id)
execute function public.audit_delivery_recorded_driver_change();
