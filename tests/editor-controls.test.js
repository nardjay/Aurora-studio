import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { EditorCamera } from '../src/rendering/Camera.js';
import { toolboxCatalog } from '../src/editor/Toolbox.js';
import { getInsertMenuItems } from '../src/editor/Hierarchy.js';
import { TransformGizmo, keepAxisScaleHandlesOnly, safeScaleFromDrag } from '../src/editor/TransformGizmo.js';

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
const childInsertTypes = getInsertMenuItems(true).map(([type]) => type);
for (const type of ['empty', 'group', 'directionalLight', 'pointLight', 'spotLight', 'camera', 'script']) {
    assert.ok(childInsertTypes.includes(type), `object child insert menu includes ${type}`);
}
assert.ok(!getInsertMenuItems(false).some(([type]) => ['directionalLight', 'pointLight', 'spotLight'].includes(type)),
    'the root insert menu keeps lights in their contextual child menu');

assert.deepEqual(safeScaleFromDrag({ x: 2, y: 3, z: 4 }, { x: 4, y: 3, z: 4 }),
    { x: 4, y: 3, z: 4 }, 'scaling one axis leaves the other axes unchanged');
assert.deepEqual(safeScaleFromDrag({ x: 2, y: 3, z: 4 }, { x: 4, y: 1.5, z: 8 }),
    { x: 4, y: 1.5, z: 8 }, 'each scale axis can change independently');
assert.deepEqual(safeScaleFromDrag({ x: 2, y: 3, z: 4 }, { x: -2, y: 3, z: 4 }),
    { x: 0.002, y: 3, z: 4 }, 'dragging through zero clamps to a tiny positive scale instead of mirroring');
assert.deepEqual(safeScaleFromDrag({ x: 0.0005, y: 0.0005, z: 0.0005 }, { x: 0.0005, y: 0.0005, z: 0.0005 }),
    { x: 0.001, y: 0.001, z: 0.001 }, 'scale has a consistent minimum of 0.001 on every axis');
const scaleGizmo = new THREE.Group();
const scalePicker = new THREE.Group();
for (const group of [scaleGizmo, scalePicker]) {
    for (const name of ['X', 'Y', 'Z', 'XY', 'YZ', 'XZ', 'XYZ']) {
        const handle = new THREE.Group();
        handle.name = name;
        group.add(handle);
    }
}
keepAxisScaleHandlesOnly({ _gizmo: { gizmo: { scale: scaleGizmo }, picker: { scale: scalePicker } } });
assert.deepEqual(scaleGizmo.children.map(handle => handle.name), ['X', 'Y', 'Z'],
    'visible scale gizmo only keeps single-axis handles');
assert.deepEqual(scalePicker.children.map(handle => handle.name), ['X', 'Y', 'Z'],
    'uniform and plane scale pickers are disabled too');

const scaleMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshBasicMaterial());
scaleMesh.position.set(3, 4, 5);
const noMoveGizmo = Object.create(TransformGizmo.prototype);
noMoveGizmo.controls = { mode: 'scale', axis: 'Y', object: scaleMesh };
noMoveGizmo.multiSelection = false;
noMoveGizmo.targets = [{ id: 'scale', object: scaleMesh }];
noMoveGizmo._scaleStart = scaleMesh.scale.clone();
noMoveGizmo._scaleAxis = 'Y';
noMoveGizmo.engine = { sceneManager: { syncEntityFromObject3D() {} }, events: { emit() {} } };
scaleMesh.scale.y = 2; // Proposed TransformControls scale before its objectChange callback.
noMoveGizmo._onObjectChange();
assert.deepEqual(scaleMesh.position.toArray(), [3, 4, 5], 'single-axis scaling changes size without moving the object');
assert.deepEqual(scaleMesh.scale.toArray(), [1, 2, 1], 'only the selected scale axis changes');

const multiGizmo = Object.create(TransformGizmo.prototype);
const multiPivot = new THREE.Group();
multiPivot.scale.set(2, 2, 2);
multiPivot.updateMatrixWorld(true);
const multiObjects = [-1, 1].map(x => {
    const object = new THREE.Group();
    object.position.x = x;
    object.scale.setScalar(0.5);
    object.updateMatrixWorld(true);
    return object;
});
multiGizmo.controls = { object: multiPivot, mode: 'scale' };
multiGizmo.pivot = multiPivot;
multiGizmo.selectedId = 'second';
multiGizmo._dragStart = {
    pivotWorldInverse: new THREE.Matrix4(),
    pivotScale: new THREE.Vector3(1, 1, 1),
    objects: multiObjects.map((object, index) => ({
        id: `object-${index}`,
        object,
        position: object.position.clone(),
        quaternion: object.quaternion.clone(),
        scale: object.scale.clone(),
        world: object.matrixWorld.clone(),
        parentWorldInverse: new THREE.Matrix4()
    }))
};
multiGizmo._scaleAxis = 'X';
multiGizmo.engine = {
    sceneManager: { syncEntityFromObject3D() {} },
    events: { emit() {} }
};
multiGizmo._applyMultiDelta();
assert.deepEqual(multiObjects.map(object => object.position.x), [-1, 1],
    'multi-selection scaling changes object sizes without moving their origins');
assert.ok(multiObjects.every(object => object.scale.x === 1 && object.scale.y === 0.5 && object.scale.z === 0.5),
    'multi-selection changes only the selected scale axis and never mirrors');
console.log('PASS editor-controls.test.js');
