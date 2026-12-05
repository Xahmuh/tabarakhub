import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildPermissionChecker, canUseDocumentTools, resolveAccessLevel } from '../access';

test('restored document tools preserve the original Admin and Owner gate', () => {
  for (const role of ['admin', 'owner']) assert.equal(canUseDocumentTools(role), true);
  for (const role of ['manager', 'supervisor', 'branch', 'employee', undefined]) {
    assert.equal(canUseDocumentTools(role), false);
  }
});
import type { FeaturePermission, RolePermission } from '../../types';

const branchOverrides: FeaturePermission[] = [
  { id: '1', branchId: 'branch-1', featureName: 'payroll', accessLevel: 'edit' },
  { id: '2', branchId: 'branch-1', featureName: 'tqph', accessLevel: 'edit' }
];
const roleDefaults: RolePermission[] = [
  { role: 'branch', featureName: 'payroll', accessLevel: 'edit' },
  { role: 'branch', featureName: 'tqph', accessLevel: 'edit' }
];

assert.equal(resolveAccessLevel('payroll', 'branch', branchOverrides, roleDefaults), 'none');
assert.equal(resolveAccessLevel('payroll:export', 'branch', branchOverrides, roleDefaults), 'none');
assert.equal(resolveAccessLevel('tqph', 'branch', branchOverrides, roleDefaults), 'none');
assert.equal(resolveAccessLevel('tqph:appraisals', 'branch', branchOverrides, roleDefaults), 'none');
assert.equal(resolveAccessLevel('hr_requests', 'employee', [], []), 'none');
assert.equal(resolveAccessLevel('payroll', 'admin', [], []), 'none');
assert.equal(resolveAccessLevel('payroll', 'supervisor', [], []), 'none');
assert.equal(resolveAccessLevel('payroll', 'owner', [], []), 'edit');
assert.equal(resolveAccessLevel('payroll', 'accounts', [], []), 'edit');
assert.equal(resolveAccessLevel('payroll:salary_edit', 'accounts', [], []), 'none');
assert.equal(resolveAccessLevel('payroll:salary_edit', 'owner', [], []), 'edit');
assert.equal(resolveAccessLevel('driver_payroll', 'driver', [], []), 'read');

console.log('Access boundary tests passed.');

assert.equal(resolveAccessLevel('payroll:salary', 'admin', [], []), 'read');
assert.equal(resolveAccessLevel('payroll:salary', 'owner', [], []), 'edit');
assert.equal(resolveAccessLevel('payroll:salary_edit', 'admin', [], []), 'edit');
for (const role of ['manager', 'accounts', 'supervisor', 'branch', 'warehouse', 'driver', 'worker', 'employee'] as const) {
  assert.equal(resolveAccessLevel('payroll:salary', role, [], []), 'none');
}

test('Workforce salary edit uses the Admin and Owner permissions without a rollout flag', () => {
  const directory = readFileSync(new URL('../../app/hr/WorkforceDirectory.tsx', import.meta.url), 'utf8');
  assert.match(directory, /setCanEditSalary\(can\('payroll:salary_edit', 'edit'\)\);/);
  assert.doesNotMatch(directory, /VITE_WORKFORCE_ADMIN_SALARY_PARITY/);
  for (const role of ['admin', 'owner'] as const) {
    assert.equal(buildPermissionChecker(role, [], [])('payroll:salary_edit', 'edit'), true, role);
  }
});

test('roles outside Admin and Owner cannot edit salary through overrides', () => {
  const override: FeaturePermission = {
    id: 'salary-override', branchId: 'branch-1', featureName: 'payroll:salary_edit', accessLevel: 'edit',
  };
  for (const role of ['manager', 'accounts', 'supervisor', 'branch', 'warehouse', 'driver', 'worker', 'employee', undefined] as const) {
    assert.equal(buildPermissionChecker(role, [override], [])('payroll:salary_edit', 'edit'), false, role);
  }
});
