/**
 * ScriptManager.js - Stores project scripts and executes entity lifecycle hooks at runtime.
 */

import { ScriptLoader } from './ScriptLoader.js?v=ui20';
import { createScriptContext, runScriptContext } from './ScriptAPI.js?v=script-lifecycle-cleanup1';
import { ScriptMessageBus } from './ScriptMessageBus.js?v=1';
import { generateId } from '../utils/Helpers.js';

export const DEFAULT_SCRIPT_TEMPLATE = `// Aurora 3D Script (ES Module)
// Lifecycle: onStart(api), onUpdate(dt, api), onDestroy(api), onCollision(event, api)
// Timers and api.on(event, callback) subscriptions are cleaned up when Play stops.
// Communicate across scripts with api.broadcast(channel, payload) and api.onMessage(channel, callback).

export default {
    speed: 45,

    onStart(api) {
        api.log('Started!');
    },

    onUpdate(dt, api) {
        api.rotate(0, this.speed * dt, 0);
    },

    onDestroy(api) {
        // Clean up custom state if needed
    }
};
`;

export const CHARACTER_SCRIPT_TEMPLATE = `// Attach to an object with Dynamic physics and a capsule collider.
// WASD / arrows or left click to move, Space to jump.
// Hold right mouse to rotate the camera, scroll to zoom.
export default {
    speed: null, // Leave null to use StarterPlayer defaults
    jumpSpeed: null,

    onStart(api) {
        api.camera.follow();
    },

    onUpdate(dt, api) {
        const x = api.input.getAxis("moveLeft", "moveRight");
        const z = api.input.getAxis("moveForward", "moveBackward");
        const direction = api.character.getMoveDirection(x, z);
        api.character.move(direction.x, direction.z, { speed: this.speed });
        if (api.input.isKeyPressed("Space")) {
            api.character.jump(this.jumpSpeed);
        }
    },

    onDestroy(api) {
        api.camera.stopFollow();
    }
};
`;

export const SCRIPT_TEMPLATES = {
    basic: { label: 'Basic / Rotate', source: DEFAULT_SCRIPT_TEMPLATE },
    character: { label: 'Character Controller', source: CHARACTER_SCRIPT_TEMPLATE },
    timer: { label: 'Timer Loop', source: `export default {\n    timerId: null,\n    onStart(api) {\n        this.timerId = api.setInterval(() => api.log('Timer tick'), 1000);\n    },\n    onDestroy(api) {\n        if (this.timerId !== null) api.clearInterval(this.timerId);\n    }\n};\n` },
    uiButton: { label: 'UI Button Events', source: `export default {\n    onStart(api) {\n        api.on('ui:clicked', id => {\n            api.log('Clicked UI element:', id);\n        });\n    }\n};\n` },
    collision: { label: 'Collision Events', source: `export default {\n    onCollision(event, api) {\n        api.log('Collision:', event.a, 'with', event.b);\n    }\n};\n` },
    messageReceiver: { label: 'Message Receiver', source: `export default {\n    onStart(api) {\n        api.onMessage('game:event', (payload, info) => {\n            api.log('Message from', info.senderId, payload);\n        });\n    }\n};\n` },
    messageSender: { label: 'Message Sender', source: `export default {\n    onStart(api) {\n        api.broadcast('game:event', { ready: true });\n    }\n};\n` },
    spawner: { label: 'Object Spawner', source: `export default {\n    onStart(api) {\n        const spawned = api.spawnObject('cube', { name: 'Spawned Part', position: [0, 2, 0] });\n        api.log('Spawned:', spawned?.name || 'nothing');\n    }\n};\n` },
    waterSensor: { label: 'Water Sensor', source: `export default {\n    wasInWater: false,\n    onUpdate(dt, api) {\n        const inWater = api.isInWater();\n        if (inWater !== this.wasInWater) api.log(inWater ? 'Entered water' : 'Left water');\n        this.wasInWater = inWater;\n    }\n};\n` },
    visibility: { label: 'Visibility Toggle', source: `export default {\n    visible: true,\n    onUpdate(dt, api) {\n        if (api.input.isKeyPressed('KeyV')) {\n            this.visible = !this.visible;\n            api.setVisible(this.visible);\n        }\n    }\n};\n` },
    clickToMove: { label: 'Click-to-Move Camera', source: `export default {\n    onStart(api) {\n        api.camera.setClickToMove(true);\n    },\n    onDestroy(api) {\n        api.camera.setClickToMove(false);\n    }\n};\n` }
};

export class ScriptManager {
    constructor(logger = null) {
        this.logger = logger;
        this.loader = new ScriptLoader();
        this.scripts = new Map(); // scriptId -> { id, name, source, updatedAt }
        this.instances = []; // active runtime script instances
        this.instancesByEntity = new Map();
        this._generation = 0;
        this.messageBus = new ScriptMessageBus(logger);
    }

    createScript(name = 'NewScript.js', source = DEFAULT_SCRIPT_TEMPLATE) {
        const cleanName = name.endsWith('.js') ? name : `${name}.js`;
        const script = {
            id: generateId('scr'),
            name: cleanName,
            source,
            updatedAt: Date.now()
        };
        this.scripts.set(script.id, script);
        return script;
    }

