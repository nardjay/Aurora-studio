import { buildPrismRunProject } from './PrismRunProject.js';
import { buildWorkshopTycoonProject } from './WorkshopTycoonProject.js';
/**
 * ProjectManager.js - Manages local projects, scenes, scripts, and assets via ProjectStorage.
 */

import { generateId, deepClone, remapProjectAssetReferences } from '../utils/Helpers.js';
import { createEmptyScene } from './SceneManager.js?v=scale-no-move2';
import { DEFAULT_SCRIPT_TEMPLATE } from '../scripting/ScriptManager.js?v=ui23';

/** Normalize a folder path to '/a/b' form ('/' for root, no trailing slash). */
function normalizeFolderPath(folder) {
    const parts = String(folder || '').split('/').map((s) => s.trim()).filter(Boolean);
    return '/' + parts.join('/');
}

export function buildStarterProjectData() {
    const spinScript = {
        id: generateId('scr'),
        name: 'SpinObject.js',
        source: DEFAULT_SCRIPT_TEMPLATE,
        updatedAt: Date.now()
    };

    const scene = createEmptyScene('Main Scene');
    scene.entities = [
        {
            id: generateId('ent'),
            name: 'Sun Light',
            type: 'directionalLight',
            parentId: null,
            visible: true,
            locked: false,
            position: [8, 12, 6],
            rotation: [-45, 30, 0],
            scale: [1, 1, 1],
            castShadow: true,
            receiveShadow: false,
            material: null,
            light: { color: '#fff4df', intensity: 2.0, distance: 40, angle: 0.6, penumbra: 0.3, castShadow: true },
            camera: null,
            physics: { enabled: false, type: 'static', mass: 1, useGravity: false, friction: 0.5, restitution: 0.3, collider: { shape: 'box', isTrigger: false, offset: [0, 0, 0], size: [1, 1, 1], radius: 0.5, height: 1 } },
            audio: { enabled: false, assetId: null, volume: 0.8, loop: false, spatial: false, playOnStart: false },
            scripts: []
        },
        {
            id: generateId('ent'),
            name: 'Ground',
            type: 'plane',
            parentId: null,
            visible: true,
            locked: false,
            position: [0, 0, 0],
            rotation: [-90, 0, 0],
            scale: [20, 20, 1],
            castShadow: false,
            receiveShadow: true,
            material: { color: '#2b3240', metalness: 0.05, roughness: 0.85, opacity: 1, transparent: false, emissive: '#000000', emissiveIntensity: 0, wireframe: false, side: 'double' },
            light: null,
            camera: null,
            physics: { enabled: true, type: 'static', mass: 1, useGravity: false, friction: 0.7, restitution: 0.2, collider: { shape: 'box', isTrigger: false, offset: [0, -0.5, 0], size: [1, 1, 1], radius: 0.5, height: 1 } },
            audio: { enabled: false, assetId: null, volume: 0.8, loop: false, spatial: false, playOnStart: false },
            scripts: []
        },
        {
            id: generateId('ent'),
            name: 'Hero Cube',
            type: 'cube',
            parentId: null,
            visible: true,
            locked: false,
            position: [0, 1.5, 0],
            rotation: [0, 25, 0],
            scale: [1.2, 1.2, 1.2],
            castShadow: true,
            receiveShadow: true,
            material: { color: '#4f86f7', metalness: 0.35, roughness: 0.35, opacity: 1, transparent: false, emissive: '#0d1b3e', emissiveIntensity: 0.3, wireframe: false, side: 'front' },
            light: null,
            camera: null,
            physics: { enabled: true, type: 'dynamic', mass: 1.5, useGravity: true, friction: 0.5, restitution: 0.45, collider: { shape: 'box', isTrigger: false, offset: [0, 0, 0], size: [1, 1, 1], radius: 0.5, height: 1 } },
            audio: { enabled: false, assetId: null, volume: 0.8, loop: false, spatial: false, playOnStart: false },
            scripts: [spinScript.id]
        },
        {
            id: generateId('ent'),
            name: 'Chrome Sphere',
            type: 'sphere',
            parentId: null,
            visible: true,
            locked: false,
            position: [2.6, 3.2, -1.0],
            rotation: [0, 0, 0],
            scale: [1.1, 1.1, 1.1],
            castShadow: true,
            receiveShadow: true,
            material: { color: '#f59e0b', metalness: 0.85, roughness: 0.18, opacity: 1, transparent: false, emissive: '#000000', emissiveIntensity: 0, wireframe: false, side: 'front' },
            light: null,
            camera: null,
            physics: { enabled: true, type: 'dynamic', mass: 1.0, useGravity: true, friction: 0.3, restitution: 0.72, collider: { shape: 'sphere', isTrigger: false, offset: [0, 0, 0], size: [1, 1, 1], radius: 0.5, height: 1 } },
            audio: { enabled: false, assetId: null, volume: 0.8, loop: false, spatial: false, playOnStart: false },
            scripts: []
        },
        {
            id: generateId('ent'),
            name: 'Accent Torus',
            type: 'torus',
            parentId: null,
            visible: true,
            locked: false,
            position: [-2.6, 1.4, -0.8],
            rotation: [20, 40, 0],
            scale: [1.2, 1.2, 1.2],
            castShadow: true,
            receiveShadow: true,
            material: { color: '#22c55e', metalness: 0.25, roughness: 0.4, opacity: 1, transparent: false, emissive: '#052e16', emissiveIntensity: 0.35, wireframe: false, side: 'front' },
            light: null,
            camera: null,
            physics: { enabled: false, type: 'static', mass: 1, useGravity: false, friction: 0.5, restitution: 0.3, collider: { shape: 'box', isTrigger: false, offset: [0, 0, 0], size: [1, 1, 1], radius: 0.5, height: 1 } },
            audio: { enabled: false, assetId: null, volume: 0.8, loop: false, spatial: false, playOnStart: false },
            scripts: [spinScript.id]
        }
    ];

    return {
        id: generateId('proj'),
        name: 'Starter 3D Project',
        activeSceneId: scene.id,
        scenes: [scene],
        scripts: [spinScript],
        animations: { activeClipId: null, clips: [] },
        createdAt: Date.now(),
        updatedAt: Date.now()
    };
}

