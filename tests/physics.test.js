/**
 * physics.test.js - Verifies PhysicsWorld gravity, collisions, restitution, and events.
 */
import assert from 'node:assert/strict';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { Collider } from '../src/physics/Collider.js';
import * as THREE from '../vendor/three/three.module.min.js';

const world = new PhysicsWorld({ gravity: { x: 0, y: -9.81, z: 0 } });
let enterCount = 0;
world.onCollision((e) => {
    if (e.phase === 'enter') enterCount++;
});

// Static ground box top surface at y = 0
world.addBody('ground', { type: 'static', friction: 0.6, restitution: 0.2 }, { shape: 'box', offset: { x: 0, y: -0.5, z: 0 }, size: { x: 20, y: 1, z: 20 } });
// Dynamic sphere dropped from y = 3
world.addBody('ball', { type: 'dynamic', mass: 1, restitution: 0.5, position: { x: 0, y: 3, z: 0 } }, { shape: 'sphere', radius: 0.5 });

for (let i = 0; i < 120; i++) {
    world.step(1 / 60);
}

const ball = world.getBody('ball');
assert.ok(ball.body.position.y >= 0.45, `Ball should not tunnel below ground (got y=${ball.body.position.y})`);
assert.ok(ball.body.position.y < 3.0, `Ball should have fallen under gravity (got y=${ball.body.position.y})`);
assert.ok(enterCount >= 1, `Expected at least one collision enter event (got ${enterCount})`);

// Collision can be toggled per body without removing its physics body.
const toggleWorld = new PhysicsWorld({ gravity: { x: 0, y: -9.81, z: 0 } });
toggleWorld.addBody('toggle-ground', { type: 'static' }, { shape: 'box', offset: { x: 0, y: -0.5, z: 0 }, size: { x: 8, y: 1, z: 8 } });
toggleWorld.addBody('toggle-player', { type: 'dynamic', position: { x: 0, y: 2, z: 0 } }, { shape: 'box', size: { x: 1, y: 2, z: 1 } });
assert.equal(toggleWorld.isCollisionEnabled('toggle-player'), true);
assert.equal(toggleWorld.setCollisionEnabled('toggle-player', false), true);
assert.equal(toggleWorld.isCollisionEnabled('toggle-player'), false);
for (let i = 0; i < 90; i++) toggleWorld.step(1 / 60);
assert.ok(toggleWorld.getBody('toggle-player').body.position.y < -1, 'disabled collision lets the body pass through the floor');
assert.equal(toggleWorld.setCollisionEnabled('toggle-player', true), true);
assert.equal(toggleWorld.setCollisionEnabled('missing-body', false), false);

// Friction impulses must oppose tangential motion in either direction.
const frictionWorld = new PhysicsWorld({ gravity: { x: 0, y: 0, z: 0 } });
frictionWorld.addBody('friction-wall', { type: 'static', friction: 1, restitution: 0 }, { shape: 'box', size: { x: 1, y: 1, z: 1 } });
frictionWorld.addBody('friction-body', {
    type: 'dynamic', mass: 1, friction: 1, restitution: 0, linearDamping: 0,
    position: { x: 0.9, y: 0, z: 0 }, velocity: { x: -1, y: 0, z: -5 }
}, { shape: 'box', size: { x: 1, y: 1, z: 1 } });
frictionWorld.step(1 / 60);
assert.ok(Math.abs(frictionWorld.getBody('friction-body').body.velocity.z) < 5,
    'friction should reduce tangential speed, not accelerate sliding in the same direction');

// Sparse large scenes should prune broadphase checks instead of rescanning all earlier bodies.
const sparseWorld = new PhysicsWorld({ gravity: { x: 0, y: 0, z: 0 } });
const sparseBodyCount = 1000;
for (let i = 0; i < sparseBodyCount; i++) {
    sparseWorld.addBody(`sparse-${i}`, {
        type: 'dynamic', useGravity: false, position: { x: i * 2, y: 0, z: 0 }
    }, { shape: 'sphere', radius: 0.25 });
}
sparseWorld.step(1 / 60);
assert.ok(sparseWorld.lastBroadphaseChecks < sparseBodyCount * sparseWorld.solverIterations * 2,
    `sparse scene should be pruned efficiently (checks=${sparseWorld.lastBroadphaseChecks})`);

