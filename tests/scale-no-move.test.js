import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { SceneManager } from '../src/core/SceneManager.js';

const parent = new THREE.Group();
parent.position.set(-2, 1, 4);
parent.rotation.set(0.2, -0.3, 0.1);
const object = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshBasicMaterial());
object.position.set(2, 3, 4);
parent.add(object);
const entity = { id: 'box', position: [2, 3, 4], rotation: [0, 0, 0], scale: [1, 1, 1] };
const manager = Object.create(SceneManager.prototype);
manager.entities = new Map([[entity.id, entity]]);
manager.objects = new Map([[entity.id, object]]);
manager.helpers = new Map();
manager.events = { emit() {} };
manager.debugColliders = { visible: false };

const originalPosition = object.position.clone();
for (const [index, axis] of ['x', 'y', 'z'].entries()) {
    const scale = [...entity.scale];
    scale[index] = 1.75;
    manager.updateEntity(entity.id, { scale });
    assert.ok(object.position.distanceTo(originalPosition) < 1e-12,
        `changing ${axis.toUpperCase()} scale leaves the object's local position unchanged`);
    assert.equal(object.scale[axis], 1.75, `${axis.toUpperCase()} scale is applied`);
}

manager.updateEntity(entity.id, { scale: [-2, 1.75, 1.75] });
assert.ok(object.scale.x > 0, 'negative input is clamped to a positive, non-mirrored scale');
assert.ok(object.position.distanceTo(originalPosition) < 1e-12, 'clamping scale does not move the object');
assert.deepEqual(entity.position, [2, 3, 4], 'the entity position remains unchanged after scaling');

console.log('PASS scale-no-move.test.js');