export class ProjectManager {
    constructor(storage, sceneManager, scriptManager, animationManager, events, logger) {
        this.storage = storage;
        this.sceneManager = sceneManager;
        this.scriptManager = scriptManager;
        this.animationManager = animationManager;
        this.events = events;
        this.logger = logger;

        this.currentProject = null;
        this.assets = []; // metadata + ArrayBuffer
    }

    async initialize() {
        const lastId = await this.storage.getLastProjectId();
        let project = lastId ? await this.storage.getProject(lastId) : null;
        if (!project) {
            const all = await this.storage.listProjects();
            project = all[0] || null;
        }
        if (!project) {
            project = buildStarterProjectData();
            await this.storage.saveProject(project);
        }
        await this.openProject(project.id);
        return this.currentProject;
    }

    async listProjects() {
        return this.storage.listProjects();
    }

    async createPrismRunProject() {
        const project = buildPrismRunProject();
        await this.storage.saveProject(project);
        await this.openProject(project.id);
        return project;
    }

    async createWorkshopTycoonProject() {
        const project = buildWorkshopTycoonProject();
        await this.storage.saveProject(project);
        await this.openProject(project.id);
        return project;
    }

    async createProject(name = 'Untitled Project') {
        const scene = createEmptyScene('Main Scene');
        scene.entities.push({
            id: generateId('ent'),
            name: 'Directional Light',
            type: 'directionalLight',
            parentId: null,
            visible: true,
            locked: false,
            position: [6, 10, 5],
            rotation: [-45, 30, 0],
            scale: [1, 1, 1],
            castShadow: true,
            receiveShadow: false,
            material: null,
            light: { color: '#ffffff', intensity: 1.8, distance: 35, angle: 0.6, penumbra: 0.3, castShadow: true },
            camera: null,
            physics: { enabled: false, type: 'static', mass: 1, useGravity: false, friction: 0.5, restitution: 0.3, collider: { shape: 'box', isTrigger: false, offset: [0, 0, 0], size: [1, 1, 1], radius: 0.5, height: 1 } },
            audio: { enabled: false, assetId: null, volume: 0.8, loop: false, spatial: false, playOnStart: false },
            scripts: []
        });
        const project = {
            id: generateId('proj'),
            name,
            activeSceneId: scene.id,
            scenes: [scene],
            scripts: [],
            animations: { activeClipId: null, clips: [] },
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        await this.storage.saveProject(project);
        await this.openProject(project.id);
        return project;
    }

    async openProject(projectId) {
        const project = await this.storage.getProject(projectId);
        if (!project) throw new Error(`Project not found: ${projectId}`);
        this.currentProject = project;
        this.assets = await this.storage.listProjectAssets(project.id);
        this.scriptManager.loadScripts(project.scripts || []);
        this.animationManager.load(project.animations || null);

        const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) || project.scenes[0] || createEmptyScene('Main Scene');
        project.activeSceneId = activeScene.id;
        this.sceneManager.loadSceneData(activeScene);
        await this.storage.setLastProjectId(project.id);
        this.events.emit('project:changed', project);
        this.events.emit('assets:changed', this.assets);
        this.logger?.info(`Opened project "${project.name}" (${activeScene.name})`);
        return project;
    }

