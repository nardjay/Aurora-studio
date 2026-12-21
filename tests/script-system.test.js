import assert from 'node:assert/strict';
import { ScriptManager } from '../src/scripting/ScriptManager.js';
import { createScriptContext } from '../src/scripting/ScriptAPI.js';
import { ScriptMessageBus } from '../src/scripting/ScriptMessageBus.js';
import { EventSystem } from '../src/core/EventSystem.js';

const entities = new Map([['player', { id: 'player', name: 'Player', visible: true, water: { density: 1 } }]]);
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
        isInWater: id => id === 'player', getWaterContacts: id => id === 'player' ? [{ waterId: 'pond', submersion: 0.5 }] : [],
        addBody() {}, removeBody() {}
    }
};

const context = createScriptContext({ entityId: 'player', ...deps });
assert.equal(context.getName(), 'Player');
assert.deepEqual(context.getComponent('water'), { density: 1 });
assert.equal(context.isInWater(), true);
assert.deepEqual(context.getWaterContacts(), [{ waterId: 'pond', submersion: 0.5 }]);
assert.equal(context.physics.isInWater(), true);
assert.deepEqual(context.physics.getWaterContacts(), [{ waterId: 'pond', submersion: 0.5 }]);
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

const scopedEvents = new EventSystem();
const scopedDeps = { ...deps, engine: { ...engine, events: scopedEvents } };
const cleanupManager = new ScriptManager(engine.logger);
const cleanupScriptId = cleanupManager.createScript('Cleanup.js', '').id;
let timerCallbacks = 0;
let customEventCallbacks = 0;
cleanupManager.loader = {
    async loadModuleFromSource() {
        return {
            onStart(api) {
                api.setInterval(() => timerCallbacks++, 1);
                api.setTimeout(() => timerCallbacks++, 1);
                setInterval(() => timerCallbacks++, 1);
                setTimeout(() => timerCallbacks++, 1);
                api.on('test:signal', () => customEventCallbacks++);
            },
            onDestroy(api) {
                api.setInterval(() => timerCallbacks++, 1);
                api.on('test:destroyed', () => customEventCallbacks++);
            }
        };
    },
    cleanup() {}
};
await cleanupManager.startAll([{ id: 'player', scripts: [cleanupScriptId] }], scopedDeps);
cleanupManager.stopAll();
scopedEvents.emit('test:signal');
scopedEvents.emit('test:destroyed');
await new Promise(resolve => globalThis.setTimeout(resolve, 20));
assert.equal(timerCallbacks, 0, 'stop clears active and onDestroy-created script timers');
assert.equal(customEventCallbacks, 0, 'stop unsubscribes custom event listeners registered by scripts');

// Collision dispatch is indexed by entity; stopping during a frame halts stale script updates.
const indexedManager = new ScriptManager(engine.logger);
const nearScript = indexedManager.createScript('Near.js', 'near').id;
const farScript = indexedManager.createScript('Far.js', 'far').id;
let nearCollisionCount = 0, farCollisionCount = 0;
indexedManager.loader = {
    async loadModuleFromSource(source) {
        return { onCollision() { if (source === 'near') nearCollisionCount++; else farCollisionCount++; } };
    },
    cleanup() {}
};
await indexedManager.startAll([
    { id: 'near-entity', scripts: [nearScript] },
    { id: 'far-entity', scripts: [farScript] }
], deps);
indexedManager.dispatchCollision({ a: 'near-entity', b: 'wall' });
assert.equal(nearCollisionCount, 1);
assert.equal(farCollisionCount, 0, 'unrelated scripts are not scanned for each collision');
indexedManager.stopAll();

const mutatingManager = new ScriptManager(engine.logger);
const stopDuringUpdateId = mutatingManager.createScript('Stop.js', 'stop').id;
const staleUpdateId = mutatingManager.createScript('Stale.js', 'stale').id;
let staleUpdates = 0;
mutatingManager.loader = {
    async loadModuleFromSource(source) {
        return source === 'stop'
            ? { onUpdate() { mutatingManager.stopAll(); } }
            : { onUpdate() { staleUpdates++; } };
    },
    cleanup() {}
};
await mutatingManager.startAll([{ id: 'frame', scripts: [stopDuringUpdateId, staleUpdateId] }], deps);
mutatingManager.updateAll(1 / 60);
assert.equal(staleUpdates, 0, 'stop invalidates the frame snapshot and prevents stale hooks');

const pendingManager = new ScriptManager(engine.logger);
const pendingId = pendingManager.createScript('Pending.js', 'pending').id;
let finishLoad;
pendingManager.loader = {
    loadModuleFromSource: () => new Promise(resolve => { finishLoad = resolve; }),
    cleanup() {}
};
const pendingStart = pendingManager.startAll([{ id: 'pending-entity', scripts: [pendingId] }], deps);
await Promise.resolve();
pendingManager.stopAll();
finishLoad({ onUpdate() { staleUpdates++; } });
await pendingStart;
assert.equal(pendingManager.instances.length, 0, 'stop cancels scripts that are still loading');

const manyScriptManager = new ScriptManager(engine.logger);
let updatedScriptCount = 0;
const tickScript = () => { updatedScriptCount++; };
manyScriptManager.instances = Array.from({ length: 2500 }, () => ({ hooks: { onUpdate: tickScript }, api: {} }));
manyScriptManager.updateAll(1 / 60);
assert.equal(updatedScriptCount, 2500, 'large script sets update in one linear pass');

console.log('PASS script-system.test.js (indexed collisions, scalable updates, and messaging)');
