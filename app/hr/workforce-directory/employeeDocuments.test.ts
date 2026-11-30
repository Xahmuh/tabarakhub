import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Employee } from '../../../services/workforceService';
import { employeeDocumentValues } from './employeeDocuments';
import { employeeMatrixInput, buildEmployeeMatrixPatch } from './employeeMatrixPatch';

const employee: Employee = { id: 'employee-fixture', code: 'TEST', full_name: 'Fixture', category: 'Pharmacist', status: 'Active', pharmacist_id: 'linked-fixture' };
const pharmacist = { id: 'linked-fixture', passport_number: 'PHARM-PASS', pp_expiry_date: '2030-01-10', wp_expiry_date: '2030-03-10' };

test('linked pharmacist supplies display values without populating the employee edit form', () => {
  const values = employeeDocumentValues(employee, pharmacist);
  assert.deepEqual(Object.values(values).map(value => value.external), ['PHARM-PASS', '2030-01-10', '2030-03-10']);
  const input = employeeMatrixInput(employee);
  assert.equal(input.expatPp, '');
  assert.equal(input.expatPpExpiryDate, '');
  assert.equal(input.wpExpiryDate, '');
  assert.deepEqual(buildEmployeeMatrixPatch(input, input), {});
});

test('conflicting employee and pharmacist values are both retained', () => {
  const values = employeeDocumentValues({ ...employee, passport_number: 'OWN-PASS' }, pharmacist);
  assert.deepEqual(values.passport, { own: 'OWN-PASS', external: 'PHARM-PASS' });
});

test('an incorrect or missing link never supplies a display fallback', () => {
  assert.equal(employeeDocumentValues({ ...employee, pharmacist_id: undefined }, pharmacist).passport.external, undefined);
  assert.equal(employeeDocumentValues(employee, { ...pharmacist, id: 'different' }).passport.external, undefined);
});