    async saveCurrentProject() {
        if (!this.currentProject) return null;
        const serializedScene = this.sceneManager.serialize();
        const idx = this.currentProject.scenes.findIndex((s) => s.id === serializedScene.id);
        if (idx >= 0) {
            this.currentProject.scenes[idx] = serializedScene;
        } else {
            this.currentProject.scenes.push(serializedScene);
        }
        this.currentProject.activeSceneId = serializedScene.id;
        this.currentProject.scripts = this.scriptManager.serialize();
        this.currentProject.animations = this.animationManager.serialize();
        this.currentProject.updatedAt = Date.now();
        await this.storage.saveProject(this.currentProject);
        await this.storage.setLastProjectId(this.currentProject.id);
        this.events.emit('project:saved', this.currentProject);
        return this.currentProject;
    }

    async renameProject(projectId, newName) {
        const project = await this.storage.getProject(projectId);
        if (!project) return null;
        project.name = String(newName).trim() || project.name;
        await this.storage.saveProject(project);
        if (this.currentProject?.id === projectId) {
            this.currentProject.name = project.name;
            this.events.emit('project:changed', this.currentProject);
        }
        return project;
    }

    async duplicateProject(projectId) {
        const src = await this.storage.getProject(projectId);
        if (!src) return null;
        const copy = deepClone(src);
        copy.id = generateId('proj');
        copy.name = `${src.name} Copy`;
        copy.createdAt = Date.now();
        copy.updatedAt = Date.now();
        const srcAssets = await this.storage.listProjectAssets(projectId);
        const assetIds = new Map(srcAssets.map((asset) => [asset.id, generateId('ast')]));
        remapProjectAssetReferences(copy, assetIds);
        await this.storage.saveProject(copy);
        for (const asset of srcAssets) {
            await this.storage.saveAsset({
                ...asset,
                id: assetIds.get(asset.id),
                projectId: copy.id
            });
        }
        return copy;
    }

    async deleteProject(projectId) {
        await this.storage.deleteProject(projectId);
        if (this.currentProject?.id === projectId) {
            const remaining = await this.storage.listProjects();
            if (remaining.length > 0) {
                await this.openProject(remaining[0].id);
            } else {
                const starter = buildStarterProjectData();
                await this.storage.saveProject(starter);
                await this.openProject(starter.id);
            }
        }
    }

    // Scene management within current project
    createScene(name = 'New Scene') {
        const scene = createEmptyScene(String(name).trim() || 'New Scene');
        this.currentProject.scenes.push(scene);
        this.switchScene(scene.id);
        return scene;
    }

    switchScene(sceneId) {
        // Persist current scene first
        const current = this.sceneManager.serialize();
        const curIdx = this.currentProject.scenes.findIndex((s) => s.id === current.id);
        if (curIdx >= 0) this.currentProject.scenes[curIdx] = current;

        const target = this.currentProject.scenes.find((s) => s.id === sceneId);
        if (!target) return null;
        this.currentProject.activeSceneId = target.id;
        this.sceneManager.loadSceneData(target);
        this.events.emit('project:changed', this.currentProject);
        return target;
    }

    duplicateActiveScene() {
        const current = this.sceneManager.serialize();
        const copy = deepClone(current);
        copy.id = generateId('scn');
        copy.name = `${current.name} Copy`;
        this.currentProject.scenes.push(copy);
        this.switchScene(copy.id);
        return copy;
    }

    renameActiveScene(newName) {
        const clean = String(newName).trim();
        if (!clean) return;
        this.sceneManager.sceneName = clean;
        const target = this.currentProject.scenes.find((s) => s.id === this.sceneManager.sceneId);
        if (target) target.name = clean;
        this.events.emit('project:changed', this.currentProject);
    }

    deleteScene(sceneId) {
        if (this.currentProject.scenes.length <= 1) {
            this.logger?.warn('Cannot delete the only scene in a project.');
            return false;
        }
        this.currentProject.scenes = this.currentProject.scenes.filter((s) => s.id !== sceneId);
        if (this.currentProject.activeSceneId === sceneId) {
            const next = this.currentProject.scenes[0];
            this.currentProject.activeSceneId = next.id;
            this.sceneManager.loadSceneData(next);
        }
        this.events.emit('project:changed', this.currentProject);
        return true;
    }

