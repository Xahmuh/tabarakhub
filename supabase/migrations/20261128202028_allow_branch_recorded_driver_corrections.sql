do $migration$
declare
  definition text := pg_get_functiondef('public.delivery_orders_guard_branch_update()'::regprocedure);
  allowed_check text := 'if (to_jsonb(new) - v_allowed_branch_update_keys) <> (to_jsonb(old) - v_allowed_branch_update_keys) then';
begin
  if position(allowed_check in definition) = 0 then
    raise exception 'Branch delivery edit guard did not contain the expected allowlist check';
  end if;
  definition := replace(definition, allowed_check,
    'if old.dispatch_mode = ''log_only'' and new.dispatch_mode = ''log_only'' then' || chr(10) ||
    '    v_allowed_branch_update_keys := v_allowed_branch_update_keys || array[''recorded_driver_id''];' || chr(10) ||
    '  end if;' || chr(10) || chr(10) || '  ' || allowed_check);
  execute definition;
end
$migration$;
