import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchWorkforceRoute, workforceDirectoryPath, workforceProfilePath } from '../workforceRoute';

test('the directory and a single encoded employee ID match the Workforce route', () => {
  assert.ok(matchWorkforceRoute(workforceDirectoryPath));
  assert.equal(matchWorkforceRoute(workforceDirectoryPath)?.[1], undefined);
  const id = 'phm-fixture/employee';
  assert.equal(matchWorkforceRoute(workforceProfilePath(id))?.[1], encodeURIComponent(id));
  assert.equal(matchWorkforceRoute('/hr/workforce/employee/extra'), null);
  assert.equal(matchWorkforceRoute('/hr/workforce-other'), null);
});
