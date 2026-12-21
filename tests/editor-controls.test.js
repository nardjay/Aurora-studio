import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { EditorCamera } from '../src/rendering/Camera.js';
import { toolboxCatalog } from '../src/editor/Toolbox.js';
import { closestLocalAxisForWorldAxis, TransformGizmo, bottomAnchoredPosition, getObjectLocalBounds, getObjectWorldBounds, keepAxisScaleHandlesOnly, safeScaleFromDrag } from '../src/editor/TransformGizmo.js';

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

assert.deepEqual(safeScaleFromDrag({ x: 2, y: 3, z: 4 }, { x: 4, y: 3, z: 4 }),
    { x: 4, y: 3, z: 4 }, 'scaling one axis leaves the other axes unchanged');
assert.deepEqual(safeScaleFromDrag({ x: 2, y: 3, z: 4 }, { x: 4, y: 1.5, z: 8 }),
    { x: 4, y: 1.5, z: 8 }, 'each scale axis can change independently');
assert.deepEqual(safeScaleFromDrag({ x: 2, y: 3, z: 4 }, { x: -2, y: 3, z: 4 }),
    { x: 0.002, y: 3, z: 4 }, 'dragging through zero clamps to a tiny positive scale instead of mirroring');
assert.deepEqual(safeScaleFromDrag({ x: 0.0005, y: 0.0005, z: 0.0005 }, { x: 0.0005, y: 0.0005, z: 0.0005 }),
    { x: 0.001, y: 0.001, z: 0.001 }, 'scale has a consistent minimum of 0.001 on every axis');
const spaceGizmo = Object.create(TransformGizmo.prototype);
let assignedSpace = null;
spaceGizmo.controls = { setSpace(value) { assignedSpace = value; } };
spaceGizmo.multiSelection = false;
spaceGizmo.setSpace('local');
assert.equal(assignedSpace, 'local', 'Local orientation is applied to TransformControls');
assert.equal(spaceGizmo.space, 'local', 'Local orientation is stored for scale anchoring');
spaceGizmo.setSpace('world');
assert.equal(assignedSpace, 'world', 'Global orientation is applied to TransformControls');
const quarterTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
assert.equal(closestLocalAxisForWorldAxis('X', quarterTurn), 'y',
    'global X scaling maps onto local Y when an object is rotated 90 degrees');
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

const anchorMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshBasicMaterial());
const localBounds = getObjectLocalBounds(anchorMesh);
assert.equal(localBounds.min.y, -1, 'the geometry local bottom is measured before scaling');
const anchored = bottomAnchoredPosition(new THREE.Vector3(), new THREE.Quaternion(), localBounds.min.y, 1, 3);
assert.equal(anchored.y + localBounds.min.y * 3, -1,
    'growing the Y scale moves the origin so the bottom face stays fixed');
const anchoredGizmo = Object.create(TransformGizmo.prototype);
anchorMesh.scale.set(1, 1, 1);
anchorMesh.updateMatrixWorld(true);
const startAnchorBounds = getObjectWorldBounds(anchorMesh);
anchorMesh.scale.set(1, 2, 1); // Proposed TransformControls scale before its objectChange callback.
anchoredGizmo.controls = { mode: 'scale', axis: 'Y', object: anchorMesh };
anchoredGizmo.multiSelection = false;
anchoredGizmo.targets = [{ id: 'anchor', object: anchorMesh }];
anchoredGizmo._scaleStart = new THREE.Vector3(1, 1, 1);
anchoredGizmo._scaleStartBounds = startAnchorBounds;
anchoredGizmo._scaleAxis = 'Y';
anchoredGizmo._scaleAnchorDirection = new THREE.Vector3(0, 1, 0);
anchoredGizmo._scaleSide = 1;
anchoredGizmo.engine = { sceneManager: { syncEntityFromObject3D() {} }, events: { emit() {} } };
anchoredGizmo._onObjectChange();
assert.equal(anchorMesh.position.y, 1, 'Y-axis TransformControls scaling offsets the mesh upward by half its height delta');

const planeGizmo = Object.create(TransformGizmo.prototype);
const planeObject = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
planeObject.position.set(3, 4, 5);
const originalPlanePosition = new THREE.Vector3(8, 9, 10);
planeGizmo.controls = {
    mode: 'scale', axis: 'Y', object: planeObject,
    pointStart: new THREE.Vector3(0, 2, 0),
    _worldQuaternionInv: new THREE.Quaternion(),
    worldPositionStart: planeObject.position.clone(),
    _plane: { worldPosition: originalPlanePosition }
};
planeGizmo.multiSelection = false;
planeGizmo.targets = [{ id: 'plane-test', object: planeObject }];
planeGizmo.engine = { editorCamera: { controls: { enabled: true } } };
planeGizmo._beginDrag();
assert.deepEqual(planeGizmo.controls._plane.worldPosition.toArray(), [3, 4, 5],
    'scale drag plane is frozen at pointer-down position to prevent anchor feedback');
planeObject.position.y += 1;
assert.deepEqual(planeGizmo.controls._plane.worldPosition.toArray(), [3, 4, 5],
    'the drag plane stays fixed while the anchored scale correction adjusts object position');
planeGizmo._clearScaleAnchor();
assert.equal(planeGizmo.controls._plane.worldPosition, originalPlanePosition,
    'the original TransformControls plane reference is restored at drag end');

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
    objects: multiObjects.map((object, index) => ({
        id: `object-${index}`,
        object,
        world: object.matrixWorld.clone(),
        parentWorldInverse: new THREE.Matrix4()
    }))
};
multiGizmo.engine = {
    sceneManager: { syncEntityFromObject3D() {} },
    events: { emit() {} }
};
multiGizmo._applyMultiDelta();
assert.ok(Math.abs(multiObjects[0].position.x + 2) < 1e-8 && Math.abs(multiObjects[1].position.x - 2) < 1e-8,
    'scaling a multi-selection scales each object around the shared pivot');
assert.ok(multiObjects.every(object => object.scale.x > 0 && object.scale.y > 0 && object.scale.z > 0),
    'multi-selection scaling never assigns mirrored, negative scales');
console.log('PASS editor-controls.test.js');
