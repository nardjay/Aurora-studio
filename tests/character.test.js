import assert from 'node:assert/strict';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { createScriptContext } from '../src/scripting/ScriptAPI.js';
import { CHARACTER_SCRIPT_TEMPLATE } from '../src/scripting/ScriptManager.js';
import { createBlockCharacter, CHARACTER_SCRIPT } from '../src/core/BlockCharacter.js';
import { InputManager } from '../src/runtime/InputManager.js';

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

const modelEntities = [];
const mockScene = {
    createEntity(type, options = {}) {
        const entity = { id: `avatar-${modelEntities.length}`, type, ...options };
        modelEntities.push(entity);
        return entity;
    }
};
const mockScripts = {
    getAllScripts: () => [],
    createScript: (name, source) => ({ id: 'avatar-script', name, source })
};
const avatar = createBlockCharacter(mockScene, mockScripts);
assert.equal(avatar.name, 'Character', 'the toolbar inserts a generic Character, not the Pizza Chef');
assert.deepEqual(avatar.scale, [0.26, 0.26, 0.26], 'the inserted character uses a compact avatar scale');
assert.deepEqual(avatar.physics.collider.size, [3.5, 4.8, 1.8], 'the character collider matches its smaller proportions');
assert.ok(modelEntities.some(entity => entity.parentId === avatar.id && entity.name === 'Head' && entity.type === 'sphere'), 'the inserted character has a rounded head');
assert.ok(modelEntities.some(entity => entity.name === 'Hair') && modelEntities.some(entity => entity.name === 'Chest badge'), 'the inserted character has its own detailed, non-chef model');
assert.ok(avatar.scripts.length && CHARACTER_SCRIPT.includes('Math.exp(-dt * 13)'), 'the inserted character retains smooth articulated movement');

const inputTarget = new EventTarget();
const inputManager = new InputManager(inputTarget);
inputManager.setActive(true);
const keydown = new Event('keydown');
Object.defineProperty(keydown, 'code', { value: 'KeyW' });
inputTarget.dispatchEvent(keydown);
assert.equal(inputManager.getAxis('moveBackward', 'moveForward'), 1, 'input listens on the supplied event target');
assert.equal(inputManager.isKeyPressed('KeyW'), true);
inputManager.endFrame();
assert.equal(inputManager.isKeyPressed('KeyW'), false, 'pressed keys clear after one frame');
const keyup = new Event('keyup');
Object.defineProperty(keyup, 'code', { value: 'KeyW' });
inputTarget.dispatchEvent(keyup);
assert.equal(inputManager.isKeyDown('KeyW'), false);
inputManager.dispose();
physics.clear();
assert.equal(api.character.isGrounded(), false);
console.log('PASS character.test.js');
