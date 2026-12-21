import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { EditorCamera } from '../src/rendering/Camera.js';
import { toolboxCatalog } from '../src/editor/Toolbox.js';

function cameraHarness(camera) {
    const instance = Object.create(EditorCamera.prototype);
    instance.active = camera;
    instance.frustumSize = 14;
    instance.controls = {
        target: new THREE.Vector3(0, 0, 0),
        update() { instance.active.lookAt(this.target); }
    };
    return instance;
}

const perspective = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 2000);
perspective.position.set(8, 6, 10);
const editorCamera = cameraHarness(perspective);
editorCamera.setViewPreset('top');
const topDirection = perspective.getWorldDirection(new THREE.Vector3());
assert.ok(topDirection.y < -0.99, 'Top view points down the world Y axis');
assert.ok(Number.isFinite(perspective.quaternion.w), 'Top view avoids a camera-up singularity');
editorCamera.setViewPreset('front');
assert.ok(perspective.getWorldDirection(new THREE.Vector3()).z < -0.99, 'Front view faces the scene');
editorCamera.setViewPreset('right');
assert.ok(perspective.getWorldDirection(new THREE.Vector3()).x < -0.99, 'Right view faces toward negative X');
const switchedPerspective = new THREE.PerspectiveCamera(55, 1, 0.05, 2000);
switchedPerspective.position.set(0, 8, 0);
const switchedOrtho = new THREE.OrthographicCamera(-7, 7, 7, -7, 0.05, 2000);
const switchCamera = cameraHarness(switchedPerspective);
switchCamera.perspective = switchedPerspective;
switchCamera.orthographic = switchedOrtho;
switchCamera.mode = 'perspective';
switchCamera.setViewPreset('top');
switchCamera.setMode('orthographic');
assert.ok(switchCamera.active.getWorldDirection(new THREE.Vector3()).y < -0.99, 'Top orientation survives projection mode changes');

const subject = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
subject.scale.set(12, 2, 2);
subject.position.set(4, 2, -3);
subject.updateMatrixWorld(true);
editorCamera.focusOnObject(subject);
assert.ok(editorCamera.controls.target.distanceTo(new THREE.Vector3(4, 2, -3)) < 0.01);
assert.ok(perspective.position.distanceTo(editorCamera.controls.target) > 10, 'Focus frames large objects from a fitted distance');

const ortho = new THREE.OrthographicCamera(-7, 7, 7, -7, 0.05, 2000);
ortho.position.set(8, 6, 10);
const orthoCamera = cameraHarness(ortho);
orthoCamera.focusOnObject(subject);
assert.ok(ortho.zoom > 0 && ortho.zoom <= 20, 'Orthographic focus adjusts zoom into a useful range');

assert.ok(toolboxCatalog.length >= 15, 'Toolbox has a useful set of built-in prefabs');
for (const prefab of toolboxCatalog) {
    assert.ok(prefab.name && prefab.parts.length > 0, `${prefab.id} has a name and parts`);
    for (const part of prefab.parts) {
        assert.ok(['cube', 'sphere', 'cylinder', 'plane', 'cone', 'torus', 'capsule'].includes(part.type), `${prefab.id} part type is supported`);
        assert.equal(part.position.length, 3);
        assert.equal(part.scale.length, 3);
        assert.ok([...part.position, ...part.scale].every(Number.isFinite), `${prefab.id} transforms are finite`);
    }
}
assert.ok(toolboxCatalog.some(prefab => prefab.id === 'robot'));
assert.ok(toolboxCatalog.some(prefab => prefab.id === 'portal'));
assert.ok(toolboxCatalog.some(prefab => prefab.id === 'hover-car'));
console.log('PASS editor-controls.test.js');
