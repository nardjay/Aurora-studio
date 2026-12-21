/**
 * scene.test.js - Verifies EventSystem, UndoManager, and Animation Timeline interpolation.
 */
import assert from 'node:assert/strict';
import { EventSystem } from '../src/core/EventSystem.js';
import { UndoManager } from '../src/core/UndoManager.js';
import { createAnimationClip, addOrUpdateKeyframe, evaluateTrack } from '../src/animation/Timeline.js';
import { SceneManager } from '../src/core/SceneManager.js';
import { ResourceManager } from '../src/core/ResourceManager.js';
import * as THREE from '../vendor/three/three.module.min.js';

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

// Scene entities reject broken IDs, parents, and transforms before corrupting the Three.js graph.
const scene = new THREE.Scene();
const sceneManager = new SceneManager(scene, new ResourceManager(), events, null);
const parent = sceneManager.createEntity('group', { id: 'test-parent' });
const child = sceneManager.createEntity('sphere', { id: 'test-child', parentId: parent.id, position: [1, 2, 3] });
assert.equal(sceneManager.getObject3D(child.id).parent, sceneManager.getObject3D(parent.id));
assert.throws(() => sceneManager.createEntity('cube', { id: 'test-child' }), /already exists/);
assert.throws(() => sceneManager.createEntity('cube', { parentId: 'missing-parent' }), /Parent entity does not exist/);
assert.throws(() => sceneManager.createEntity('cube', { position: [0, Number.NaN, 0] }), /finite numbers/);
assert.throws(() => sceneManager.createEntity('cube', { scale: [1, 2] }), /3-number array/);
assert.deepEqual(sceneManager.createEntity('cube', { scale: [0, -2, 3] }).scale, [0.001, 2, 3]);

console.log('PASS scene.test.js (EventSystem, UndoManager, Timeline, SceneManager validation)');
