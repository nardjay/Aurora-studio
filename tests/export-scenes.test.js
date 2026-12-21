import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { ExportManager } from '../src/storage/ExportManager.js';
import { readZip } from '../src/storage/ZipUtil.js';
import { ProjectManager } from '../src/core/ProjectManager.js';
import { parseSceneJson } from '../src/editor/SceneTools.js';

const scene = { id: 's1', name: 'Same', settings: {}, entities: [] };
const scene2 = { ...scene, id: 's2', entities: [{ id: 'e1', type: 'cube', parentId: null }] };
const project = { id: 'p1', name: 'Test', activeSceneId: 's2', scenes: [scene, scene2],
    scripts: [{ id: 'a', name: 'Same.js', source: 'export default {};' },
        { id: 'b', name: 'Same.js', source: 'export default { onStart() {} };' }], animations: { clips: [] } };
const assets = [{ id: 'asset1', name: 'sample.bin', type: 'other', data: new Uint8Array([1,2,3]).buffer }];
const exporter = new ExportManager(null);
const archive = await exporter.buildProjectZip(project, assets);
const imported = await exporter.importProjectZip(archive);
assert.deepEqual(imported.project.scenes.map(s => s.id), ['s1','s2']);
assert.equal(imported.project.activeSceneId, 's2');
assert.deepEqual(imported.project.scripts.map(s => s.source), project.scripts.map(s => s.source));
assert.deepEqual([...new Uint8Array(imported.assets[0].data)], [1,2,3]);
assert.notEqual(imported.project.id, project.id);

const originalFetch = globalThis.fetch;
globalThis.fetch = async path => {
    const bytes = await readFile(new URL(path, new URL('../', import.meta.url)));
    return new Response(bytes);
};
try {
    const game = await exporter.buildStandaloneGameZip(project, scene2, assets);
    const files = await readZip(game);
    for (const path of ['index.html','runtime.js','game-data.json','vendor/three.module.min.js',
        'runtime/PlayCameraController.js','ui-layout.js','physics/PhysicsWorld.js','serve.py']) assert.ok(files.has(path), path);
    const decode = bytes => new TextDecoder().decode(bytes);
    const check = spawnSync(process.execPath, ['--input-type=module','--check'], { input: decode(files.get('runtime.js')), encoding: 'utf8' });
    assert.equal(check.status, 0, check.stderr);
    assert.ok(decode(files.get('serve.py')).includes('\nfrom pathlib'));
    assert.ok(decode(files.get('runtime/PlayCameraController.js')).includes('../vendor/three.module.min.js'));
    assert.equal(JSON.parse(decode(files.get('game-data.json'))).scene.id, 's2');
} finally { globalThis.fetch = originalFetch; }

assert.throws(() => parseSceneJson('{"entities":[{"id":"a","type":"cube","parentId":"a"}]}'), /Circular/);
assert.throws(() => parseSceneJson('{"entities":[{"id":"a","type":"cube","parentId":"b"}]}'), /Missing/);
assert.equal(parseSceneJson(JSON.stringify(scene2)).id, 's2');

let loaded = { ...scene, entities: [{ id: 'unsaved', type: 'cube' }] };
const manager = new ProjectManager(null, {
    serialize: () => structuredClone(loaded),
    loadSceneData: data => { loaded = structuredClone(data); }
}, null, null, { emit() {} }, null);
manager.currentProject = { activeSceneId: 's1', scenes: [structuredClone(scene)] };
manager.createScene('New');
assert.equal(manager.currentProject.scenes[0].entities[0].id, 'unsaved');
manager.switchScene('s1');
assert.equal(loaded.entities[0].id, 'unsaved');
console.log('PASS export-scenes.test.js');
