/**
 * ScriptManager.js - Stores project scripts and executes entity lifecycle hooks at runtime.
 */

import { ScriptLoader } from './ScriptLoader.js?v=ui20';
import { createScriptContext } from './ScriptAPI.js?v=collision-toggle1';
import { ScriptMessageBus } from './ScriptMessageBus.js?v=1';
import { generateId } from '../utils/Helpers.js';

export const DEFAULT_SCRIPT_TEMPLATE = `// Aurora 3D Script (ES Module)
// Lifecycle: onStart(api), onUpdate(dt, api), onDestroy(api), onCollision(event, api)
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

export class ScriptManager {
    constructor(logger = null) {
        this.logger = logger;
        this.loader = new ScriptLoader();
        this.scripts = new Map(); // scriptId -> { id, name, source, updatedAt }
        this.instances = []; // active runtime script instances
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
        for (const entity of entities) {
            if (!entity.scripts || entity.scripts.length === 0) continue;
            for (const scriptId of entity.scripts) {
                const script = this.scripts.get(scriptId);
                if (!script) continue;
                let api = null;
                try {
                    const hooks = await this.loader.loadModuleFromSource(script.source, script.name);
                    api = createScriptContext({
                        entityId: entity.id,
                        ...contextFactoryDeps,
                        messages: this.messageBus
                    });
                    const runtimeEntry = {
                        entityId: entity.id,
                        scriptId: script.id,
                        name: script.name,
                        hooks,
                        api
                    };
                    if (hooks.onStart) hooks.onStart(api);
                    runtimeEntry.started = true;
                    this.instances.push(runtimeEntry);
                } catch (err) {
                    // A script whose startup failed must not keep ticking or leak subscriptions.
                    api?._dispose?.();
                    this.logger?.error(`Script load/start error (${script.name}): ${err.message}`, err);
                }
            }
        }
    }

    updateAll(dt) {
        this.messageBus.flush();
        const frameEntries = [...this.instances];
        for (const entry of frameEntries) {
            if (!this.instances.includes(entry) || !entry.hooks.onUpdate) continue;
            try {
                entry.hooks.onUpdate(dt, entry.api);
            } catch (err) {
                this.logger?.error(`Script update error (${entry.name}): ${err.message}`, err);
                // Disable only this hook until the next Play session; a single bad script must not spam logs.
                entry.hooks.onUpdate = null;
            }
        }
    }

    dispatchCollision(event) {
        for (const entry of [...this.instances]) {
            if (!entry.hooks.onCollision) continue;
            if (entry.entityId !== event.a && entry.entityId !== event.b) continue;
            try {
                entry.hooks.onCollision(event, entry.api);
            } catch (err) {
                this.logger?.error(`Script collision error (${entry.name}): ${err.message}`, err);
                entry.hooks.onCollision = null;
            }
        }
    }

    stopAll() {
        const stopped = this.instances;
        this.instances = [];
        for (const entry of stopped) {
            if (entry.started && entry.hooks.onDestroy) {
                try {
                    entry.hooks.onDestroy(entry.api);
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
