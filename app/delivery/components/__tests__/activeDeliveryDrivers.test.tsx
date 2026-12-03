import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { activeDeliveryDrivers } from '../../../../lib/activeDeliveryDrivers';
import { SearchableSelect } from '../SearchableSelect';

const fleet = [
  { value: 'driver-1', label: 'D001 - Active test driver', isActive: true },
  { value: 'driver-85', label: 'D085 - SHARIF MOLLIK', isActive: false }
];
const [active, inactive] = fleet;
const options = activeDeliveryDrivers(fleet);

assert.deepEqual(options, [active]);
assert.equal(fleet.find(driver => driver.value === inactive.value)?.label, inactive.label);

const renderPicker = (value: string | null, currentOption?: typeof inactive) => renderToStaticMarkup(
  <SearchableSelect options={options} value={value} currentOption={currentOption}
    onChange={() => {}} placeholder="Select driver" />
);

assert.doesNotMatch(renderPicker(null), /D085/);
assert.match(renderPicker(inactive.value, inactive), /D085 - SHARIF MOLLIK/);
assert.doesNotMatch(renderPicker(active.value, inactive), /D085/);
console.log('Active driver picker tests passed');