    updateScript(id, source, name = null) {
        const script = this.scripts.get(id);
        if (!script) return null;
        script.source = source;
        if (name) script.name = name.endsWith('.js') ? name : `${name}.js`;
        script.updatedAt = Date.now();
        return script;
    }

    deleteScript(id) {
        return this.scripts.delete(id);
    }

    getScript(id) {
        return this.scripts.get(id) || null;
    }

    getAllScripts() {
        return Array.from(this.scripts.values());
    }

    loadScripts(scriptArray = []) {
        this.scripts.clear();
        for (const s of scriptArray) {
            if (s && s.id) {
                this.scripts.set(s.id, {
                    id: s.id,
                    name: s.name || 'script.js',
                    source: s.source || DEFAULT_SCRIPT_TEMPLATE,
                    updatedAt: s.updatedAt || Date.now()
                });
            }
        }
    }

    serialize() {
        return this.getAllScripts();
    }

    async startAll(entities, contextFactoryDeps) {
        this.stopAll();
        const generation = this._generation;
        const tasks = [];
        for (const entity of entities) {
            for (const scriptId of entity.scripts || []) {
                const script = this.scripts.get(scriptId);
                if (script) tasks.push({ entity, script });
            }
        }

        // Module parsing/imports can happen concurrently, but onStart stays in scene order
        // so scripts retain deterministic initialization semantics.
        const loaded = new Array(tasks.length);
        let cursor = 0;
        const loadWorker = async () => {
            while (generation === this._generation) {
                const index = cursor++;
                if (index >= tasks.length) return;
                const { script } = tasks[index];
                try {
                    loaded[index] = { hooks: await this.loader.loadModuleFromSource(script.source, script.name) };
                } catch (error) {
                    loaded[index] = { error };
                }
            }
        };
        const workerCount = Math.min(8, tasks.length);
        await Promise.all(Array.from({ length: workerCount }, () => loadWorker()));
        if (generation !== this._generation) return;

        for (let index = 0; index < tasks.length; index++) {
            if (generation !== this._generation) return;
            const { entity, script } = tasks[index];
            const result = loaded[index];
            if (result?.error) {
                this.logger?.error(`Script load/start error (${script.name}): ${result.error.message}`, result.error);
                continue;
            }
            let api = null;
            try {
                api = createScriptContext({
                    entityId: entity.id,
                    ...contextFactoryDeps,
                    messages: this.messageBus
                });
                const runtimeEntry = {
                    entityId: entity.id,
                    scriptId: script.id,
                    name: script.name,
                    hooks: result.hooks,
                    api
                };
                if (result.hooks.onStart) runScriptContext(api, () => result.hooks.onStart(api));
                if (generation !== this._generation) {
                    api._dispose?.();
                    return;
                }
                runtimeEntry.started = true;
                this.instances.push(runtimeEntry);
                if (!this.instancesByEntity.has(entity.id)) this.instancesByEntity.set(entity.id, []);
                this.instancesByEntity.get(entity.id).push(runtimeEntry);
            } catch (error) {
                // A script whose startup failed must not keep ticking or leak subscriptions.
                api?._dispose?.();
                this.logger?.error(`Script load/start error (${script.name}): ${error.message}`, error);
            }
        }
    }

    updateAll(dt) {
        this.messageBus.flush();
        const frameEntries = this.instances;
        const generation = this._generation;
        for (let index = 0; index < frameEntries.length; index++) {
            if (generation !== this._generation) break;
            const entry = frameEntries[index];
            if (!entry.hooks.onUpdate) continue;
            try {
                runScriptContext(entry.api, () => entry.hooks.onUpdate(dt, entry.api));
            } catch (err) {
                this.logger?.error(`Script update error (${entry.name}): ${err.message}`, err);
                // Disable only this hook until the next Play session; a single bad script must not spam logs.
                entry.hooks.onUpdate = null;
            }
        }
    }

    dispatchCollision(event) {
        const generation = this._generation;
        const candidates = [
            ...(this.instancesByEntity.get(event.a) || []),
            ...(event.b === event.a ? [] : this.instancesByEntity.get(event.b) || [])
        ];
        for (const entry of candidates) {
            if (generation !== this._generation) break;
            if (!entry.hooks.onCollision) continue;
            try {
                runScriptContext(entry.api, () => entry.hooks.onCollision(event, entry.api));
            } catch (err) {
                this.logger?.error(`Script collision error (${entry.name}): ${err.message}`, err);
                entry.hooks.onCollision = null;
            }
        }
    }

    stopAll() {
        this._generation++;
        const stopped = this.instances;
        this.instances = [];
        this.instancesByEntity.clear();
        for (const entry of stopped) {
            if (entry.started && entry.hooks.onDestroy) {
                try {
                    runScriptContext(entry.api, () => entry.hooks.onDestroy(entry.api));
                } catch (err) {
                    this.logger?.warn(`Script onDestroy error (${entry.name}): ${err.message}`, err);
                }
            }
            try { entry.api._dispose?.(); }
            catch (err) { this.logger?.warn(`Script cleanup error (${entry.name}): ${err.message}`, err); }
        }
        this.messageBus.clear();
        this.loader.cleanup();
    }
}
