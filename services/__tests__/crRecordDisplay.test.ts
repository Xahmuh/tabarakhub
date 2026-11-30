import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INITIAL_21_CRS, parseRowToCr } from '../crService';

test('letterhead data uses stored fields without seed company details', () => {
  const { id, cr_number } = INITIAL_21_CRS[0];
  const stored = parseRowToCr({
    id, cr_number, cr_name: JSON.stringify({ en: 'Sample company', address_ar: 'المنامة' }),
  }, false);

  assert.equal(stored.cr_name, 'Sample company');
  assert.equal(stored.address_ar, 'المنامة');
  assert.equal(stored.address_en, '');
  assert.equal(stored.cr_name_ar, '');
  assert.equal(stored.logo_url, undefined);
});

test('a matched CR row does not inherit seed VAT, phone or email', () => {
  const { id, cr_number } = INITIAL_21_CRS[0];
  const record = parseRowToCr({ id, cr_number, tax_number: null, phone: null, email: null });
  assert.equal(record.tax_number, undefined);
  assert.equal(record.phone, '');
  assert.equal(record.email, '');
});

test('CR parsing preserves stored direct and legacy packed contact fields', () => {
  const record = parseRowToCr({
    id: 'fixture-cr', cr_number: 'FIXTURE', tax_number: 'FIXTURE-TAX',
    phone: '00000000', cr_name: JSON.stringify({ phone: '11111111', email: 'fixture@example.invalid' }),
  });
  assert.equal(record.tax_number, 'FIXTURE-TAX');
  assert.equal(record.phone, '00000000');
  assert.equal(record.email, 'fixture@example.invalid');
});
