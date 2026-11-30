import assert from 'node:assert/strict';
import { test } from 'node:test';
import { supabaseClient } from '../../../lib/supabaseClient';
import { listSharedContractTemplates, normalizeAssignment } from '../sharedContractTemplates';
import { readProfileContractAssignment } from '../../hr/workforce-directory/employeeContractAssignment';

test('template selection leaves shift hours unset unless entered explicitly', () => {
  assert.deepEqual(normalizeAssignment('fixture-template', ''), {
    contract_template_id: 'fixture-template', shift_hours: null,
  });
  assert.deepEqual(normalizeAssignment('', '8.25'), { contract_template_id: null, shift_hours: 8.25 });
  assert.deepEqual(normalizeAssignment('', ''), { contract_template_id: null, shift_hours: null });
});

test('invalid assignment hours are rejected before persistence', () => {
  for (const input of ['0', '-1', 'Infinity', '8.125', '1000']) {
    assert.throws(() => normalizeAssignment('fixture-template', input), /positive shift length/);
  }
});

test('the catalog falls back only when its table is missing', async t => {
  let reply: { data: unknown; error: { code: string } | null } = { data: null, error: { code: 'PGRST205' } };
  t.mock.method(supabaseClient, 'from', (table: string) => {
    assert.equal(table, 'hr_contract_templates');
    return {
      select() { return this; },
      order() { return this; },
      then(resolve: (value: typeof reply) => void) { resolve(reply); },
    };
  });

  assert.equal(await listSharedContractTemplates(), null);
  reply = { data: [], error: null };
  assert.deepEqual(await listSharedContractTemplates(), []);
  reply = { data: null, error: { code: '42501' } };
  await assert.rejects(listSharedContractTemplates(), { code: '42501' });
});

test('profile reads contract title and hours by employee ID, without requesting amounts', async t => {
  const id = '00000000-0000-4000-8000-000000000003';
  const assignment = {
    contract_template_id: 'fixture-template', shift_hours: 8,
    hr_contract_templates: { contract_title: 'Fixture contract' },
  };
  let reply: { data: typeof assignment | null; error: { code: string } | null } = { data: assignment, error: null };
  const from = t.mock.method(supabaseClient, 'from', (table: string) => {
    assert.equal(table, 'hr_employee_contract_assignments');
    return {
      select(columns: string) {
        assert.equal(columns, 'contract_template_id,shift_hours,hr_contract_templates(contract_title)');
        return this;
      },
      eq(column: string, value: string) {
        assert.equal(column, 'employee_id');
        assert.equal(value, id);
        return this;
      },
      async maybeSingle() { return reply; },
    };
  });

  assert.equal(await readProfileContractAssignment('phm-fixture'), null);
  assert.equal(from.mock.callCount(), 0);
  assert.deepEqual(await readProfileContractAssignment(id), assignment);
  reply = { data: null, error: null };
  assert.equal(await readProfileContractAssignment(id), null);
  reply = { data: null, error: { code: '42P01' } };
  assert.equal(await readProfileContractAssignment(id), undefined);
  reply = { data: null, error: { code: '42501' } };
  await assert.rejects(readProfileContractAssignment(id), { code: '42501' });
});
