/**
 * ScriptAPI.js - Public runtime API passed to game scripts.
 * Strictly separates editor internals from game logic.
 */

import { degToRad, radToDeg } from '../utils/Helpers.js';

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
    const subscriptions = new Set();
    const findUI = key => engine.sceneManager.settings.uiElements?.find(e => e.id === key || e.name === key);
    const refreshUI = () => engine.events.emit('ui:changed');
    const api = {
        entityId,
        _dispose() { for (const off of subscriptions) off(); subscriptions.clear(); },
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
            const off = messages.subscribe(channel, callback, getEntity()?.name || entityId);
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
            return created ? { id: created.id, name: created.name } : null;
        },
        destroyObject(id = entityId) {
            physics.removeBody(id);
            return engine.sceneManager.removeEntity(id);
        },

        // Physics helpers
        physics: Object.freeze({
            setCollisionEnabled: (enabled, id = entityId) => physics.setCollisionEnabled(id, enabled),
            isCollisionEnabled: (id = entityId) => physics.isCollisionEnabled(id)
        }),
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
                const off = engine.events.on('ui:clicked', id => { if (id === el.id) callback(); });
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
