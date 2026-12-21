/**
 * scene.test.js - Verifies EventSystem, UndoManager, and Animation Timeline interpolation.
 */
import assert from 'node:assert/strict';
import { EventSystem } from '../src/core/EventSystem.js';
import { UndoManager } from '../src/core/UndoManager.js';
import { createAnimationClip, addOrUpdateKeyframe, evaluateTrack } from '../src/animation/Timeline.js';

// EventSystem
const events = new EventSystem();
let seen = 0;
const off = events.on('ping', (v) => { seen += v; });
events.emit('ping', 3);
off();
events.emit('ping', 5);
assert.equal(seen, 3, 'Unsubscribed handler must not fire');

// UndoManager
const undo = new UndoManager(10);
undo.pushState('S0', '{"v":0}');
undo.pushState('S1', '{"v":1}');
undo.pushState('S2', '{"v":2}');
assert.equal(undo.canUndo(), true);
assert.equal(undo.undo().snapshot, '{"v":1}');
assert.equal(undo.undo().snapshot, '{"v":0}');
assert.equal(undo.canUndo(), false);
assert.equal(undo.redo().snapshot, '{"v":1}');

// Timeline interpolation
const clip = createAnimationClip('Move', 2.0, true);
addOrUpdateKeyframe(clip, 'ent_1', 'position', 0.0, [0, 0, 0]);
addOrUpdateKeyframe(clip, 'ent_1', 'position', 2.0, [10, 4, -2]);
const mid = evaluateTrack(clip.tracks[0], 1.0);
assert.deepEqual(mid, [5, 2, -1], 'Linear interpolation at t=1.0 should be midpoint');

console.log('PASS scene.test.js (EventSystem, UndoManager, Timeline keyframes)');
