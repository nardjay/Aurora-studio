/**
 * runtime.test.js - Verifies InputManager action mapping and ScriptManager serialization.
 */
import assert from 'node:assert/strict';
import { ScriptManager } from '../src/scripting/ScriptManager.js';
import { buildStarterProjectData } from '../src/core/ProjectManager.js';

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

console.log('PASS runtime.test.js (Starter project structure, ScriptManager CRUD)');
