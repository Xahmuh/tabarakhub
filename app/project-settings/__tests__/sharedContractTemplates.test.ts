import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeAssignment } from '../sharedContractTemplates';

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