// A rotated, scaled plane must have a thin vertical collision bound.
const groundCollider = new Collider({ shape: 'box', size: { x: 1, y: 1, z: 1 } });
const groundHalf = groundCollider.getHalfExtents({ x: 20, y: 20, z: 1 }, { x: -Math.PI / 2, y: 0, z: 0 });
assert.ok(Math.abs(groundHalf.x - 10) < 1e-8);
assert.ok(Math.abs(groundHalf.y - 0.5) < 1e-8);
assert.ok(Math.abs(groundHalf.z - 10) < 1e-8);
const rotatedWorld = new PhysicsWorld();
rotatedWorld.addBody('plane', { type: 'static' }, { shape: 'box', offset: { x: 0, y: 0, z: -0.5 } }, {
    position: { x: 0, y: 0, z: 0 }, scale: { x: 20, y: 20, z: 1 }, rotation: { x: -Math.PI / 2, y: 0, z: 0 }
});
rotatedWorld.addBody('drop', { type: 'dynamic', position: { x: 0, y: 3, z: 0 } }, { shape: 'sphere', radius: 0.5 });
for (let i = 0; i < 120; i++) rotatedWorld.step(1 / 60);
assert.ok(Math.abs(rotatedWorld.getBody('drop').body.position.y - 0.5) < 0.12, 'Ball should rest on the rotated ground');

// Collider offsets are local-space values: scale them, then rotate them into world space.
const offsetCollider = new Collider({ offset: { x: 1, y: 2, z: 0 } });
const offsetCenter = offsetCollider.getWorldCenter(
    { x: 3, y: 4, z: 5 },
    { x: 2, y: 3, z: 1 },
    { x: 0, y: 0, z: Math.PI / 2 }
);
assert.ok(Math.abs(offsetCenter.x - (-3)) < 1e-8);
assert.ok(Math.abs(offsetCenter.y - 6) < 1e-8);
assert.ok(Math.abs(offsetCenter.z - 5) < 1e-8);
const offsetBounds = offsetCollider.getAABB(
    { x: 3, y: 4, z: 5 },
    { x: 2, y: 3, z: 1 },
    { x: 0, y: 0, z: Math.PI / 2 }
);
assert.ok(Math.abs((offsetBounds.min.x + offsetBounds.max.x) / 2 - offsetCenter.x) < 1e-8);
assert.ok(Math.abs((offsetBounds.min.y + offsetBounds.max.y) / 2 - offsetCenter.y) < 1e-8);

// Rotated collider offsets must affect narrow-phase collision placement too.
const offsetWorld = new PhysicsWorld({ gravity: { x: 0, y: 0, z: 0 } });
let offsetCollision = false;
offsetWorld.onCollision(event => { if (event.phase === 'enter') offsetCollision = true; });
offsetWorld.addBody('offset-box', { type: 'static' }, {
    shape: 'box', size: { x: 1, y: 0.2, z: 0.2 }, offset: { x: 1, y: 0, z: 0 }
}, {
    position: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
    rotation: { x: 0, y: 0, z: Math.PI / 2 }
});
offsetWorld.addBody('offset-ball', {
    type: 'dynamic', useGravity: false, linearDamping: 0, position: { x: 0, y: 1.6, z: 0 }
}, { shape: 'sphere', radius: 0.15 });
offsetWorld.step(1 / 60);
assert.equal(offsetCollision, true, 'Rotated local collider offset should move the collision center with the body');

// A rotated thin box must collide along its diagonal, not its AABB corners.
for (const [position, expected] of [
    [{ x: 1.2, y: 1.2, z: 0 }, true],
    [{ x: 1.2, y: -1.2, z: 0 }, false]
]) {
    const testWorld = new PhysicsWorld({ gravity: { x: 0, y: 0, z: 0 } });
    let collided = false;
    testWorld.onCollision(event => { if (event.phase === 'enter') collided = true; });
    testWorld.addBody('bar', { type: 'static' }, { shape: 'box', size: { x: 4, y: 0.2, z: 0.2 } }, {
        position: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, rotation: { x: 0, y: 0, z: Math.PI / 4 }
    });
    testWorld.addBody('ball', { type: 'dynamic', position }, { shape: 'sphere', radius: 0.15 });
    testWorld.step(1 / 60);
    assert.equal(collided, expected, 'Collision must follow the rotated box');
}

// Grouped bodies use world transforms and write back into their parent space.
const parent = new THREE.Group();
parent.position.set(10, 2, 0);
parent.rotation.y = Math.PI / 2;
const child = new THREE.Mesh();
child.position.set(0, 1, 2);
parent.add(child);
const groupedWorld = new PhysicsWorld({ gravity: { x: 0, y: 0, z: 0 } });
const grouped = groupedWorld.addBody('child', { type: 'dynamic', useGravity: false, linearDamping: 0 }, { shape: 'box' }, child);
assert.ok(Math.abs(grouped.body.position.x - 12) < 1e-8);
grouped.body.velocity.x = 1;
groupedWorld.step(1 / 60);
const worldPosition = child.getWorldPosition(new THREE.Vector3());
assert.ok(Math.abs(worldPosition.x - (12 + 1 / 60)) < 1e-8);
assert.ok(Math.abs(worldPosition.y - 3) < 1e-8);

console.log(`PASS physics.test.js (final ball y=${ball.body.position.y.toFixed(3)}, collisionEnters=${enterCount})`);
