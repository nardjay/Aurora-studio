/**
 * ScriptAPI.js - Public runtime API passed to game scripts.
 * Strictly separates editor internals from game logic.
 */

import { degToRad, radToDeg } from '../utils/Helpers.js';

const NATIVE_TIMER_KEY = Symbol.for('Aurora.NativeScriptTimers');
if (!globalThis[NATIVE_TIMER_KEY]) {
    globalThis[NATIVE_TIMER_KEY] = {
        setTimeout: globalThis.setTimeout.bind(globalThis),
        setInterval: globalThis.setInterval.bind(globalThis),
        clearTimeout: globalThis.clearTimeout.bind(globalThis),
        clearInterval: globalThis.clearInterval.bind(globalThis)
    };
}
const nativeTimers = globalThis[NATIVE_TIMER_KEY];
const SCRIPT_SCOPE_KEY = Symbol.for('Aurora.ScriptActiveApi');
const TIMER_PATCH_KEY = Symbol.for('Aurora.ScriptTimersWrapped');
if (!(SCRIPT_SCOPE_KEY in globalThis)) globalThis[SCRIPT_SCOPE_KEY] = null;

export function runScriptContext(api, callback) {
    const previous = globalThis[SCRIPT_SCOPE_KEY];
    globalThis[SCRIPT_SCOPE_KEY] = api;
    try { return callback(); }
    finally { globalThis[SCRIPT_SCOPE_KEY] = previous; }
}

// Global timers called synchronously by a lifecycle/event callback are routed into
// that script's resource scope. Outside script execution they retain native behavior.
if (!globalThis[TIMER_PATCH_KEY]) {
    globalThis[TIMER_PATCH_KEY] = true;
    globalThis.setTimeout = (callback, delay, ...args) => globalThis[SCRIPT_SCOPE_KEY]
        ? globalThis[SCRIPT_SCOPE_KEY].setTimeout(callback, delay, ...args)
        : nativeTimers.setTimeout(callback, delay, ...args);
    globalThis.setInterval = (callback, delay, ...args) => globalThis[SCRIPT_SCOPE_KEY]
        ? globalThis[SCRIPT_SCOPE_KEY].setInterval(callback, delay, ...args)
        : nativeTimers.setInterval(callback, delay, ...args);
    globalThis.clearTimeout = timerId => globalThis[SCRIPT_SCOPE_KEY]
        ? globalThis[SCRIPT_SCOPE_KEY].clearTimeout(timerId)
        : nativeTimers.clearTimeout(timerId);
    globalThis.clearInterval = timerId => globalThis[SCRIPT_SCOPE_KEY]
        ? globalThis[SCRIPT_SCOPE_KEY].clearInterval(timerId)
        : nativeTimers.clearInterval(timerId);
}

