import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { SceneManager } from '../src/core/SceneManager.js';
import { anchorObjectBounds, boundsAnchorDelta, getObjectWorldBounds } from '../src/core/TransformMath.js';

const object = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshBasicMaterial());
const entity = { id: 'box', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
const manager = Object.create(SceneManager.prototype);
manager.entities = new Map([[entity.id, entity]]);
manager.objects = new Map([[entity.id, object]]);
manager.helpers = new Map();
manager.events = { emit() {} };
manager.debugColliders = { visible: false };

manager.updateEntity(entity.id, { scale: [1, 3, 1] });
assert.equal(object.position.y, 2, 'increasing Y scale raises the object origin to pin its bottom face');
assert.equal(object.position.y + object.scale.y * -1, -1, 'the bottom remains at its original position after scaling up');
assert.deepEqual(entity.position, [0, 2, 0], 'the anchored position is persisted to the entity');

manager.updateEntity(entity.id, { scale: [1, 1, 1] });
assert.equal(object.position.y, 0, 'reducing Y scale returns the origin while keeping the bottom in place');
assert.equal(object.position.y + object.scale.y * -1, -1, 'the bottom remains fixed after scaling down');

manager.updateEntity(entity.id, { scale: [2, 1, 1] });
assert.equal(object.position.y, 0, 'changing X scale does not move the anchored bottom');
entity.physics = { enabled: false, collider: { shape: 'box', size: [1, 1, 1] } };
entity.audio = { enabled: false, assetId: null };
manager.updateEntity(entity.id, { physics: null, audio: null });
assert.equal(entity.physics, null, 'Inspector can remove the optional Physics component');
assert.equal(entity.audio, null, 'Inspector can remove the optional Audio component');
manager.updateEntity(entity.id, { physics: { enabled: true, collider: { shape: 'sphere', size: [1, 1, 1] } } });
assert.deepEqual(entity.physics.collider, { shape: 'sphere', size: [1, 1, 1] }, 'adding Physics merges defaults and preserves collider values');

for (const axis of ['x', 'y', 'z']) {
    for (const side of [1, -1]) {
        const parent = new THREE.Group();
        parent.position.set(2, -1, 3);
        parent.rotation.set(0.25, -0.4, 0.15);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), new THREE.MeshBasicMaterial());
        mesh.position.set(0.3, 0.5, -0.2);
        mesh.rotation.set(-0.2, 0.35, 0.1);
        parent.add(mesh);
        const oldBounds = getObjectWorldBounds(mesh);
        mesh.scale[axis] *= 1.8;
        mesh.updateMatrix();
        mesh.updateMatrixWorld(true);
        const unanchoredBounds = getObjectWorldBounds(mesh);
        const expectedDelta = boundsAnchorDelta(oldBounds, unanchoredBounds, axis, side);
        const edge = side > 0 ? 'min' : 'max';
        assert.notEqual(expectedDelta, 0, `the ${side > 0 ? '+' : '-'}${axis.toUpperCase()} scale changes its AABB face`);
        anchorObjectBounds(mesh, oldBounds, unanchoredBounds, axis, side);
        const anchoredBounds = getObjectWorldBounds(mesh);
        assert.ok(Math.abs(anchoredBounds[edge][axis] - oldBounds[edge][axis]) < 1e-8,
            `${side > 0 ? '+' : '-'}${axis.toUpperCase()} scaling pins the opposite AABB face`);
    }
}

const localMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), new THREE.MeshBasicMaterial());
localMesh.rotation.set(0.25, 0.5, 0.9);
const localAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(localMesh.quaternion).normalize();
const localOldBounds = getObjectWorldBounds(localMesh);
localMesh.scale.x *= 1.6;
localMesh.updateMatrix();
localMesh.updateMatrixWorld(true);
const localUnanchoredBounds = getObjectWorldBounds(localMesh);
const localExpectedDelta = boundsAnchorDelta(localOldBounds, localUnanchoredBounds, localAxis, 1);
anchorObjectBounds(localMesh, localOldBounds, localUnanchoredBounds, localAxis, 1);
const localAnchoredBounds = getObjectWorldBounds(localMesh);
const supportEdge = bounds => {
    const points = [];
    for (let i = 0; i < 8; i++) points.push(new THREE.Vector3(i & 1 ? bounds.max.x : bounds.min.x,
        i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z).dot(localAxis));
    return Math.min(...points);
};
assert.notEqual(localExpectedDelta, 0, 'local-axis scaling produces a local-direction anchor correction');
assert.ok(Math.abs(supportEdge(localAnchoredBounds) - supportEdge(localOldBounds)) < 1e-8,
    'Local scaling keeps the opposite face fixed along the rotated object axis');

console.log('PASS transform-anchor.test.js');
