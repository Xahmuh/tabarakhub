import assert from 'node:assert/strict';
import test from 'node:test';
import { MODULE_DISPLAY_LABELS, normalizeModuleDisplaySettings } from '../moduleDisplay';

test('places the HR letter generator after the Workforce directory in a default launcher', () => {
  const { items } = normalizeModuleDisplaySettings(null);
  const directoryIndex = items.findIndex(item => item.key === 'hr-directory');

  assert.equal(items[directoryIndex + 1].key, 'hr-letter');
  assert.equal(items[directoryIndex + 2].key, 'letter-head');
  assert.equal(items[directoryIndex + 3].key, 'lmra-squeeze');
  assert.equal(MODULE_DISPLAY_LABELS['hr-letter'], 'Official HR Letter Generator');
  assert.equal(MODULE_DISPLAY_LABELS['letter-head'], 'Letter Head Generation');
  assert.equal(MODULE_DISPLAY_LABELS['lmra-squeeze'], 'SQUEEZE LMRA FILES');
});

test('adds the HR letter generator beside the directory in an existing launcher layout', () => {
  const { items: defaults } = normalizeModuleDisplaySettings(null);
  const restored = ['hr-letter', 'letter-head', 'lmra-squeeze'];
  const savedItems = defaults.filter(item => !restored.includes(item.key));
  const directory = savedItems.find(item => item.key === 'hr-directory')!;
  directory.order = 1000;

  const { items } = normalizeModuleDisplaySettings({ gridColumns: 3, items: savedItems });
  assert.deepEqual(items.slice(-4).map(item => item.key), ['hr-directory', ...restored]);
  assert.deepEqual(
    items.filter(item => !restored.includes(item.key)).map(item => item.key),
    [...savedItems].sort((a, b) => a.order - b.order).map(item => item.key),
  );
});

test('places the new generator after a customized HR letter position', () => {
  const { items: defaults } = normalizeModuleDisplaySettings(null);
  const savedItems = defaults.filter(item => item.key !== 'letter-head' && item.key !== 'lmra-squeeze');
  const letter = savedItems.find(item => item.key === 'hr-letter')!;
  letter.order = 1;

  const { items } = normalizeModuleDisplaySettings({ gridColumns: 4, items: savedItems });
  assert.deepEqual(items.slice(0, 3).map(item => item.key), ['hr-letter', 'letter-head', 'lmra-squeeze']);
});

test('carries a saved launcher position forward when restoring the original letter tool', () => {
  const { items: defaults } = normalizeModuleDisplaySettings(null);
  const savedItems = defaults.map(item => item.key === 'letter-head'
    ? { ...item, key: 'letterhead-footer', order: 1, badge: 'Document tools' }
    : item);

  const { items } = normalizeModuleDisplaySettings({ gridColumns: 4, items: savedItems });
  assert.equal(items[0].key, 'letter-head');
  assert.equal(items[0].badge, 'Document tools');
  assert.equal(items.some(item => item.key === 'letterhead-footer'), false);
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