    // Asset storage
    async addAsset({ name, type, folder = '/', mimeType = 'application/octet-stream', data }) {
        const asset = {
            id: generateId('ast'),
            projectId: this.currentProject.id,
            name,
            type, // 'model' | 'texture' | 'audio' | 'other'
            folder: normalizeFolderPath(folder),
            mimeType,
            size: data?.byteLength || 0,
            data,
            createdAt: Date.now()
        };
        await this.storage.saveAsset(asset);
        this.assets.push(asset);
        this.events.emit('assets:changed', this.assets);
        return asset;
    }

    async renameAsset(assetId, newName) {
        const asset = this.assets.find((a) => a.id === assetId);
        if (!asset) return null;
        asset.name = String(newName).trim() || asset.name;
        await this.storage.saveAsset(asset);
        this.events.emit('assets:changed', this.assets);
        return asset;
    }

    async deleteAsset(assetId) {
        this.assets = this.assets.filter((a) => a.id !== assetId);
        await this.storage.deleteAsset(assetId);
        this.events.emit('assets:changed', this.assets);
    }

    getAsset(assetId) {
        return this.assets.find((a) => a.id === assetId) || null;
    }

    // Folder management — folders live in asset metadata; empty folders persist
    // on the project record (project.assetFolders) so they survive reloads.
    getAssetFolders() {
        const set = new Set(this.currentProject?.assetFolders || []);
        for (const a of this.assets) {
            const f = normalizeFolderPath(a.folder);
            if (f === '/') continue;
            const parts = f.split('/').filter(Boolean);
            let acc = '';
            for (const p of parts) {
                acc += '/' + p;
                set.add(acc);
            }
        }
        return [...set].sort();
    }

    async createAssetFolder(path) {
        const clean = normalizeFolderPath(path);
        if (clean === '/' || !this.currentProject) return null;
        const list = new Set(this.currentProject.assetFolders || []);
        if (!list.has(clean)) {
            list.add(clean);
            this.currentProject.assetFolders = [...list].sort();
            await this.storage.saveProject(this.currentProject);
        }
        this.events.emit('assets:changed', this.assets);
        return clean;
    }

    async renameAssetFolder(oldPath, newPath) {
        const from = normalizeFolderPath(oldPath);
        const to = normalizeFolderPath(newPath);
        if (from === '/' || to === '/' || from === to) return null;
        const prefix = from + '/';
        for (const a of this.assets) {
            const f = normalizeFolderPath(a.folder);
            let next = null;
            if (f === from) next = to;
            else if (f.startsWith(prefix)) next = normalizeFolderPath(to + '/' + f.slice(prefix.length));
            if (!next) continue;
            a.folder = next;
            await this.storage.saveAsset(a);
        }
        const nextFolders = new Set();
        for (const p of this.currentProject.assetFolders || []) {
            if (p === from) nextFolders.add(to);
            else if (p.startsWith(prefix)) nextFolders.add(normalizeFolderPath(to + '/' + p.slice(prefix.length)));
            else nextFolders.add(p);
        }
        this.currentProject.assetFolders = [...nextFolders].sort();
        await this.storage.saveProject(this.currentProject);
        this.events.emit('assets:changed', this.assets);
        return to;
    }

    async deleteAssetFolder(path) {
        const target = normalizeFolderPath(path);
        if (target === '/' || !this.currentProject) return null;
        const parent = target.split('/').slice(0, -1).join('/') || '/';
        const prefix = target + '/';
        for (const a of this.assets) {
            const f = normalizeFolderPath(a.folder);
            let next = null;
            if (f === target) next = parent;
            else if (f.startsWith(prefix)) next = normalizeFolderPath(parent + '/' + f.slice(prefix.length));
            if (!next) continue;
            a.folder = next;
            await this.storage.saveAsset(a);
        }
        this.currentProject.assetFolders = (this.currentProject.assetFolders || [])
            .filter((p) => p !== target && !p.startsWith(prefix));
        await this.storage.saveProject(this.currentProject);
        this.events.emit('assets:changed', this.assets);
        return parent;
    }

    async moveAsset(assetId, folder) {
        const asset = this.assets.find((a) => a.id === assetId);
        if (!asset) return null;
        asset.folder = normalizeFolderPath(folder);
        await this.storage.saveAsset(asset);
        this.events.emit('assets:changed', this.assets);
        return asset;
    }

    async importProjectData(project, assets = []) {
        await this.storage.saveProject(project);
        for (const a of assets) {
            await this.storage.saveAsset(a);
        }
        await this.openProject(project.id);
    }
}
