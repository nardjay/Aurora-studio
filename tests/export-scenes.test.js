import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { ExportManager } from '../src/storage/ExportManager.js';
import { createZip, readZip } from '../src/storage/ZipUtil.js';
import { ProjectManager } from '../src/core/ProjectManager.js';
import { parseSceneJson } from '../src/editor/SceneTools.js';

const scene = { id: 's1', name: 'Same', settings: {}, entities: [] };
const scene2 = { ...scene, id: 's2', entities: [{ id: 'e1', type: 'model', parentId: null,
    modelAssetId: 'asset1', material: { mapAssetId: 'asset1', normalMapAssetId: null },
    audio: { assetId: 'asset1' } }] };
const project = { id: 'p1', name: 'Test', activeSceneId: 's2', scenes: [scene, scene2],
    scripts: [{ id: 'a', name: 'Same.js', source: 'export default {};' },
        { id: 'b', name: 'Same.js', source: 'export default { onStart() {} };' }], animations: { clips: [] },
    customToolboxModels: [{ id: 'custom1', name: 'Saved Crate', trees: [{ entity: { type: 'cube', name: 'Box' }, children: [] }], scripts: [],
        assets: [{ id: 'model-texture', name: 'texture.png', type: 'texture', mimeType: 'image/png', data: new Uint8Array([9,8,7]).buffer }] }] };
const assets = [{ id: 'asset1', name: 'sample.bin', type: 'other', data: new Uint8Array([1,2,3]).buffer }];
const exporter = new ExportManager(null);
const archive = await exporter.buildProjectZip(project, assets);
const imported = await exporter.importProjectZip(archive);
assert.deepEqual(imported.project.scenes.map(s => s.id), ['s1','s2']);
assert.equal(imported.project.activeSceneId, 's2');
assert.deepEqual(imported.project.scripts.map(s => s.source), project.scripts.map(s => s.source));
assert.deepEqual([...new Uint8Array(imported.assets[0].data)], [1,2,3]);
assert.notEqual(imported.project.id, project.id);
assert.notEqual(imported.assets[0].id, 'asset1');
assert.equal(imported.project.scenes[1].entities[0].modelAssetId, imported.assets[0].id);
assert.equal(imported.project.scenes[1].entities[0].material.mapAssetId, imported.assets[0].id);
assert.equal(imported.project.scenes[1].entities[0].audio.assetId, imported.assets[0].id);
assert.equal(imported.project.customToolboxModels[0].name, 'Saved Crate');
assert.deepEqual([...new Uint8Array(imported.project.customToolboxModels[0].assets[0].data)], [9,8,7]);
await assert.rejects(exporter.importProjectZip(createZip([{ path: 'project.json', data: '{}' }])), /Unsupported ZIP archive/);

const originalFetch = globalThis.fetch;
globalThis.fetch = async path => {
    const bytes = await readFile(new URL(path, new URL('../', import.meta.url)));
    return new Response(bytes);
};
try {
    const networkScript = { ...project, scripts: [{ id: 'net', name: 'Online.js', source: 'export default { onStart() { fetch("https://example.invalid"); } };' }] };
    await assert.rejects(exporter.buildStandaloneGameZip(networkScript, {
        ...scene2, entities: [{ ...scene2.entities[0], scripts: ['net'] }]
    }, assets), /fetch\(\).*not allowed/);
    const waterEntity = { id: 'pond', type: 'water', name: 'Pond', parentId: null, position: [0, 0.25, 0], rotation: [-90, 0, 0], scale: [12, 12, 1], water: { color: '#2589a8', density: 1, buoyancy: 1.35, drag: 1.6 } };
    const game = await exporter.buildStandaloneGameZip({ ...project, name: '<script>alert(1)</script>' }, {
        ...scene2, entities: [...scene2.entities, waterEntity]
    }, assets);
    const files = await readZip(game);
    for (const path of ['index.html','runtime.js','game-data.json','vendor/three.module.min.js',
        'runtime/PlayCameraController.js','runtime/Water.js','ui-layout.js','physics/PhysicsWorld.js','serve.py']) assert.ok(files.has(path), path);
    const decode = bytes => new TextDecoder().decode(bytes);
    const check = spawnSync(process.execPath, ['--input-type=module','--check'], { input: decode(files.get('runtime.js')), encoding: 'utf8' });
    assert.equal(check.status, 0, check.stderr);
    assert.ok(decode(files.get('serve.py')).includes('\nfrom pathlib'));
    assert.ok(decode(files.get('README.txt')).includes('does not require an internet connection'));
    assert.ok(decode(files.get('runtime.js')).includes('setVisible:'));
    assert.ok(decode(files.get('runtime.js')).includes('getScale:'));
    assert.ok(decode(files.get('runtime.js')).includes('starterPlayer: Object.freeze'));
    assert.ok(decode(files.get('runtime.js')).includes('function setScaleAnchored'));
    assert.ok(decode(files.get('runtime/PlayCameraController.js')).includes('../vendor/three.module.min.js'));
    assert.ok(decode(files.get('runtime/Water.js')).includes('../vendor/three.module.min.js'));
    assert.ok(decode(files.get('runtime.js')).includes('createWaterMaterial'));
    assert.ok(decode(files.get('runtime.js')).includes('physics.setWaterSurfaces'));
    assert.ok(decode(files.get('runtime.js')).includes('getWaterContacts'));
    assert.ok(decode(files.get('runtime.js')).includes('qualityPresets'));
    assert.ok(decode(files.get('runtime.js')).includes('qualitySettings.pixelRatioCap'));
    assert.equal(JSON.parse(decode(files.get('game-data.json'))).scene.entities.at(-1).type, 'water');
    assert.equal(JSON.parse(decode(files.get('game-data.json'))).scene.id, 's2');
    const exportedHtml = decode(files.get('index.html'));
    assert.ok(exportedHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!exportedHtml.includes('<title><script>'));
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
