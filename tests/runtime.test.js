/**
 * runtime.test.js - Verifies InputManager action mapping and ScriptManager serialization.
 */
import assert from 'node:assert/strict';
import { ScriptManager } from '../src/scripting/ScriptManager.js';
import { buildStarterProjectData } from '../src/core/ProjectManager.js';
import { GameRuntime } from '../src/runtime/GameRuntime.js';

const starter = buildStarterProjectData();
assert.ok(starter.scenes.length >= 1, 'Starter project must include a scene');
assert.ok(starter.scenes[0].entities.length >= 4, 'Starter scene must include default objects');
assert.ok(starter.scripts.length >= 1, 'Starter project must include an example script');
assert.deepEqual(starter.scenes[0].settings.starterPlayer, { walkSpeed: 4, sprintSpeed: 7, jumpPower: 6 },
    'StarterPlayer defaults are included for offline character behavior');

const sm = new ScriptManager();
const s1 = sm.createScript('Player.js', 'export default { onStart() {}, onUpdate(dt) {} };');
assert.equal(sm.getAllScripts().length, 1);
sm.updateScript(s1.id, 'export default { onStart() { return 1; } };');
assert.ok(sm.getScript(s1.id).source.includes('return 1'));
assert.equal(sm.serialize().length, 1);
sm.deleteScript(s1.id);
assert.equal(sm.getAllScripts().length, 0);

// A startup failure must roll back the play session and restore editor state.
const editorScene = { id: 'editor-scene', name: 'Main', settings: { gravity: -9.81 }, entities: [] };
let restoredScene = null, inputActive = false, physicsClears = 0;
const runtime = new GameRuntime({
    sceneManager: {
        settings: editorScene.settings,
        serialize: () => editorScene,
        getAllEntities: () => [],
        loadSceneData: scene => { restoredScene = scene; }
    },
    editorCamera: null,
    physics: { clear: () => { physicsClears++; }, onCollision: () => () => {} },
    scriptManager: { startAll: async () => { throw new Error('broken script startup'); }, stopAll() {} },
    audio: { stopAll() {}, pauseAll() {}, resumeAll() {} },
    animationManager: { play() {}, stop() {} },
    input: { setActive: active => { inputActive = active; } },
    events: { emit() {} },
    logger: { info() {}, error() {} }
});
await assert.rejects(runtime.play(), /broken script startup/);
assert.equal(runtime.state, 'stopped');
assert.equal(inputActive, false);
assert.equal(physicsClears, 2, 'physics is cleared before startup and again during rollback');
assert.equal(restoredScene.id, editorScene.id, 'the pre-play editor scene is restored on failure');

console.log('PASS runtime.test.js (project setup, ScriptManager CRUD, runtime rollback)');