export function createScriptContext({
    entityId,
    engine,
    runtime,
    input,
    audio,
    physics,
    messages
}) {
    const getEntity = (id = entityId) => engine.sceneManager.getEntity(id);
    const getObject3D = (id = entityId) => engine.sceneManager.getObject3D(id);

    let lastJumpTime = -Infinity;
    let disposed = false;
    const subscriptions = new Set();
    const timers = new Map();
    const trackTimer = (kind, callback, delay, args) => {
        if (typeof callback !== 'function') throw new TypeError(`${kind} callback must be a function.`);
        let timerId;
        const wrapped = (...callbackArgs) => {
            if (kind === 'timeout') timers.delete(timerId);
            if (!disposed) runScriptContext(api, () => callback(...callbackArgs));
        };
        timerId = kind === 'timeout'
            ? nativeTimers.setTimeout(wrapped, delay, ...args)
            : nativeTimers.setInterval(wrapped, delay, ...args);
        timers.set(timerId, kind);
        return timerId;
    };
    const clearTrackedTimer = timerId => {
        const kind = timers.get(timerId);
        if (kind === 'timeout') nativeTimers.clearTimeout(timerId);
        else if (kind === 'interval') nativeTimers.clearInterval(timerId);
        timers.delete(timerId);
    };
    const subscribe = (eventName, callback, once = false) => {
        if (typeof callback !== 'function' || !engine?.events) return () => {};
        const scopedCallback = (...args) => runScriptContext(api, () => callback(...args));
        const off = once ? engine.events.once(eventName, scopedCallback) : engine.events.on(eventName, scopedCallback);
        subscriptions.add(off);
        return () => { off(); subscriptions.delete(off); };
    };
    const findUI = key => engine.sceneManager.settings.uiElements?.find(e => e.id === key || e.name === key);
    const refreshUI = () => engine.events.emit('ui:changed');
    const api = {
        entityId,
        _dispose() {
            if (disposed) return;
            disposed = true;
            for (const off of subscriptions) off();
            subscriptions.clear();
            for (const timerId of [...timers.keys()]) clearTrackedTimer(timerId);
        },
        setTimeout(callback, delay = 0, ...args) { return trackTimer('timeout', callback, delay, args); },
        setInterval(callback, delay = 0, ...args) { return trackTimer('interval', callback, delay, args); },
        clearTimeout: clearTrackedTimer,
        clearInterval: clearTrackedTimer,
        on(eventName, callback) { return subscribe(eventName, callback); },
        once(eventName, callback) { return subscribe(eventName, callback, true); },
        events: Object.freeze({
            on(eventName, callback) { return subscribe(eventName, callback); },
            once(eventName, callback) { return subscribe(eventName, callback, true); }
        }),
        get name() {
            return getEntity()?.name ?? '';
        },
        get time() {
            return runtime.elapsedTime;
        },
        starterPlayer: Object.freeze({
            get walkSpeed() { return engine.sceneManager.settings?.starterPlayer?.walkSpeed ?? 4; },
            get sprintSpeed() { return engine.sceneManager.settings?.starterPlayer?.sprintSpeed ?? 7; },
            get jumpPower() { return engine.sceneManager.settings?.starterPlayer?.jumpPower ?? 6; }
        }),

        // Transform helpers
        getPosition(id = entityId) {
            const obj = getObject3D(id);
            if (!obj) return { x: 0, y: 0, z: 0 };
            return { x: obj.position.x, y: obj.position.y, z: obj.position.z };
        },
        setPosition(x, y, z, id = entityId) {
            const obj = getObject3D(id);
            if (!obj) return;
            obj.position.set(x, y, z);
            const pb = physics.getBody(id);
            if (pb) {
                pb.body.position.x = x;
                pb.body.position.y = y;
                pb.body.position.z = z;
            }
        },
        translate(dx, dy, dz, id = entityId) {
            const obj = getObject3D(id);
            if (!obj) return;
            obj.position.x += dx;
            obj.position.y += dy;
            obj.position.z += dz;
            const pb = physics.getBody(id);
            if (pb) {
                pb.body.position.x = obj.position.x;
                pb.body.position.y = obj.position.y;
                pb.body.position.z = obj.position.z;
            }
        },
        getRotation(id = entityId) {
            const obj = getObject3D(id);
            if (!obj) return { x: 0, y: 0, z: 0 };
            return {
                x: radToDeg(obj.rotation.x),
                y: radToDeg(obj.rotation.y),
                z: radToDeg(obj.rotation.z)
            };
        },
        getName(id = entityId) {
            return getEntity(id)?.name ?? '';
        },
        setName(name, id = entityId) {
            const value = String(name ?? '').trim();
            const entity = getEntity(id);
            const obj = getObject3D(id);
            if (!entity || !obj || !value) return false;
            entity.name = value;
            obj.name = value;
            return true;
        },
        isVisible(id = entityId) {
            return getObject3D(id)?.visible ?? false;
        },
        setVisible(visible, id = entityId) {
            const entity = getEntity(id);
            const obj = getObject3D(id);
            if (!entity || !obj) return false;
            entity.visible = Boolean(visible);
            obj.visible = entity.visible;
            return true;
        },

        setRotation(xDeg, yDeg, zDeg, id = entityId) {
            const obj = getObject3D(id);
            if (!obj) return;
            obj.rotation.set(degToRad(xDeg), degToRad(yDeg), degToRad(zDeg));
        },
        rotate(dxDeg, dyDeg, dzDeg, id = entityId) {
            const obj = getObject3D(id);
            if (!obj) return;
            obj.rotation.x += degToRad(dxDeg);
            obj.rotation.y += degToRad(dyDeg);
            obj.rotation.z += degToRad(dzDeg);
        },
        getScale(id = entityId) {
            const obj = getObject3D(id);
            if (!obj) return { x: 1, y: 1, z: 1 };
            return { x: obj.scale.x, y: obj.scale.y, z: obj.scale.z };
        },
        setScale(x, y, z, id = entityId) {
            const entity = getEntity(id);
            if (!entity) return;
            const positive = value => {
                const number = Number(value);
                return Number.isFinite(number) ? Math.max(0.001, number) : 0.001;
            };
            engine.sceneManager.updateEntity(id, { scale: [positive(x), positive(y), positive(z)] });
        },

        // Scene queries & spawning
        getChildren(id = entityId) {
            return engine.sceneManager.getChildren(id).map(entity => ({ id: entity.id, name: entity.name }));
        },
        broadcast(channel, payload = null) {
            return messages?.broadcast(channel, payload, entityId) ?? 0;
        },
        onMessage(channel, callback) {
            if (typeof callback !== 'function' || !messages) return () => {};
            const scopedCallback = (...args) => runScriptContext(api, () => callback(...args));
            const off = messages.subscribe(channel, scopedCallback, getEntity()?.name || entityId);
            subscriptions.add(off);
            return () => { off(); subscriptions.delete(off); };
        },
        camera: Object.freeze({
            follow: (id = entityId) => { runtime.followTarget = id; },
            stopFollow: () => { runtime.followTarget = null; runtime.playCamera?.stop(); },
            setClickToMove: enabled => runtime.playCamera?.setClickToMove(enabled)
        }),
        findObject(nameOrId) {
            const entity = engine.sceneManager.findEntity(nameOrId);
            return entity ? { id: entity.id, name: entity.name, type: entity.type } : null;
        },
        getComponent(componentType, id = entityId) {
            const entity = getEntity(id);
            if (!entity) return null;
            // Deep copy so scripts can never mutate live entity state through shared references.
            if (componentType === 'physics') return entity.physics ? structuredClone(entity.physics) : null;
            if (componentType === 'water') return entity.water ? structuredClone(entity.water) : null;
            if (componentType === 'material') return entity.material ? structuredClone(entity.material) : null;
            if (componentType === 'audio') return entity.audio ? structuredClone(entity.audio) : null;
            if (componentType === 'light') return entity.light ? structuredClone(entity.light) : null;
            return null;
        },
        spawnObject(type = 'cube', options = {}) {
            const created = engine.sceneManager.createEntity(type, options);
            if (created && created.physics?.enabled) {
                const obj = engine.sceneManager.getObject3D(created.id);
                physics.addBody(created.id, created.physics, created.physics.collider || {}, obj);
            }
            if (created?.type === 'water') {
                physics.addWaterSurface?.({
                    id: created.id,
                    object3D: engine.sceneManager.getObject3D(created.id),
                    water: created.water
                });
            }
            return created ? { id: created.id, name: created.name } : null;
        },
        destroyObject(id = entityId) {
            physics.removeBody(id);
            physics.removeWaterSurface?.(id);
            return engine.sceneManager.removeEntity(id);
        },

        // Physics helpers
        physics: Object.freeze({
            setCollisionEnabled: (enabled, id = entityId) => physics.setCollisionEnabled(id, enabled),
            isCollisionEnabled: (id = entityId) => physics.isCollisionEnabled(id),
            isInWater: (id = entityId) => physics.isInWater?.(id) ?? false,
            getWaterContacts: (id = entityId) => physics.getWaterContacts?.(id) || []
        }),
        isInWater(id = entityId) {
            return physics.isInWater?.(id) ?? false;
        },
        getWaterContacts(id = entityId) {
            return physics.getWaterContacts?.(id) || [];
        },
        getContacts(id = entityId) {
            return physics.getContacts(id);
        },
        applyForce(fx, fy, fz, id = entityId) {
            const pb = physics.getBody(id);
            if (pb) pb.body.applyForce(fx, fy, fz);
        },
        applyImpulse(ix, iy, iz, id = entityId) {
            const pb = physics.getBody(id);
            if (pb) pb.body.applyImpulse(ix, iy, iz);
        },
        setVelocity(vx, vy, vz, id = entityId) {
            const pb = physics.getBody(id);
            if (pb) {
                pb.body.velocity.x = vx;
                pb.body.velocity.y = vy;
                pb.body.velocity.z = vz;
            }
        },
        getVelocity(id = entityId) {
            const pb = physics.getBody(id);
            return pb ? { ...pb.body.velocity } : { x: 0, y: 0, z: 0 };
        },

        // Character movement uses a dynamic rigid body's world-space velocity.
        character: Object.freeze({
            getMoveDirection(x, z) {
                return runtime.playCamera
                    ? runtime.playCamera.moveDirection(x, z, entityId)
                    : { x, z };
            },
            isGrounded: (maxSlopeDegrees = 50) => physics.isGrounded(entityId, maxSlopeDegrees),
            move(x, z, options = {}) {
                const pb = physics.getBody(entityId);
                if (!pb || pb.body.type !== 'dynamic') return false;
                const speed = Math.max(0, Number(options.speed ?? engine.sceneManager.settings?.starterPlayer?.walkSpeed ?? 4));
                const length = Math.max(1, Math.hypot(x, z));
                const vx = x / length * speed, vz = z / length * speed;
                const v = pb.body.velocity;
                if (Number.isFinite(options.acceleration) && Number.isFinite(options.dt)) {
                    const dx = vx - v.x, dz = vz - v.z;
                    const distance = Math.hypot(dx, dz);
                    const amount = distance ? Math.min(1, Math.max(0, options.acceleration * options.dt) / distance) : 0;
                    v.x += dx * amount;
                    v.z += dz * amount;
                } else {
                    v.x = vx;
                    v.z = vz;
                }
                return true;
            },
            jump(speed = engine.sceneManager.settings?.starterPlayer?.jumpPower ?? 6, maxSlopeDegrees = 50) {
                const pb = physics.getBody(entityId);
                if (!pb || pb.body.type !== 'dynamic' ||
                    runtime.elapsedTime - lastJumpTime < 0.12 ||
                    !physics.isGrounded(entityId, maxSlopeDegrees)) return false;
                pb.body.velocity.y = Math.max(0, Number(speed));
                lastJumpTime = runtime.elapsedTime;
                return true;
            }
        }),

        // Input helpers
        input: Object.freeze({
            isKeyDown: (code) => input.isKeyDown(code),
            isKeyPressed: (code) => input.isKeyPressed(code),
            getAction: (actionName) => input.isActionActive(actionName),
            getAxis: (negative, positive) => input.getAxis(negative, positive),
            isMouseButtonDown: (btn = 0) => input.isMouseButtonDown(btn),
            getMousePosition: () => input.getMousePosition(),
            getMouseDelta: () => input.getMouseDelta(),
            getGamepadAxis: (index = 0, axis = 0) => input.getGamepadAxis(index, axis)
        }),

        ui: Object.freeze({
            getText(key) { return findUI(key)?.text ?? ''; },
            setVisible(key, visible) {
                const el = findUI(key);
                if (el) { el.visible = Boolean(visible); refreshUI(); }
            },
            setValue(key, value) {
                const el = findUI(key);
                if (el?.type === 'ProgressBar') {
                    el.value = Math.max(0, Math.min(1, Number(value) || 0));
                    refreshUI();
                }
            },
            onClick(key, callback) {
                const el = findUI(key);
                if (!el) return () => {};
                const off = engine.events.on('ui:clicked', id => {
                    if (id === el.id) runScriptContext(api, () => callback());
                });
                subscriptions.add(off);
                return () => { off(); subscriptions.delete(off); };
            },
            setText(nameOrId, text) {
                const element = engine.sceneManager.settings.uiElements?.find(e => e.id === nameOrId || e.name === nameOrId);
                if (!element) return;
                const next = String(text);
                if (element.text === next) return;
                element.text = next;
                engine.events.emit('ui:changed');
            }
        }),

        // Audio helpers
        audio: Object.freeze({
            play: (assetId, opts = {}) => audio.playAsset(assetId, opts),
            stop: (instanceId) => audio.stop(instanceId),
            playTone: (freq = 440, duration = 0.2, volume = 0.25) => audio.playTone(freq, duration, volume)
        }),

        log: (...args) => engine.logger?.info(`[Script:${getEntity()?.name || entityId}] ${args.join(' ')}`)
    };

    return Object.freeze(api);
}
