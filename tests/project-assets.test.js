import assert from 'node:assert/strict';
import { ProjectManager } from '../src/core/ProjectManager.js';
import { ProjectStorage } from '../src/storage/ProjectStorage.js';

const original = {
    id: 'project-original', name: 'Asset project', activeSceneId: 'scene',
    scenes: [{ id: 'scene', name: 'Scene', entities: [{ id: 'model', type: 'model', modelAssetId: 'asset-original',
        material: { mapAssetId: 'asset-original' }, audio: { assetId: 'asset-original' } }] }],
    scripts: [], animations: { clips: [] }
};
const projects = new Map([[original.id, structuredClone(original)]]);
const assets = new Map([['asset-original', { id: 'asset-original', projectId: original.id,
    name: 'model.glb', type: 'model', data: new Uint8Array([4, 5, 6]).buffer }]]);
const storage = {
    getProject: async id => projects.get(id) || null,
    saveProject: async value => { projects.set(value.id, structuredClone(value)); },
    listProjectAssets: async projectId => [...assets.values()].filter(asset => asset.projectId === projectId),
    saveAsset: async asset => { assets.set(asset.id, asset); }
};
const manager = new ProjectManager(storage, null, null, null, { emit() {} }, null);
const copy = await manager.duplicateProject(original.id);
const clonedAssets = [...assets.values()].filter(asset => asset.projectId === copy.id);
assert.equal(clonedAssets.length, 1);
assert.notEqual(clonedAssets[0].id, 'asset-original');
assert.equal(assets.get('asset-original').projectId, original.id, 'original asset must remain owned by source project');
assert.equal(copy.scenes[0].entities[0].modelAssetId, clonedAssets[0].id);
assert.equal(copy.scenes[0].entities[0].material.mapAssetId, clonedAssets[0].id);
assert.equal(copy.scenes[0].entities[0].audio.assetId, clonedAssets[0].id);

// A failed IndexedDB write should migrate readable records before using memory.
const fallback = new ProjectStorage({ warn() {} });
fallback._memoryMode = false;
const persistedProject = { id: 'persisted', name: 'Keep me', updatedAt: 1 };
const persistedAsset = { id: 'persisted-asset', projectId: 'persisted', name: 'keep.bin' };
fallback.db = {
    put: async () => { throw new Error('quota exceeded'); },
    getAll: async store => store === 'projects' ? [persistedProject] : store === 'assets' ? [persistedAsset] : [],
    get: async () => { throw new Error('quota exceeded'); }
};
await fallback.saveProject({ id: 'new', name: 'New project' });
assert.equal(fallback._memoryMode, true);
assert.deepEqual((await fallback.listProjects()).map(project => project.id).sort(), ['new', 'persisted']);
assert.equal((await fallback.listProjectAssets('persisted'))[0].id, 'persisted-asset');
await fallback.saveAsset({ id: 'new-asset', projectId: 'new', name: 'new.bin' });
assert.equal((await fallback.listProjectAssets('new'))[0].id, 'new-asset');
console.log('PASS project-assets.test.js');
