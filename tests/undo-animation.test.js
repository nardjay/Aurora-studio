import assert from 'node:assert/strict';
import { Engine } from '../src/core/Engine.js';

const harness = Object.create(Engine.prototype);
let restoredScene = null;
let restoredAnimations = null;
harness.sceneManager = { loadSceneData: scene => { restoredScene = scene; } };
harness.animationManager = { load: data => { restoredAnimations = data; } };
const scene = { id: 'scene-a', entities: [] };
const animations = { activeClipId: 'clip-a', clips: [{ id: 'clip-a', name: 'Run', duration: 2, loop: true, tracks: [] }] };
harness._restoreUndoSnapshot(JSON.stringify({ scene, animations }));
assert.deepEqual(restoredScene, scene);
assert.deepEqual(restoredAnimations, animations);

const legacyScene = { id: 'legacy-scene', entities: [] };
harness._restoreUndoSnapshot(JSON.stringify(legacyScene));
assert.deepEqual(restoredScene, legacyScene, 'older scene-only history snapshots remain restorable');
assert.deepEqual(restoredAnimations, animations, 'legacy scene-only snapshots leave animation state intact');
console.log('PASS undo-animation.test.js');
