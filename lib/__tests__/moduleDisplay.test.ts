import assert from 'node:assert/strict';
import test from 'node:test';
import { MODULE_DISPLAY_LABELS, normalizeModuleDisplaySettings } from '../moduleDisplay';

test('places the HR letter generator after the Workforce directory in a default launcher', () => {
  const { items } = normalizeModuleDisplaySettings(null);
  const directoryIndex = items.findIndex(item => item.key === 'hr-directory');

  assert.equal(items[directoryIndex + 1].key, 'hr-letter');
  assert.equal(items[directoryIndex + 2].key, 'letterhead-footer');
  assert.equal(MODULE_DISPLAY_LABELS['hr-letter'], 'Official HR Letter Generator');
  assert.equal(MODULE_DISPLAY_LABELS['letterhead-footer'], 'Letterhead & Footer Generator');
});

test('adds the HR letter generator beside the directory in an existing launcher layout', () => {
  const { items: defaults } = normalizeModuleDisplaySettings(null);
  const savedItems = defaults.filter(item => item.key !== 'hr-letter' && item.key !== 'letterhead-footer');
  const directory = savedItems.find(item => item.key === 'hr-directory')!;
  directory.order = 1000;

  const { items } = normalizeModuleDisplaySettings({ gridColumns: 3, items: savedItems });
  assert.deepEqual(items.slice(-3).map(item => item.key), ['hr-directory', 'hr-letter', 'letterhead-footer']);
  assert.deepEqual(
    items.filter(item => item.key !== 'hr-letter' && item.key !== 'letterhead-footer').map(item => item.key),
    [...savedItems].sort((a, b) => a.order - b.order).map(item => item.key),
  );
});

test('places the new generator after a customized HR letter position', () => {
  const { items: defaults } = normalizeModuleDisplaySettings(null);
  const savedItems = defaults.filter(item => item.key !== 'letterhead-footer');
  const letter = savedItems.find(item => item.key === 'hr-letter')!;
  letter.order = 1;

  const { items } = normalizeModuleDisplaySettings({ gridColumns: 4, items: savedItems });
  assert.deepEqual(items.slice(0, 2).map(item => item.key), ['hr-letter', 'letterhead-footer']);
});

test('preserves the saved position and badge of the HR letter generator', () => {
  const { items: defaults } = normalizeModuleDisplaySettings(null);
  const letter = defaults.find(item => item.key === 'hr-letter')!;
  letter.order = 1;
  letter.badge = 'Official letters';
  letter.badgeStyle = 'hidden';

  const { items } = normalizeModuleDisplaySettings({ gridColumns: 4, items: defaults });
  assert.deepEqual(items[0], { ...letter, order: 10 });
});
