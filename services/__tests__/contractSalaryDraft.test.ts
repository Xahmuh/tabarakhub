import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deductionForBasicEdit, fillEditableDraft, makeContractSalaryArgs, salaryChangeRequest,
  salaryDraftFromMatrix, salaryDraftTotals, saveContractSalary, toFils, type Template } from '../../app/hr/workforce-directory/contractSalaryDraft';

const template: Template = {
  id: 'fixture-template', category: 'Pharmacist', contract_title: 'Fixture contract', shift_hours: 10,
  default_basic_bhd: 123.4, housing_bhd: 20, transportation_bhd: 11, responsibility_bonus_bhd: 0,
  long_shift_incentive_bhd: 70.125, retention_bonus_bhd: 31.125, bonus_bhd: 42.01,
  basic_deduction_percent: 1, basic_deduction_bhd: 1.234,
};

test('selection fills only the distinct contract fields into the editable draft', () => {
  const before = salaryDraftFromMatrix({ ewaFees: 3.5, payrollDedLoan: 7, othersDeduction: 2 });
  const next = fillEditableDraft(before, 'Pharmacist', template);
  assert.deepEqual(next, { basicSalary: '123.400', housing: '20.000', transportation: '11.000',
    jobResponsibilityBonus: '0.000', longShiftIncentive: '70.125', retentionBonus: '31.125',
    bonus: '42.010', gosi1Pct: '1.234', ewaFees: '3.5', payrollDedLoan: '7', othersDeduction: '2' });
  assert.deepEqual(salaryDraftTotals(next), {
    fixed: 154400, variable: 143260, deductions: 13734, gross: 297660, net: 283926,
  });
  assert.equal(before.basicSalary, '');
  assert.throws(() => fillEditableDraft(before, 'Worker', template));
});

test('builder snapshots exact changed originals and keeps absent, zero and clear distinct', () => {
  const before = { basicSalary: '123.400', bonus: null, ewaFees: 0, retentionBonus: 7 };
  const draft = { ...salaryDraftFromMatrix(before), basicSalary: '123.4', bonus: '0',
    retentionBonus: '', longShiftIncentive: '1.125', ewaFees: '0.000' };
  assert.deepEqual(salaryChangeRequest(before, draft), {
    changes: { bonus: 0, retentionBonus: null, longShiftIncentive: 1.125 },
    expected: { bonus: null, retentionBonus: 7 },
  });
  assert.deepEqual(salaryChangeRequest(null, salaryDraftFromMatrix(null)), { changes: {}, expected: {} });
  assert.throws(() => toFils('1.0001'));
  assert.equal(toFils('123.014'), 123014);
  assert.equal(deductionForBasicEdit('123.400', template), '1.234');
  assert.equal(deductionForBasicEdit('12.350', template), '0.124');
});

test('explicit Save makes exactly one call, keeps agreed hours separate and returns errors', async () => {
  const record = { employeeId: '00000000-0000-4000-8000-000000000001', employeeCategory: 'Pharmacist',
    template, assignment: { contract_template_id: null, shift_hours: 8.25 }, desiredShiftHours: 8.25,
    baseline: null, draft: { ...salaryDraftFromMatrix(null), retentionBonus: '1.010' } };
  const args = makeContractSalaryArgs(record);
  assert.deepEqual(args.p_expected_assignment, record.assignment);
  assert.equal(args.p_shift_hours, 8.25);
  assert.deepEqual(args.p_changes, { retentionBonus: 1.01 });
  let calls = 0;
  const refusal = { code: '40001' };
  await assert.rejects(saveContractSalary(async value => {
    calls++;
    assert.deepEqual(value, args);
    return { data: null, error: refusal };
  }, record), value => value === refusal);
  assert.equal(calls, 1);
  await assert.rejects(saveContractSalary(async () => ({ data: null, error: null }), record), /no matching/);
});
