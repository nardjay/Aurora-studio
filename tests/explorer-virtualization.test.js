import assert from 'node:assert/strict';
import { getInsertMenuItems, getVirtualRowRange } from '../src/editor/Hierarchy.js';

const insertItems = getInsertMenuItems();
assert.ok(insertItems.length >= 50, 'Explorer + menu exposes at least 50 insert choices');
assert.ok(insertItems.some(([type, label, , options]) => type === 'ui' && label === 'HUD Panel' && options.uiType === 'Frame'));
assert.ok(insertItems.some(([type, label, , options]) => type === 'script' && label === 'Timer Loop' && options.template === 'timer'));
assert.ok(insertItems.some(([type, label, , options]) => type === 'box' && label === 'Physics Crate' && options.physics.enabled));
const childInsertItems = getInsertMenuItems(true);
assert.equal(childInsertItems.length, insertItems.length);
assert.ok(insertItems.some(([type, label]) => type === 'directionalLight' && label === 'Directional Light'));
assert.equal(insertItems.find(([type]) => type === 'script')[3].storage, true);
assert.equal(childInsertItems.find(([type]) => type === 'script')[3].storage, false);

const rowCount = 5000;
const rowHeight = 32;
const viewportHeight = 640;
const offset = 40;
const initial = getVirtualRowRange(rowCount, 0, viewportHeight, offset, rowHeight);
assert.deepEqual(initial, { start: 0, end: 36 });
const scrolled = getVirtualRowRange(rowCount, offset + 2500 * rowHeight, viewportHeight, offset, rowHeight);
assert.equal(scrolled.start, 2492);
assert.equal(scrolled.end, 2536);
assert.ok(scrolled.end - scrolled.start < 50, 'only viewport rows plus overscan are mounted for a 5,000-row tree');
const end = getVirtualRowRange(rowCount, rowCount * rowHeight, viewportHeight, offset, rowHeight);
assert.equal(end.end, rowCount);
assert.ok(end.start < end.end);
console.log('PASS explorer-virtualization.test.js');
