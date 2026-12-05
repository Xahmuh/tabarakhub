create function public.enforce_benefit_pay_edit_window()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Cover direct authenticated writes and the security-definer delete RPC.
  -- Audited admin corrections use a separate security-definer update path.
  if old.source = 'manual'
    and (current_user = 'authenticated' or (tg_op = 'DELETE' and auth.uid() is not null))
    and (date_trunc('minute', old.transfer_date + old.transfer_time) at time zone 'Asia/Bahrain')
      <= clock_timestamp() - interval '48 hours'
  then
    raise exception 'This Benefit Pay transfer is locked 48 hours after the transfer time'
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_benefit_pay_edit_window() from public, anon, authenticated;

create trigger benefit_pay_lock_expired_manual_transfer
before update or delete on public.benefit_pay_transfers
for each row execute function public.enforce_benefit_pay_edit_window();
