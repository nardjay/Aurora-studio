import assert from 'node:assert/strict';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { createScriptContext } from '../src/scripting/ScriptAPI.js';
import { CHARACTER_SCRIPT_TEMPLATE } from '../src/scripting/ScriptManager.js';

const physics = new PhysicsWorld();
physics.addBody('floor', { type: 'static' }, {
    shape: 'box', size: { x: 20, y: 1, z: 20 }, offset: { x: 0, y: -0.5, z: 0 }
});
physics.addBody('player', { type: 'dynamic', position: { x: 0, y: 0.6, z: 0 } }, {
    shape: 'capsule', radius: 0.3, height: 1.2
});
physics.addBody('trigger', { type: 'static' }, {
    shape: 'box', isTrigger: true, size: { x: 3, y: 3, z: 3 }
});
const runtime = { elapsedTime: 0, followTarget: null };
const api = createScriptContext({ entityId: 'player', physics, runtime, engine: { sceneManager: {} } });
assert.equal(api.character.isGrounded(), false);
assert.equal(api.character.jump(), false);
for (let i = 0; i < 30; i++) {
    runtime.elapsedTime += 1 / 60;
    physics.step(1 / 60);
}
assert.equal(api.character.isGrounded(), true);
assert.ok(api.getContacts().some(c => c.otherId === 'floor'));
assert.ok(!api.getContacts().some(c => c.otherId === 'trigger'));
assert.equal(api.character.move(1, 1, { speed: 5 }), true);
assert.ok(Math.abs(Math.hypot(api.getVelocity().x, api.getVelocity().z) - 5) < 1e-8);
assert.equal(api.character.jump(7), true);
assert.equal(api.getVelocity().y, 7);
assert.equal(api.character.jump(7), false);
assert.ok(CHARACTER_SCRIPT_TEMPLATE.includes('api.character.move'));
physics.clear();
assert.equal(api.character.isGrounded(), false);
console.log('PASS character.test.js');
