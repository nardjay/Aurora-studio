import assert from 'node:assert/strict';
import { ScriptManager } from '../src/scripting/ScriptManager.js';
import { createScriptContext } from '../src/scripting/ScriptAPI.js';
import { ScriptMessageBus } from '../src/scripting/ScriptMessageBus.js';

const entities = new Map([['player', { id: 'player', name: 'Player', visible: true }]]);
const objects = new Map([['player', {
    name: 'Player', visible: true,
    scale: { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }
}]]);
let unsubscribed = 0;
const errors = [];
const engine = {
    sceneManager: {
        settings: {
            uiElements: [{ id: 'play', name: 'Play', type: 'Button' }],
            starterPlayer: { walkSpeed: 4, sprintSpeed: 7, jumpPower: 6 }
        },
        getEntity: id => entities.get(id) || null,
        getObject3D: id => objects.get(id) || null,
        updateEntity(id, patch) {
            const entity = entities.get(id), object = objects.get(id);
            if (!entity || !object) return null;
            if (patch.scale) {
                entity.scale = [...patch.scale];
                object.scale.set(...patch.scale);
            }
            return entity;
        },
        getChildren: () => [],
        findEntity: () => null,
        createEntity: () => null,
        removeEntity: () => false
    },
    events: {
        on: () => () => { unsubscribed++; },
        emit() {}
    },
    logger: { info() {}, warn() {}, error: (...args) => errors.push(args) }
};
const deps = {
    engine,
    runtime: { elapsedTime: 0 },
    input: {
        isKeyDown: () => false, isKeyPressed: () => false, isActionActive: () => false,
        getAxis: () => 0, isMouseButtonDown: () => false, getMousePosition: () => ({ x: 0, y: 0 }),
        getMouseDelta: () => ({ x: 0, y: 0 }), getGamepadAxis: () => 0
    },
    audio: { playAsset() {}, stop() {}, playTone() {} },
    physics: {
        getBody: () => null, getContacts: () => [], isGrounded: () => false,
        addBody() {}, removeBody() {}
    }
};

const context = createScriptContext({ entityId: 'player', ...deps });
assert.equal(context.getName(), 'Player');
assert.deepEqual([context.starterPlayer.walkSpeed, context.starterPlayer.sprintSpeed, context.starterPlayer.jumpPower], [4, 7, 6]);
assert.equal(context.isVisible(), true);
assert.equal(context.setVisible(false), true);
assert.equal(objects.get('player').visible, false);
assert.equal(context.setName('Hero'), true);
assert.equal(entities.get('player').name, 'Hero');
context.setScale(2, 1, 0.5);
assert.deepEqual(context.getScale(), { x: 2, y: 1, z: 0.5 });
context.setScale(-2, 0, 1);
assert.deepEqual(context.getScale(), { x: 0.001, y: 0.001, z: 1 }, 'script scaling cannot introduce mirrored dimensions');

const messages = new ScriptMessageBus(engine.logger);
const sender = createScriptContext({ entityId: 'player', ...deps, messages });
const receiver = createScriptContext({ entityId: 'receiver', ...deps, messages });
let received = null;
receiver.onMessage('game:door', (payload, info) => { received = { payload, info }; });
const payload = { unlocked: true };
assert.equal(sender.broadcast('game:door', payload), 1, 'broadcast reports the number of listeners');
payload.unlocked = false;
assert.equal(received, null, 'messages are queued until the next script tick');
messages.flush();
assert.deepEqual(received.payload, { unlocked: true }, 'broadcast copies its payload when sent');
assert.deepEqual(received.info, { channel: 'game:door', senderId: 'player' });
let deferredReply = false;
sender.onMessage('game:reply', () => { deferredReply = true; });
receiver.onMessage('game:ping', () => sender.broadcast('game:reply', { ok: true }));
sender.broadcast('game:ping', {});
messages.flush();
assert.equal(deferredReply, false, 'messages sent from a message callback wait for the next flush');
messages.flush();
assert.equal(deferredReply, true);
receiver._dispose();
sender._dispose();
messages.clear();
assert.equal(sender.broadcast('game:door', {}), 0, 'disposed listeners no longer receive broadcasts');

const manager = new ScriptManager(engine.logger);
manager.createScript('Broken.js', '');
manager.loader = {
    async loadModuleFromSource() {
        return {
            onStart(api) {
                api.ui.onClick('play', () => {});
                throw new Error('startup failed');
            },
            onUpdate() { throw new Error('should never update'); },
            onDestroy() { throw new Error('should not destroy a failed start'); }
        };
    },
    cleanup() {}
};
const brokenId = manager.getAllScripts()[0].id;
await manager.startAll([{ id: 'player', scripts: [brokenId] }], deps);
assert.equal(manager.instances.length, 0, 'a script that fails onStart is not left running');
assert.equal(unsubscribed, 1, 'subscriptions created by failed onStart are disposed');
manager.updateAll(1 / 60);
manager.stopAll();
assert.ok(errors.some(([message]) => message.includes('startup failed')));
assert.ok(!errors.some(([message]) => message.includes('should never update')));

const goodId = manager.createScript('Hooks.js', '').id;
let updateCount = 0;
let collisionCount = 0;
let destroyCount = 0;
manager.loader = {
    async loadModuleFromSource() {
        return {
            onStart() {},
            onUpdate() { updateCount++; throw new Error('update failed'); },
            onCollision() { collisionCount++; throw new Error('collision failed'); },
            onDestroy() { destroyCount++; }
        };
    },
    cleanup() {}
};
await manager.startAll([{ id: 'player', scripts: [goodId] }], deps);
manager.updateAll(1 / 60);
manager.updateAll(1 / 60);
manager.dispatchCollision({ a: 'player', b: 'other' });
manager.dispatchCollision({ a: 'player', b: 'other' });
assert.equal(updateCount, 1, 'a failing update hook is disabled to prevent log spam');
assert.equal(collisionCount, 1, 'a failing collision hook is disabled to prevent log spam');
manager.stopAll();
assert.equal(destroyCount, 1, 'successful scripts receive one onDestroy callback');

const messagingManager = new ScriptManager(engine.logger);
const sendId = messagingManager.createScript('Send.js', 'send').id;
const receiveId = messagingManager.createScript('Receive.js', 'receive').id;
let busMessage = null;
messagingManager.loader = {
    async loadModuleFromSource(source) {
        return source === 'send'
            ? { onStart(api) { api.broadcast('door:unlock', { key: 'brass' }); } }
            : { onStart(api) { api.onMessage('door:unlock', (payload, info) => { busMessage = { payload, info }; }); } };
    },
    cleanup() {}
};
await messagingManager.startAll([
    { id: 'sender', scripts: [sendId] },
    { id: 'receiver', scripts: [receiveId] }
], deps);
messagingManager.updateAll(1 / 60);
assert.deepEqual(busMessage, {
    payload: { key: 'brass' },
    info: { channel: 'door:unlock', senderId: 'sender' }
}, 'scripts broadcast during startup to listeners that register later');
messagingManager.stopAll();
console.log('PASS script-system.test.js (runtime hooks and broadcast messaging)');
