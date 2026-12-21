import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { RuntimeBatcher } from '../src/rendering/RuntimeBatcher.js';
import { FrameProfiler } from '../src/rendering/FrameProfiler.js';
import { EventSystem } from '../src/core/EventSystem.js';

const scene = new THREE.Scene();
const parent = new THREE.Group();
scene.add(parent);
parent.position.x = 3;
const geometry = new THREE.BoxGeometry();
const material = new THREE.MeshStandardMaterial({ color: '#aabbcc' });
const objects = new Map(), entities = new Map();
for (let i = 0; i < 6; i++) {
    const id = 'e' + i;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.z = i;
    parent.add(mesh);
    objects.set(id, mesh);
    entities.set(id, { id, type: 'cube', material: { color: '#aabbcc' } });
}
for (const [id, metadata] of [
    ['scripted', { scripts: ['script-id'] }],
    ['physical', { physics: { enabled: true } }],
    ['parented', { parentId: 'some-group' }]
]) {
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    objects.set(id, mesh);
    entities.set(id, { id, type: 'cube', material: { color: '#aabbcc' }, ...metadata });
}
const events = new EventSystem();
const manager = { entities, getObject3D: id => objects.get(id) };
const batcher = new RuntimeBatcher(scene, manager, events, { clips: [{ tracks: [{ entityId: 'animated' }] }] });
const animated = new THREE.Mesh(geometry, material);
parent.add(animated);
objects.set('animated', animated);
entities.set('animated', { id: 'animated', type: 'cube', material: { color: '#aabbcc' } });
batcher.update(0, 'playing');
assert.deepEqual(batcher.getStats(), { batches: 1, instances: 6 });
const matrix = new THREE.Matrix4();
batcher.batches[0].mesh.getMatrixAt(2, matrix);
assert.equal(matrix.elements[12], 3);
assert.equal(matrix.elements[14], 2);
assert.equal(objects.get('e0').layers.mask, 0);
parent.visible = false;
batcher.update(16, 'playing');
assert.equal(batcher.batches[0].mesh.count, 0);
parent.visible = true;
objects.get('e2').position.x = 4;
batcher.update(32, 'playing');
batcher.batches[0].mesh.getMatrixAt(2, matrix);
assert.equal(matrix.elements[12], 7);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
camera.position.set(3, 0, 4);
camera.lookAt(3, 0, 10);
batcher.update(48, 'playing', camera);
assert.ok(batcher.batches[0].mesh.count > 0 && batcher.batches[0].mesh.count < 6);
for (const object of objects.values()) object.castShadow = true;
batcher.clear();
batcher.update(64, 'playing', camera);
assert.equal(batcher.batches[0].mesh.count, 6);
batcher.setEnabled(false);
assert.equal(objects.get('e0').layers.mask, 1);
assert.equal(batcher.getStats().instances, 0);
batcher.setEnabled(true);
batcher.update(400, 'playing');
events.emit('runtime:state', 'stopped');
assert.equal(objects.get('e2').layers.mask, 1);

const profiler = new FrameProfiler(3);
for (const ms of [10, 20, 30, 40]) profiler.record(ms, 2, 3);
assert.equal(profiler.snapshot().frameMs, 30);
assert.equal(profiler.snapshot().p95, 40);
console.log('PASS runtime-batcher.test.js');

