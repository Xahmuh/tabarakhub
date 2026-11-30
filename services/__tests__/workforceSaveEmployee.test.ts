import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { test, type TestContext } from 'node:test';
import { supabaseClient } from '../../lib/supabaseClient';
import { buildEmployeeMatrixPatch, employeeMatrixInput } from '../../app/hr/workforce-directory/employeeMatrixPatch';
import { workforceService, type EmployeeSalaryMatrix } from '../workforceService';
import { importWorkforceFromExcel } from '../../app/hr/workforce-directory/workforceExcelUtils';

const employeeId = '00000000-0000-4000-8000-000000000001';
const pharmacistId = '00000000-0000-4000-8000-000000000002';
const pharmacist = {
  id: employeeId, code: 'TEST-PHARMACIST', full_name: 'Test Pharmacist',
  category: 'Pharmacist' as const, status: 'Active' as const, pharmacist_id: pharmacistId,
};
const synthetic = { ...pharmacist, id: `phm-${pharmacistId}` };

type Row = Record<string, unknown>;
type Call = {
  table: string;
  operation: 'read' | 'upsert' | 'update' | 'insert';
  filter?: [string, string];
  matrixFilter?: ['eq', string] | ['is', null];
  payload?: Row;
};

function mockClient(t: TestContext, rows: Row[], writeResult?: { data: null; error: unknown },
  syncError?: Error
) {
  const calls: Call[] = [];
  t.mock.method(supabaseClient, 'from', (table: string) => {
    const call: Call = { table, operation: 'read' };
    const query = {
      select() { return this; },
      eq(column: string, value: string) {
        if (column === 'salary_matrix') call.matrixFilter = ['eq', value];
        else call.filter = [column, value];
        return this;
      },
      is(column: string, value: null) {
        assert.equal(column, 'salary_matrix');
        assert.equal(value, null);
        call.matrixFilter = ['is', value];
        return this;
      },
      upsert(payload: Row) { call.operation = 'upsert'; call.payload = payload; return this; },
      update(payload: Row) { call.operation = 'update'; call.payload = payload; return this; },
      insert(payload: Row) { call.operation = 'insert'; call.payload = payload; return this; },
      async maybeSingle() {
        calls.push(call);
        if ((table === 'pharmacists' || table === 'delivery_drivers') && call.operation === 'upsert') {
          return syncError ? { data: null, error: syncError } : { data: { id: pharmacistId }, error: null };
        }
        assert.equal(table, 'employees');
        const filter = call.filter;
        const row = filter && rows.find(item => item[filter[0]] === filter[1]);
        if (call.operation === 'read') return { data: row ?? null, error: null };
        return writeResult ?? { data: { ...row, ...call.payload, id: row?.id ?? employeeId }, error: null };
      }
    };
    return query;
  });

  const storage = new Map<string, string>();
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    }
  });
  t.after(() => {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  return {
    calls,
    storage,
    writes: () => calls.filter(call => call.table === 'employees' && call.operation !== 'read')
  };
}

test('UUID pharmacist updates by UUID with live columns and JSON-only extras', async t => {
  const db = mockClient(t, [pharmacist]);
  const saved = await workforceService.saveEmployee({
    ...pharmacist, passport_number: 'TEST-PP', passport_expiry_date: '2030-01-01',
    wp_expiry_date: '2030-02-01', gender: 'Female', visa_type: 'Flexi',
    assigned_vehicles: ['TEST-BIKE'], hire_date: '2020-01-01',
    salary_matrix: { nhraLicenseNo: 'TEST-NHRA', nhraExpiryDate: '2030-03-01' }
  });
  const [write] = db.writes();
  assert.equal(db.writes().length, 1);
  assert.equal(write.operation, 'update');
  assert.deepEqual(write.filter, ['id', employeeId]);
  assert.deepEqual(write.matrixFilter, ['is', null]);
  assert.deepEqual(Object.keys(write.payload!).sort(), [
    'code', 'full_name', 'category', 'status', 'cpr_number', 'phone',
    'email', 'notes', 'driver_id', 'pharmacist_id', 'salary_matrix', 'hire_date'
  ].sort());
  assert.deepEqual(saved.salary_matrix, {
    nhraLicenseNo: 'TEST-NHRA', nhraExpiryDate: '2030-03-01', expatPp: 'TEST-PP',
    expatPpExpiryDate: '2030-01-01', ppExpiryDate: '2030-01-01',
    wpExpiryDate: '2030-02-01', visaExpiryDate: '2030-02-01',
    gender: 'Female', visaType: 'Flexi', assigned_vehicles: ['TEST-BIKE']
  });
});

test('phm- with a linked employee updates that UUID', async t => {
  const db = mockClient(t, [pharmacist]);
  assert.equal((await workforceService.saveEmployee(synthetic)).id, employeeId);
  assert.deepEqual(db.calls[0].filter, ['pharmacist_id', pharmacistId]);
  assert.deepEqual(db.writes().map(w => [w.operation, w.filter]), [['update', ['id', employeeId]]]);
});

test('phm- with no link resolves an employee by code', async t => {
  const db = mockClient(t, [{ ...pharmacist, pharmacist_id: null }]);
  await workforceService.saveEmployee(synthetic);
  assert.deepEqual(db.calls.slice(0, 2).map(call => call.filter), [
    ['pharmacist_id', pharmacistId], ['code', pharmacist.code]
  ]);
  assert.equal(db.writes()[0].operation, 'update');
});

test('phm- with no matching employee performs one linked insert', async t => {
  const db = mockClient(t, []);
  const saved = await workforceService.saveEmployee(synthetic);
  assert.equal(saved.id, employeeId);
  assert.equal(db.writes().length, 1);
  const [write] = db.writes();
  assert.equal(write.operation, 'insert');
  assert.equal(Array.isArray(write.payload), false);
  assert.equal(write.payload?.pharmacist_id, pharmacistId);
  assert.equal('id' in write.payload!, false);
});

for (const [name, error, message] of [
  ['RLS rejection', { code: '42501', message: 'violates row-level security policy' }, /row-level security/],
  ['zero-row result', null, /save returned no record/],
  ['duplicate code', { code: '23505', message: 'duplicate key violates employees_code_key' }, /employees_code_key/]
] as const) {
  test(`${name} is surfaced and leaves the cache alone`, async t => {
    const db = mockClient(t, [pharmacist], { data: null, error });
    await assert.rejects(workforceService.saveEmployee(pharmacist), { message });
    assert.equal(db.writes().length, 1);
    assert.equal(db.storage.size, 0);
  });
}

test('clearing NHRA fields preserves unrelated JSON, including unknown keys', async t => {
  const db = mockClient(t, [{
    ...pharmacist,
    salary_matrix: {
      nhraLicenseNo: 'OLD', nhraExpiryDate: '2030-03-01', housing: 75,
      customField: { enabled: true }
    }
  }]);
  const saved = await workforceService.saveEmployee({
    ...pharmacist, salary_matrix: { nhraLicenseNo: '', nhraExpiryDate: '' }
  });
  assert.deepEqual(db.writes()[0].payload?.salary_matrix, {
    nhraLicenseNo: '', nhraExpiryDate: '', housing: 75,
    customField: { enabled: true }
  });
  assert.equal(saved.salary_matrix?.nhraLicenseNo, '');
  assert.equal(saved.salary_matrix?.nhraExpiryDate, '');
});

for (const [category, table] of [
  ['Pharmacist', 'pharmacists'],
  ['Driver', 'delivery_drivers']
] as const) {
  test(`${category} sync rejection prevents employee writes and preserves the cache`, async t => {
    const error = new Error(`${table} sync rejected`);
    const employee = { ...pharmacist, category };
    const db = mockClient(t, [employee], undefined, error);
    db.storage.set('tabarak_hr_workforce_directory_v1', '[]');
    const before = new Map(db.storage);

    await assert.rejects(workforceService.saveEmployee(employee), error);
    assert.deepEqual(db.calls.map(call => [call.table, call.operation]), [
      ['employees', 'read'], [table, 'upsert']
    ]);
    assert.equal(db.writes().length, 0);
    assert.deepEqual(db.storage, before);
  });
}

test('code linked to a different pharmacist prevents writes and preserves the cache', async t => {
  const db = mockClient(t, [{ ...pharmacist, pharmacist_id: employeeId }]);
  db.storage.set('tabarak_hr_workforce_directory_v1', '[]');
  const before = new Map(db.storage);

  await assert.rejects(workforceService.saveEmployee(synthetic), /Employee code is already in use/);
  assert.deepEqual(db.calls.map(call => [call.operation, call.filter]), [
    ['read', ['pharmacist_id', pharmacistId]], ['read', ['code', pharmacist.code]]
  ]);
  assert.equal(db.writes().length, 0);
  assert.deepEqual(db.storage, before);
});

test('WorkforceDirectory quick edit leaves employee state alone after a rejected save', async t => {
  const source = readFileSync(new URL('../../app/hr/WorkforceDirectory.tsx', import.meta.url), 'utf8');
  const file = ts.createSourceFile('WorkforceDirectory.tsx', source, ts.ScriptTarget.Latest, true);
  function findHandler(node: ts.Node): ts.ArrowFunction | undefined {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === 'handleSaveQuickCompliance' &&
        node.initializer && ts.isArrowFunction(node.initializer)) {
      return node.initializer;
    }
    return node.forEachChild(findHandler);
  }

  const handler = findHandler(file);
  assert.ok(handler);
  // Execute the real callback with mocked closure values, without rendering React.
  const { outputText } = ts.transpileModule(`const handler = ${handler.getText(file)};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  });
  const setEmployees = t.mock.fn();
  const setQuickComplianceEmp = t.mock.fn();
  const setQuickComplianceLoading = t.mock.fn();
  const showToast = t.mock.fn();
  const db = mockClient(t, [pharmacist], {
    data: null, error: { message: 'violates row-level security policy' }
  });
  const globals = {
    workforceService, buildEmployeeMatrixPatch, employeeMatrixInput, setEmployees, setQuickComplianceEmp, setQuickComplianceLoading, showToast,
    quickComplianceEmp: pharmacist, isRtl: false,
    quickPassport: '', quickPpExpiry: '', quickWpExpiry: '', quickNhraLicense: 'TEST-NHRA', quickNhraExpiry: ''
  };
  const run = new Function(...Object.keys(globals), `${outputText}
return handler;`)(...Object.values(globals));
  await run();

  assert.equal(db.writes().length, 1);
  assert.equal(setEmployees.mock.callCount(), 0);
  assert.equal(setQuickComplianceEmp.mock.callCount(), 0);
  assert.deepEqual(setQuickComplianceLoading.mock.calls.map(call => call.arguments), [[true], [false]]);
  assert.deepEqual(showToast.mock.calls.map(call => call.arguments), [['violates row-level security policy', 'error']]);
});

const protectedFields = [
  'iban', 'totalSalary', 'basicSalary', 'housing', 'transportation',
  'totalFixed', 'jobResponsibilityBonus', 'longShiftIncentive', 'totalVariable',
  'gosi1Pct', 'ewaFees', 'othersDeduction', 'payrollDedLoan', 'totalDeductions', 'netSalary'
];

test('NHRA-only edits preserve null, empty and partial stored matrices under the current trigger comparison', async t => {
  const partial = { basicSalary: 0, housing: 0, legacy: { nested: true }, ppExpiryDate: null };
  for (const [label, matrix] of [['null', null], ['empty', {}], ['partial', partial]] as const) {
    await t.test(label, async fixture => {
    const row = { ...pharmacist, salary_matrix: matrix };
    const input = employeeMatrixInput({ ...pharmacist, salary_matrix: (matrix ?? undefined) as EmployeeSalaryMatrix | undefined });
    const patch = buildEmployeeMatrixPatch(input, { ...input, nhraLicenseNo: 'TEST-NHRA' });
    assert.deepEqual(patch, { nhraLicenseNo: 'TEST-NHRA' });
    // Return the selected fixture on the read while retaining the write recorder.
    const nested = mockClient(fixture, [row]);
    await workforceService.saveEmployee({ ...pharmacist, salary_matrix: patch });
    const saved = JSON.parse(JSON.stringify(nested.writes()[0].payload?.salary_matrix));
    for (const key of protectedFields) {
      assert.deepEqual(saved[key], (matrix as Record<string, unknown> | null)?.[key], key);
    }
    delete saved.nhraLicenseNo;
    assert.equal(JSON.stringify(saved), JSON.stringify(matrix ?? {}));
    });
  }
});

test('explicit salary edits recalculate affected totals and explicit clears remove their key', async t => {
  const matrix = { housing: 0, nhraLicenseNo: 'TEST-NHRA', totalVariable: 0 };
  const row = { ...pharmacist, salary_matrix: matrix };
  const before = employeeMatrixInput(row);
  const edit = buildEmployeeMatrixPatch(before, { ...before, housing: '1' });
  assert.deepEqual(edit, { housing: 1, totalFixed: 1, totalSalary: 1, netSalary: 1 });
  const db = mockClient(t, [row]);
  const clear = buildEmployeeMatrixPatch(before, { ...before, housing: '', nhraLicenseNo: '' });
  await workforceService.saveEmployee({ ...pharmacist, salary_matrix: clear });
  const payload = JSON.parse(JSON.stringify(db.writes()[0].payload?.salary_matrix));
  assert.equal(Object.hasOwn(payload, 'housing'), false);
  assert.equal(payload.nhraLicenseNo, '');
  assert.equal(payload.totalVariable, 0);
});

test('the Workforce profile never substitutes a generated NHRA number or expiry for missing data', () => {
  const directory = readFileSync(new URL('../../app/hr/WorkforceDirectory.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(directory, /NHRA-PH-\$\{emp\.code\}|nhraExpiryDate\s*\|\|\s*['"]2026-12-31/);
});

test('switching profiles gives the edit form a new identity and saves against the new baseline', async t => {
  // Evaluate the real inline JSX key against consecutive route selections.
  const directory = ts.createSourceFile('WorkforceDirectory.tsx',
    readFileSync(new URL('../../app/hr/WorkforceDirectory.tsx', import.meta.url), 'utf8'),
    ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let keyExpression: ts.Expression | undefined;
  function visit(node: ts.Node) {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(directory) === 'EmployeeEditForm') {
      const key = node.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.getText(directory) === 'key');
      if (key && ts.isJsxAttribute(key) && key.initializer && ts.isJsxExpression(key.initializer)) {
        keyExpression = key.initializer.expression;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(directory);
  assert.ok(keyExpression, 'the inline form must be keyed to the routed employee');
  const keyFor = new Function('profileEmployee', `return (${keyExpression.getText(directory)});`);
  const first = { ...pharmacist, salary_matrix: { nhraLicenseNo: 'FIXTURE-A' } };
  const second = {
    ...pharmacist, id: '00000000-0000-4000-8000-000000000003', code: 'TEST-SECOND',
    full_name: 'Second fixture', phone: '00000000', salary_matrix: { nhraLicenseNo: 'FIXTURE-B' },
  };
  assert.equal(keyFor(first), first.id);
  assert.equal(keyFor(second), second.id);
  assert.notEqual(keyFor(first), keyFor(second), 'a new key forces React to discard the previous editor');

  const oldDraft = { ...employeeMatrixInput(first), nhraLicenseNo: 'UNSAVED-FIXTURE' };
  const newBaseline = employeeMatrixInput(second);
  assert.notEqual(oldDraft.nhraLicenseNo, newBaseline.nhraLicenseNo);
  const patch = buildEmployeeMatrixPatch(newBaseline, newBaseline);
  assert.deepEqual(patch, {});

  const db = mockClient(t, [first, second]);
  await workforceService.saveEmployee({ ...second, phone: '11111111', salary_matrix: patch });
  assert.equal(db.writes().length, 1);
  assert.deepEqual(db.writes()[0].filter, ['id', second.id]);
  assert.equal(db.writes()[0].payload?.full_name, second.full_name);
  assert.deepEqual(db.writes()[0].payload?.salary_matrix, second.salary_matrix);
});


test('existing salary writes compare the full row snapshot and recompute from the newest components', async t => {
  const salaryMatrix = { basicSalary: 4, housing: 2, retentionBonus: 1.125, bonus: 2.25, unknown: { enabled: true } };
  const db = mockClient(t, [{ ...pharmacist, salary_matrix: salaryMatrix }]);
  const result = await workforceService.saveEmployee({
    ...pharmacist,
    salary_matrix: { housing: 3, totalSalary: 7, netSalary: 7 },
  });
  assert.deepEqual(db.writes()[0].matrixFilter, ['eq', JSON.stringify(salaryMatrix)]);
  assert.equal(result.salary_matrix?.totalSalary, 10.375);
  assert.equal(result.salary_matrix?.netSalary, 10.375);
  assert.deepEqual(result.salary_matrix?.['unknown'], { enabled: true });
});

test('a concurrent matrix change leaves the cache untouched and asks the caller to reload', async t => {
  const before = { basicSalary: 4, bonus: 1 };
  const db = mockClient(t, [{ ...pharmacist, salary_matrix: before }], { data: null, error: null });
  await assert.rejects(workforceService.saveEmployee({
    ...pharmacist, salary_matrix: { nhraLicenseNo: 'FIXTURE' },
  }), /may have changed.*Reload/);
  assert.deepEqual(db.writes()[0].matrixFilter, ['eq', JSON.stringify(before)]);
  assert.equal(db.storage.size, 0);
});

test('spreadsheet import uses only supplied salary fields and preserves amounts changed since its list read', async t => {
  const current = { basicSalary: 42, housing: 4, retentionBonus: 2, bonus: 1.125, unknown: true };
  const db = mockClient(t, [{ ...pharmacist, salary_matrix: current }]);
  t.mock.method(workforceService, 'getAllEmployees', async () => [{
    ...pharmacist,
    salary_matrix: { basicSalary: 14, housing: 2, retentionBonus: 0, bonus: 0 },
  }]);
  const file = new File([
    `Code,Full Name,Category,Housing,Contract Bonus\n${pharmacist.code},Test Pharmacist,Pharmacist,5,8.125\n`,
  ], 'fixture.csv');
  const notices: string[] = [];
  await importWorkforceFromExcel(file, false, [], [], (message: string) => notices.push(message),
    async () => {}, false);
  assert.match(notices[0], /Import completed: 1 updated/);
  const [write] = db.writes();
  assert.deepEqual(write.matrixFilter, ['eq', JSON.stringify(current)]);
  assert.deepEqual(write.payload?.salary_matrix, { ...current, housing: 5,
    totalFixed: 47, totalSalary: 50.125, netSalary: 50.125 });
});
