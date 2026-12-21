import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { createWaterData, createWaterMaterial, updateWaterMaterial, advanceWaterMaterial } from '../src/rendering/Water.js';

const defaults = createWaterData({ density: -1, opacity: 2, color: 'not-a-color' });
assert.equal(defaults.density, 0, 'water density is kept non-negative');
assert.equal(defaults.opacity, 1, 'water opacity is clamped');
assert.equal(defaults.color, '#2589a8', 'water color falls back to a valid hex value');

const material = createWaterMaterial(defaults);
assert.equal(material.userData.isAuroraWater, true);
assert.ok(material.vertexShader.includes('uWaveHeight'), 'water material displaces vertices to make waves');
advanceWaterMaterial(material, 0.25);
assert.equal(material.uniforms.uTime.value, 0.25);
updateWaterMaterial(material, { color: '#00aaff', waveHeight: 0.1 });
assert.equal(material.uniforms.uColor.value.getHexString(), '00aaff');
assert.equal(material.uniforms.uWaveHeight.value, 0.1);
material.dispose();

// Water buoyancy, drag, and script-facing water detection use the finite transformed surface bounds.
const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
waterMesh.rotation.x = -Math.PI / 2;
waterMesh.scale.set(4, 4, 1);
waterMesh.updateMatrixWorld(true);
const world = new PhysicsWorld({ gravity: { x: 0, y: -9.81, z: 0 } });
world.setWaterSurfaces([{ id: 'pond', object3D: waterMesh, water: { density: 1, buoyancy: 1.35, drag: 1.6 } }]);
world.addBody('swimmer', {
    type: 'dynamic', mass: 1, useGravity: true, linearDamping: 0,
    position: { x: 0, y: -1, z: 0 }, velocity: { x: 5, y: 0, z: 0 }
}, { shape: 'sphere', radius: 0.5 });
world.step(1 / 60);
assert.equal(world.isInWater('swimmer'), true);
assert.equal(world.getWaterContacts('swimmer')[0].waterId, 'pond');
assert.equal(world.getWaterContacts('swimmer')[0].submersion, 1);
assert.ok(world.getBody('swimmer').body.velocity.x < 5, 'water drag slows horizontal motion');
assert.ok(world.getBody('swimmer').body.velocity.y > 0, 'buoyancy counteracts gravity for a submerged body');
world.getBody('swimmer').body.position.x = 3;
world.step(1 / 60);
assert.equal(world.isInWater('swimmer'), false, 'water only affects bodies within the surface bounds');

console.log('PASS water.test.js (animated surface data, buoyancy, drag, and water detection)');
