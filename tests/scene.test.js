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
const dirtyEntity = sceneManager.createEntity('cube', { id: 'dirty-sync' });
const dirtyObject = sceneManager.getObject3D(dirtyEntity.id);
assert.deepEqual(sceneManager.syncEntityFromObject3D(dirtyEntity.id), [], 'unchanged transforms do not mark properties dirty');
dirtyObject.position.x += 0.123;
assert.deepEqual(sceneManager.syncEntityFromObject3D(dirtyEntity.id), ['position']);
assert.deepEqual(sceneManager.syncEntityFromObject3D(dirtyEntity.id), [], 'repeated syncs remain clean');
const sharedA = sceneManager.createEntity('cube', { id: 'shared-a', material: { color: '#224466', roughness: 0.4 } });
const sharedB = sceneManager.createEntity('cube', { id: 'shared-b', material: { color: '#224466', roughness: 0.4 } });
const sharedMaterialA = sceneManager.getObject3D(sharedA.id).material;
assert.equal(sharedMaterialA, sceneManager.getObject3D(sharedB.id).material, 'matching material data reuses one Three.js material');
sceneManager.updateEntity(sharedA.id, { material: { color: '#ff0000' } });
assert.notEqual(sceneManager.getObject3D(sharedA.id).material, sceneManager.getObject3D(sharedB.id).material, 'editing one entity does not mutate other users of a shared material');
assert.equal(sceneManager.getObject3D(sharedB.id).material.color.getHexString(), '224466');
assert.ok(sceneManager.resources.getStats().cachedMaterials >= 2);
const water = sceneManager.createEntity('water', { id: 'test-water', water: { color: '#00aaff', waveSpeed: 0 } });
const waterMesh = sceneManager.getObject3D(water.id);
assert.equal(waterMesh.isMesh, true);
assert.equal(waterMesh.material.userData.isAuroraWater, true);
assert.equal(water.rotation[0], -90, 'water defaults to a horizontal surface');
assert.equal(sceneManager.settings.graphicsQuality, 'high', 'new scenes default to high graphics quality');
sceneManager.updateWater(0.25);
assert.equal(waterMesh.material.uniforms.uTime.value, 0.25);
sceneManager.updateEntity(water.id, { water: { color: '#006688' } });
assert.equal(waterMesh.material.uniforms.uColor.value.getHexString(), '006688');
assert.equal(sceneManager.serialize().entities.find(entity => entity.id === water.id).water.color, '#006688');

console.log('PASS scene.test.js (scene validation, water entities, and lifecycle systems)');
