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

// Repeated lifecycle calls are safe: startup and each state transition run once.
let starts = 0, stops = 0, pauses = 0, resumes = 0;
const stableScene = { id: 'stable-scene', name: 'Stable', settings: { gravity: -9.81 }, entities: [] };
const stableRuntime = new GameRuntime({
    sceneManager: {
        settings: stableScene.settings,
        serialize: () => stableScene,
        getAllEntities: () => [],
        loadSceneData() {}
    },
    editorCamera: null,
    physics: { clear() {}, onCollision: () => () => {} },
    scriptManager: {
        async startAll() { starts++; },
        stopAll() { stops++; }
    },
    audio: {
        stopAll() {},
        pauseAll() { pauses++; },
        resumeAll() { resumes++; }
    },
    animationManager: { play() {}, stop() {} },
    input: { setActive() {} },
    events: { emit() {} },
    logger: { info() {}, error() {} }
});
await stableRuntime.play();
await stableRuntime.play();
assert.equal(starts, 1, 'duplicate play does not start scripts twice');
stableRuntime.pause();
stableRuntime.pause();
assert.equal(pauses, 1, 'duplicate pause is ignored');
stableRuntime.resume();
stableRuntime.resume();
assert.equal(resumes, 1, 'duplicate resume is ignored');
stableRuntime.stop();
stableRuntime.stop();
assert.equal(stops, 1, 'duplicate stop only cleans up once');
assert.equal(stableRuntime.state, 'stopped');

// A pause failure rolls back to playing; a stop failure still runs remaining cleanup and restores the scene.
let inputEnabled = false, stoppedAudio = 0, stoppedAnimation = 0, restoredAfterStop = null;
const guardedRuntime = new GameRuntime({
    sceneManager: {
        settings: stableScene.settings,
        serialize: () => stableScene,
        getAllEntities: () => [],
        loadSceneData: scene => { restoredAfterStop = scene; }
    },
    editorCamera: null,
    physics: { clear() {}, onCollision: () => () => {} },
    scriptManager: { async startAll() {}, stopAll() { throw new Error('script cleanup failed'); } },
    audio: {
        pauseAll() { throw new Error('audio pause failed'); },
        resumeAll() {},
        stopAll() { stoppedAudio++; }
    },
    animationManager: { play() {}, stop() { stoppedAnimation++; } },
    input: { setActive: active => { inputEnabled = active; } },
    events: { emit() {} },
    logger: { info() {}, error() {} }
});
guardedRuntime.state = 'playing';
assert.throws(() => guardedRuntime.pause(), /audio pause failed/);
assert.equal(guardedRuntime.state, 'playing', 'failed pause leaves the runtime playing');
assert.equal(inputEnabled, true, 'failed pause restores active input');
guardedRuntime._editorSnapshot = JSON.stringify(stableScene);
assert.throws(() => guardedRuntime.stop(), /script cleanup failed/);
assert.equal(guardedRuntime.state, 'stopped');
assert.equal(stoppedAudio, 1, 'audio cleanup runs despite script cleanup failure');
assert.equal(stoppedAnimation, 1, 'animation cleanup runs despite script cleanup failure');
assert.equal(restoredAfterStop.id, stableScene.id, 'stop restores the editor scene after subsystem failures');
guardedRuntime.stop();
assert.equal(stoppedAudio, 1, 'a second stop is harmless after failed cleanup');

console.log('PASS runtime.test.js (rollback, lifecycle guards, and cleanup error handling)');
