/**
 * ExportManager.js - Exports & imports full project ZIP archives and standalone playable HTML games.
 */

import { createZip, readZip } from './ZipUtil.js';
import { sanitizeFilename, downloadBlob, generateId, arrayBufferToBase64, escapeHtml, remapProjectAssetReferences } from '../utils/Helpers.js';
import { assertScriptSourceAllowed } from '../scripting/ScriptLoader.js?v=ui21';

export class ExportManager {
    constructor(engine) {
        this.engine = engine;
    }

    /**
     * Build a complete project ZIP archive Uint8Array.
     */
    async buildProjectZip(project, assets = []) {
        const entries = [];
        const toolboxModels = (project.customToolboxModels || []).map((model) => {
            const modelAssets = (model.assets || []).map((asset) => {
                const filePath = asset.data
                    ? `toolbox-assets/${sanitizeFilename(model.id)}/${sanitizeFilename(asset.id + '_' + asset.name)}`
                    : null;
                if (filePath) entries.push({ path: filePath, data: new Uint8Array(asset.data) });
                const { data, ...metadata } = asset;
                return { ...metadata, filePath };
            });
            return { ...model, assets: modelAssets };
        });
        const manifest = {
            format: 'aurora-3d-project',
            version: '1.0.0',
            id: project.id,
            name: project.name,
            activeSceneId: project.activeSceneId,
            createdAt: project.createdAt,
            updatedAt: Date.now(),
            assetFolders: project.assetFolders || [],
            customToolboxModels: toolboxModels,
            assets: assets.map((a) => ({
                id: a.id,
                name: a.name,
                type: a.type,
                folder: a.folder || '/',
                mimeType: a.mimeType || 'application/octet-stream',
                size: a.size || 0,
                filePath: `assets/${sanitizeFilename(a.id + '_' + a.name)}`
            }))
        };

        entries.push({ path: 'project.json', data: JSON.stringify(manifest, null, 2) });

        // Scenes
        for (const scene of project.scenes || []) {
            entries.push({
                path: `scenes/${sanitizeFilename(scene.id || scene.name)}_${sanitizeFilename(scene.name)}.scene.json`,
                data: JSON.stringify(scene, null, 2)
            });
        }

        // Scripts
        for (const script of project.scripts || []) {
            entries.push({
                path: `scripts/${sanitizeFilename(script.id)}_${sanitizeFilename(script.name)}`,
                data: script.source || ''
            });
        }
        entries.push({
            path: 'scripts/_manifest.json',
            data: JSON.stringify((project.scripts || []).map((s) => ({
                id: s.id,
                name: s.name,
                filePath: `scripts/${sanitizeFilename(s.id)}_${sanitizeFilename(s.name)}`
            })), null, 2)
        });

        // Animations
        if (project.animations) {
            entries.push({
                path: 'animations/clips.json',
                data: JSON.stringify(project.animations, null, 2)
            });
        }

        // Binary Assets
        for (const asset of assets) {
            if (asset.data) {
                entries.push({
                    path: `assets/${sanitizeFilename(asset.id + '_' + asset.name)}`,
                    data: new Uint8Array(asset.data)
                });
            }
        }

        return createZip(entries);
    }

    async exportProjectZip(project, assets = []) {
        const zipBytes = await this.buildProjectZip(project, assets);
        const blob = new Blob([zipBytes], { type: 'application/zip' });
        const filename = `${sanitizeFilename(project.name)}.aurora.zip`;
        downloadBlob(blob, filename);
        return filename;
    }

    /**
     * Import a project ZIP archive back into a structured { project, assets } object.
     */
    async importProjectZip(arrayBuffer) {
        const files = await readZip(arrayBuffer);
        const decoder = new TextDecoder();

        const projectFile = files.get('project.json');
        if (!projectFile) {
            throw new Error('ZIP archive is missing project.json');
        }
        let manifest;
        try { manifest = JSON.parse(decoder.decode(projectFile)); }
        catch (err) { throw new Error(`Invalid project manifest: ${err.message}`); }
        if (!manifest || manifest.format !== 'aurora-3d-project') {
            throw new Error('Unsupported ZIP archive: expected an Aurora Studio project.');
        }
        const majorVersion = Number(String(manifest.version || '1').split('.')[0]);
        if (!Number.isFinite(majorVersion) || majorVersion > 1) {
            throw new Error(`Unsupported Aurora project version: ${manifest.version}`);
        }
        if (manifest.assets !== undefined && !Array.isArray(manifest.assets)) {
            throw new Error('Invalid project manifest: assets must be a list.');
        }
        if (manifest.customToolboxModels !== undefined && !Array.isArray(manifest.customToolboxModels)) {
            throw new Error('Invalid project manifest: custom Toolbox models must be a list.');
        }
        const customToolboxModels = (manifest.customToolboxModels || []).map((model) => {
            if (!model || typeof model.id !== 'string' || typeof model.name !== 'string' || !Array.isArray(model.trees)) {
                throw new Error('Project archive contains an invalid custom Toolbox model.');
            }
            const modelAssets = (model.assets || []).map((meta) => {
                if (!meta || typeof meta.id !== 'string') throw new Error('Custom Toolbox model contains invalid asset metadata.');
                if (!meta.filePath) return { ...meta, data: null };
                if (typeof meta.filePath !== 'string' || !meta.filePath.startsWith('toolbox-assets/') ||
                    meta.filePath.split('/').some(part => !part || part === '.' || part === '..')) {
                    throw new Error('Custom Toolbox model contains an invalid asset path.');
                }
                const raw = files.get(meta.filePath);
                if (!raw) throw new Error(`Project archive is missing Toolbox asset data: ${meta.name || meta.id}`);
                return { ...meta, size: raw.byteLength, data: raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) };
            });
            return { ...model, assets: modelAssets };
        });

        const scenes = [];
        for (const [path, bytes] of files.entries()) {
            if (path.startsWith('scenes/') && path.endsWith('.json')) {
                try { scenes.push(JSON.parse(decoder.decode(bytes))); }
                catch (err) { throw new Error(`Could not read ${path}: ${err.message}`); }
            }
        }
        if (!scenes.length) throw new Error('Project archive does not contain any scenes.');
        const sceneIds = new Set();
        for (const scene of scenes) {
            if (!scene || typeof scene.id !== 'string' || !Array.isArray(scene.entities) || sceneIds.has(scene.id)) {
                throw new Error('Project archive contains an invalid or duplicate scene.');
            }
            sceneIds.add(scene.id);
        }

        const scripts = [];
        const scriptManifestBytes = files.get('scripts/_manifest.json');
        if (scriptManifestBytes) {
            let list;
            try { list = JSON.parse(decoder.decode(scriptManifestBytes)); }
            catch (err) { throw new Error(`Invalid scripts manifest: ${err.message}`); }
            if (!Array.isArray(list)) throw new Error('Invalid scripts manifest: expected a list.');
            const scriptIds = new Set();
            for (const item of list) {
                if (!item || typeof item.id !== 'string' || !item.id || scriptIds.has(item.id) ||
                    typeof item.filePath !== 'string' || !item.filePath.startsWith('scripts/') ||
                    item.filePath.split('/').some(part => !part || part === '.' || part === '..')) {
                    throw new Error('Scripts manifest contains an invalid or duplicate script entry.');
                }
                const raw = files.get(item.filePath);
                if (!raw) throw new Error(`Project archive is missing script source: ${item.name || item.id}`);
                scriptIds.add(item.id);
                scripts.push({
                    id: item.id,
                    name: item.name || 'script.js',
                    source: decoder.decode(raw),
                    updatedAt: Date.now()
                });
            }
        } else {
            for (const [path, bytes] of files.entries()) {
                if (path.startsWith('scripts/') && path.endsWith('.js')) {
                    scripts.push({
                        id: generateId('scr'),
                        name: path.replace('scripts/', ''),
                        source: decoder.decode(bytes),
                        updatedAt: Date.now()
                    });
                }
            }
        }

        let animations = null;
        const animBytes = files.get('animations/clips.json');
        if (animBytes) {
            animations = JSON.parse(decoder.decode(animBytes));
        }

        const newProjectId = generateId('proj');
        const project = {
            id: newProjectId,
            name: `${manifest.name || 'Imported Project'}`,
            activeSceneId: scenes.find((s) => s.id === manifest.activeSceneId)?.id || scenes[0]?.id || null,
            scenes,
            scripts,
            animations,
            customToolboxModels,
            assetFolders: manifest.assetFolders || [],
            createdAt: Date.now(),
            updatedAt: Date.now()
        };

        const assets = [];
        const assetIds = new Map();
        for (const meta of manifest.assets || []) {
            if (!meta || typeof meta.id !== 'string' || !meta.id || assetIds.has(meta.id) ||
                typeof meta.filePath !== 'string' || !meta.filePath.startsWith('assets/') ||
                meta.filePath.split('/').some(part => !part || part === '.' || part === '..')) {
                throw new Error('ZIP archive contains an invalid or duplicate asset entry.');
            }
            const raw = files.get(meta.filePath);
            if (!raw) throw new Error(`Project archive is missing asset data: ${meta.name || meta.id}`);
            const id = generateId('ast');
            assetIds.set(meta.id, id);
            assets.push({
                id,
                projectId: newProjectId,
                name: meta.name || 'Imported Asset',
                type: meta.type || 'other',
                folder: meta.folder || '/',
                mimeType: meta.mimeType || 'application/octet-stream',
                size: raw.byteLength,
                data: raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
            });
        }
        remapProjectAssetReferences(project, assetIds);

        return { project, assets };
    }

    /**
     * Generate and download a standalone playable HTML game package ZIP.
     * Embeds vendored Three.js + pure-JS runtime + scene data + scripts + assets.
     */
    async exportStandaloneGameZip(project, activeScene, assets = []) {
        const zipBytes = await this.buildStandaloneGameZip(project, activeScene, assets);
        const filename = sanitizeFilename(project.name || 'aurora-game') + '-game.zip';
        downloadBlob(new Blob([zipBytes], { type: 'application/zip' }), filename);
        return filename;
    }

    async buildStandaloneGameZip(project, activeScene, assets = []) {
        if (!project || !activeScene?.id || !Array.isArray(activeScene.entities)) {
            throw new Error('Cannot export game: the project or active scene is invalid.');
        }
        const attachedScriptIds = new Set(activeScene.entities.flatMap(entity => entity.scripts || []));
        for (const script of project.scripts || []) {
            if (attachedScriptIds.has(script.id)) assertScriptSourceAllowed(script.source, script.name);
        }
        const entries = [];

        const loadFile = async path => {
            const response = await fetch(path);
            if (!response.ok) throw new Error('Could not include ' + path);
            return response;
        };
        const threeSource = new Uint8Array(await (await loadFile('./vendor/three/three.module.min.js')).arrayBuffer());
        entries.push({ path: 'vendor/three.module.min.js', data: threeSource });

        // Embed assets map
        const embeddedAssets = {};
        for (const asset of assets) {
            if (!asset.data) continue;
            const path = `assets/${sanitizeFilename(asset.id + '_' + asset.name)}`;
            entries.push({ path, data: new Uint8Array(asset.data) });
            embeddedAssets[asset.id] = {
                path: `./${path}`,
                type: asset.type,
                mimeType: asset.mimeType || 'application/octet-stream'
            };
        }

        const gameData = {
            name: project.name,
            scene: activeScene,
            scripts: project.scripts || [],
            animations: project.animations || null,
            assets: embeddedAssets
        };
        entries.push({ path: 'game-data.json', data: JSON.stringify(gameData, null, 2) });

        entries.push({
            path: 'style.css',
            data: `html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#0e1116;font-family:system-ui,sans-serif;}
#game-root{width:100%;height:100%;}
#hud{position:fixed;top:12px;left:12px;color:#e6edf3;background:rgba(13,17,23,0.72);border:1px solid rgba(255,255,255,0.12);padding:6px 12px;border-radius:6px;font-size:12px;pointer-events:none;}`
        });

        entries.push({
            path: 'runtime.js',
            data: this._buildStandaloneRuntimeJs()
        });

        entries.push({
            path: 'index.html',
            data: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>${escapeHtml(project.name || 'Aurora 3D Game')} - Aurora 3D Game</title>
<link rel="stylesheet" href="./style.css" />
</head>
<body>
<div id="game-root"></div>
<script type="module" src="./runtime.js"></script>
</body>
</html>`
        });

        for (const path of ['addons/loaders/GLTFLoader.js', 'addons/loaders/OBJLoader.js', 'addons/utils/BufferGeometryUtils.js']) {
            const response = await loadFile('./vendor/three/' + path);
            entries.push({ path: 'vendor/' + path, data: await response.text() });
        }

        // Include the same camera and UI layout used in Studio.
        const [playCameraSource, uiLayoutSource, waterMaterialSource] = await Promise.all([
            loadFile('./src/runtime/PlayCameraController.js').then(r => {
                if (!r.ok) throw new Error('Could not include the play camera');
                return r.text();
            }),
            loadFile('./src/editor/UILayout.js').then(r => {
                if (!r.ok) throw new Error('Could not include the UI layout');
                return r.text();
            }),
            loadFile('./src/rendering/Water.js').then(r => {
                if (!r.ok) throw new Error('Could not include the water material');
                return r.text();
            })
        ]);
        entries.push({ path: 'runtime/PlayCameraController.js', data: playCameraSource.replace('../../vendor/three/three.module.min.js', '../vendor/three.module.min.js') });
        entries.push({ path: 'runtime/Water.js', data: waterMaterialSource.replace('../../vendor/three/three.module.min.js', '../vendor/three.module.min.js') });
        entries.push({ path: 'ui-layout.js', data: uiLayoutSource });

        for (const name of ['RigidBody.js', 'Collider.js', 'PhysicsWorld.js']) {
            const response = await loadFile('./src/physics/' + name);
            entries.push({ path: 'physics/' + name, data: await response.text() });
        }
        entries.push({ path: 'serve.py', data: "from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer\nfrom pathlib import Path\nimport os\nos.chdir(Path(__file__).resolve().parent)\nprint('Open http://localhost:8000')\nThreadingHTTPServer(('127.0.0.1', 8000), SimpleHTTPRequestHandler).serve_forever()\n" });
        entries.push({ path: 'README.txt', data: 'Offline game package. It uses only files included in this ZIP and does not require an internet connection.\nRun python serve.py, then open http://localhost:8000 in your browser. The local server is needed because browsers restrict ES modules when opened directly from file://.\nUse Ctrl+C in the terminal to stop the local server.\n' });
        return createZip(entries);
    }

    _buildStandaloneRuntimeJs() {
        return `import * as THREE from './vendor/three.module.min.js';
import { PhysicsWorld } from './physics/PhysicsWorld.js';
import { PlayCameraController } from './runtime/PlayCameraController.js';
import { createWaterData, createWaterMaterial, advanceWaterMaterial } from './runtime/Water.js';
import { uiLayout } from './ui-layout.js';
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';
import { OBJLoader } from './vendor/addons/loaders/OBJLoader.js';

const DEG2RAD = Math.PI / 180;

async function boot() {
    const resp = await fetch('./game-data.json');
    const data = await resp.json();

    const root = document.getElementById('game-root');
    const qualityPresets = {
        performance: { pixelRatioCap: 1, shadowMapSize: 512 },
        balanced: { pixelRatioCap: 1.25, shadowMapSize: 1024 },
        high: { pixelRatioCap: 2, shadowMapSize: 2048 },
        ultra: { pixelRatioCap: 2.5, shadowMapSize: 4096 }
    };
    const qualitySettings = qualityPresets[data.scene?.settings?.graphicsQuality] || qualityPresets.high;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualitySettings.pixelRatioCap));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    root.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(data.scene?.settings?.skyColor || '#1e2430');
    scene.add(new THREE.AmbientLight(0xdce6ff, data.scene?.settings?.ambientIntensity ?? 0.4));
    scene.add(new THREE.HemisphereLight(0xaecbff, 0x2a2f3a, 0.35));

    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);
    camera.position.set(8, 6, 10);
    camera.lookAt(0, 0.8, 0);

    const physics = new PhysicsWorld();
    const entities = data.scene?.entities || [];
    const objMap = new Map();
    const entityMap = new Map();

    const texLoader = new THREE.TextureLoader();
    const gltfLoader = new GLTFLoader();
    const objLoader = new OBJLoader();

    for (const ent of entities) {
        entityMap.set(ent.id, ent);
        let obj = new THREE.Group();
        if (['cube','box','sphere','cylinder','plane','cone','torus','capsule','water'].includes(ent.type)) {
            let geom;
            switch (ent.type) {
                case 'sphere': geom = new THREE.SphereGeometry(0.5, 24, 18); break;
                case 'capsule': geom = new THREE.CapsuleGeometry(0.35, 0.8, 8, 16); break;
                case 'cylinder': geom = new THREE.CylinderGeometry(0.5, 0.5, 1, 24); break;
                case 'plane': geom = new THREE.PlaneGeometry(1, 1); break;
                case 'water': geom = new THREE.PlaneGeometry(1, 1, 64, 64); break;
                case 'cone': geom = new THREE.ConeGeometry(0.5, 1, 24); break;
                case 'torus': geom = new THREE.TorusGeometry(0.5, 0.18, 16, 36); break;
                default: geom = new THREE.BoxGeometry(1, 1, 1);
            }
            const m = ent.material || {};
            const mat = ent.type === 'water' ? createWaterMaterial(ent.water) : new THREE.MeshStandardMaterial({
                color: m.color || '#6e8efb',
                metalness: m.metalness ?? 0.15,
                roughness: m.roughness ?? 0.5,
                opacity: m.opacity ?? 1,
                transparent: Boolean(m.transparent || (m.opacity ?? 1) < 1),
                emissive: m.emissive || '#000000',
                emissiveIntensity: m.emissiveIntensity ?? 0,
                side: m.side === 'double' ? THREE.DoubleSide : THREE.FrontSide
            });
            if (m.mapAssetId && data.assets[m.mapAssetId]) {
                texLoader.load(data.assets[m.mapAssetId].path, (t) => {
                    t.colorSpace = THREE.SRGBColorSpace;
                    mat.map = t;
                    mat.needsUpdate = true;
                });
            }
            obj = new THREE.Mesh(geom, mat);
            obj.castShadow = ent.castShadow !== false;
            obj.receiveShadow = ent.receiveShadow !== false;
        } else if (ent.type === 'model' && data.assets[ent.modelAssetId]) {
            const asset = data.assets[ent.modelAssetId];
            try {
                let model;
                if ((ent.modelFormat || asset.path.split('.').pop()).toLowerCase() === 'obj') {
                    model = objLoader.parse(await (await fetch(asset.path)).text());
                } else {
                    model = (await gltfLoader.loadAsync(asset.path)).scene;
                }
                model.traverse(child => {
                    if (child.isMesh) {
                        child.castShadow = ent.castShadow !== false;
                        child.receiveShadow = ent.receiveShadow !== false;
                        child.userData.entityId = ent.id;
                    }
                });
                obj.add(model);
            } catch (err) { console.error('Model could not be loaded', ent.name, err); }
        } else if (ent.type === 'directionalLight') {
            obj = new THREE.DirectionalLight(ent.light?.color || '#ffffff', ent.light?.intensity ?? 1.4);
            obj.castShadow = ent.light?.castShadow !== false;
            obj.shadow.mapSize.set(qualitySettings.shadowMapSize, qualitySettings.shadowMapSize);
        } else if (ent.type === 'pointLight') {
            obj = new THREE.PointLight(ent.light?.color || '#ffffff', ent.light?.intensity ?? 1.5, ent.light?.distance ?? 20);
        } else if (ent.type === 'spotLight') {
            obj = new THREE.SpotLight(ent.light?.color || '#ffffff', ent.light?.intensity ?? 2.0, ent.light?.distance ?? 25);
        } else if (ent.type === 'camera') {
            obj = new THREE.PerspectiveCamera(ent.camera?.fov ?? 60, window.innerWidth / window.innerHeight, 0.1, 1000);
        }
        obj.userData.entityId = ent.id;
        obj.name = ent.name;
        obj.visible = ent.visible !== false;
        obj.position.set(ent.position?.[0] ?? 0, ent.position?.[1] ?? 0, ent.position?.[2] ?? 0);
        obj.rotation.set((ent.rotation?.[0] ?? 0) * DEG2RAD, (ent.rotation?.[1] ?? 0) * DEG2RAD, (ent.rotation?.[2] ?? 0) * DEG2RAD);
        obj.scale.set(ent.scale?.[0] ?? 1, ent.scale?.[1] ?? 1, ent.scale?.[2] ?? 1);
        objMap.set(ent.id, obj);
    }

    for (const ent of entities) {
        const obj = objMap.get(ent.id);
        const parent = ent.parentId ? objMap.get(ent.parentId) : null;
        if (parent) parent.add(obj);
        else scene.add(obj);

        if (ent.physics?.enabled) {
            const c = ent.physics.collider || {};
            physics.addBody(ent.id, ent.physics, {
                shape: c.shape || 'box', isTrigger: c.isTrigger,
                offset: { x: c.offset?.[0] || 0, y: c.offset?.[1] || 0, z: c.offset?.[2] || 0 },
                size: { x: c.size?.[0] ?? 1, y: c.size?.[1] ?? 1, z: c.size?.[2] ?? 1 },
                radius: c.radius ?? 0.5, height: c.height ?? 1.5
            }, obj);
        }
    }
    physics.setWaterSurfaces(entities.filter(ent => ent.type === 'water').map(ent => ({
        id: ent.id, object3D: objMap.get(ent.id), water: ent.water || createWaterData()
    })));

    function shiftByWorldDelta(object, delta) {
        if (!object.parent) object.position.add(delta);
        else {
            object.parent.updateWorldMatrix(true, false);
            const worldStart = object.getWorldPosition(new THREE.Vector3());
            const localStart = object.parent.worldToLocal(worldStart.clone());
            const localEnd = object.parent.worldToLocal(worldStart.clone().add(delta));
            object.position.add(localEnd.sub(localStart));
        }
        object.updateMatrix();
        object.updateMatrixWorld(true);
    }
    function setScaleAnchored(id, x, y, z) {
        const object = objMap.get(id), entity = entityMap.get(id);
        if (!object || !entity) return false;
        const positive = value => Number.isFinite(Number(value)) ? Math.max(0.001, Math.abs(Number(value))) : 0.001;
        const scale = [positive(x), positive(y), positive(z)];
        const axes = ['x', 'y', 'z'].filter((axis, index) => scale[index] !== object.scale[axis]);
        if (axes.length) object.updateWorldMatrix(true, true);
        const oldBounds = axes.length ? new THREE.Box3().setFromObject(object) : null;
        object.scale.set(...scale);
        object.updateMatrix();
        object.updateMatrixWorld(true);
        if (oldBounds && !oldBounds.isEmpty()) {
            object.updateWorldMatrix(true, true);
            const newBounds = new THREE.Box3().setFromObject(object);
            for (const axis of axes) {
                const delta = oldBounds.min[axis] - newBounds.min[axis];
                const worldDelta = new THREE.Vector3();
                worldDelta[axis] = delta;
                shiftByWorldDelta(object, worldDelta);
            }
        }
        entity.scale = scale;
        entity.position = object.position.toArray();
        return true;
    }

    const bindings = { moveForward: ['KeyW','ArrowUp'], moveBackward: ['KeyS','ArrowDown'], moveLeft: ['KeyA','ArrowLeft'], moveRight: ['KeyD','ArrowRight'], sprint: ['ShiftLeft','ShiftRight'] };
    const keys = new Set();
    const isDown = key => keys.has(key) || (bindings[key] || []).some(c => keys.has(c));
    const pressed = new Set();
    let followTarget = null;
    let elapsed = 0;
    const manager = {
        getObject3D: id => objMap.get(id),
        getEntity: id => entityMap.get(id),
        getPickableObjects: () => {
            const meshes = [];
            for (const obj of objMap.values()) if (obj.visible) obj.traverse(o => {
                if (o.isMesh && !meshes.includes(o)) meshes.push(o);
            });
            return meshes;
        }
    };
    const playCamera = new PlayCameraController({
        active: camera, domElement: renderer.domElement, controls: { target: new THREE.Vector3(), enabled: true }
    }, manager, () => followTarget);
    const uiRoot = document.createElement('div');
    Object.assign(uiRoot.style, { position: 'fixed', inset: '0', pointerEvents: 'none', overflow: 'hidden', zIndex: '2', fontFamily: 'system-ui' });
    document.body.append(uiRoot);
    const clicks = new Map();
    const uiElements = data.scene?.settings?.uiElements || [];
    const findUI = key => uiElements.find(e => e.id === key || e.name === key);
    function renderUI() {
        uiRoot.replaceChildren();
        function draw(parent, id, seen = new Set()) {
            for (const e of uiElements.filter(item => (item.parentId || null) === id && item.visible !== false)) {
                if (seen.has(e.id)) continue;
                const next = new Set(seen); next.add(e.id);
                const el = document.createElement(e.type === 'Button' ? 'button' : e.type === 'TextBox' ? 'input' : 'div');
                Object.assign(el.style, { position: 'absolute', display: 'flex', alignItems: 'center', boxSizing: 'border-box',
                    overflow: 'hidden', pointerEvents: e.type === 'Button' || e.type === 'TextBox' ? 'auto' : 'none', border: '0' }, uiLayout(e).style);
                if (e.type === 'TextBox') {
                    el.value = e.text || '';
                    el.addEventListener('input', () => { e.text = el.value; });
                } else if (e.type === 'ProgressBar') {
                    const fill = document.createElement('div');
                    Object.assign(fill.style, { width: Math.max(0, Math.min(1, e.value || 0)) * 100 + '%', height: '100%', background: e.fillColor || '#69a8ff' });
                    el.append(fill);
                } else if (e.type !== 'Frame') el.textContent = e.text || '';
                if (e.type === 'Button') {
                    el.disabled = e.enabled === false;
                    el.addEventListener('click', () => { for (const cb of clicks.get(e.id) || []) cb(); });
                }
                parent.append(el);
                if (e.type === 'Frame') draw(el, e.id, next);
            }
        }
        draw(uiRoot, null);
    }
    renderUI();
    window.addEventListener('keydown', (e) => {
        if (!keys.has(e.code)) pressed.add(e.code);
        keys.add(e.code);
        if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => keys.delete(e.code));

    function spawnObject(type = 'cube', options = {}) {
        const id = 'runtime_' + (++spawnCount);
        let geometry;
        switch (type) {
            case 'sphere': geometry = new THREE.SphereGeometry(0.5, 24, 18); break;
            case 'capsule': geometry = new THREE.CapsuleGeometry(0.35, 0.8, 8, 16); break;
            case 'cylinder': geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 24); break;
            case 'plane': geometry = new THREE.PlaneGeometry(1, 1); break;
            case 'water': geometry = new THREE.PlaneGeometry(1, 1, 64, 64); break;
            case 'cone': geometry = new THREE.ConeGeometry(0.5, 1, 24); break;
            case 'torus': geometry = new THREE.TorusGeometry(0.5, 0.18, 16, 36); break;
            case 'cube': case 'box': geometry = new THREE.BoxGeometry(1, 1, 1); break;
            default: return null;
        }
        const m = options.material || {};
        const water = type === 'water' ? createWaterData(options.water) : null;
        const material = type === 'water' ? createWaterMaterial(water) : new THREE.MeshStandardMaterial({
            color: m.color || '#6e8efb', roughness: m.roughness ?? 0.5, metalness: m.metalness ?? 0.15,
            emissive: m.emissive || '#000000', emissiveIntensity: m.emissiveIntensity ?? 0
        });
        const obj = new THREE.Mesh(geometry, material);
        obj.name = options.name || type;
        obj.userData.entityId = id;
        obj.position.fromArray(options.position || [0, type === 'water' ? 0.25 : 0, 0]);
        obj.scale.fromArray(options.scale || (type === 'water' ? [12, 12, 1] : [1, 1, 1]));
        const rotation = options.rotation || (type === 'water' ? [-90, 0, 0] : null);
        if (rotation) obj.rotation.set(...rotation.map(v => v * DEG2RAD));
        obj.castShadow = options.castShadow !== false && type !== 'water';
        obj.receiveShadow = options.receiveShadow !== false;
        scene.add(obj);
        objMap.set(id, obj);
        entityMap.set(id, { ...options, ...(water ? { water } : {}), id, type, name: obj.name });
        if (water) physics.addWaterSurface({ id, object3D: obj, water });
        return { id, name: obj.name };
    }
    function destroyObject(id) {
        const obj = objMap.get(id);
        if (!obj) return false;
        obj.removeFromParent();
        obj.geometry?.dispose();
        if (obj.material && !Array.isArray(obj.material)) obj.material.dispose();
        physics.removeBody(id);
        physics.removeWaterSurface(id);
        objMap.delete(id);
        entityMap.delete(id);
        return true;
    }
    let spawnCount = 0;
    const scriptMap = new Map((data.scripts || []).map((s) => [s.id, s]));
    const activeScripts = [];
    for (const ent of entities) {
        for (const sid of ent.scripts || []) {
            const scr = scriptMap.get(sid);
            if (!scr) continue;
            const url = URL.createObjectURL(new Blob([scr.source], { type: 'text/javascript' }));
            try {
                const mod = await import(url);
                const inst = typeof mod.default === 'function' ? new mod.default() : (mod.default || mod);
                const api = {
                    entityId: ent.id,
                    get time() { return elapsed; },
                    starterPlayer: Object.freeze({
                        get walkSpeed() { return data.scene?.settings?.starterPlayer?.walkSpeed ?? 4; },
                        get sprintSpeed() { return data.scene?.settings?.starterPlayer?.sprintSpeed ?? 7; },
                        get jumpPower() { return data.scene?.settings?.starterPlayer?.jumpPower ?? 6; }
                    }),
                    getName: (id = ent.id) => entityMap.get(id)?.name || '',
                    setName: (name, id = ent.id) => {
                        const entity = entityMap.get(id), object = objMap.get(id);
                        if (!entity || !object || !String(name ?? '').trim()) return false;
                        entity.name = String(name).trim(); object.name = entity.name; return true;
                    },
                    isVisible: (id = ent.id) => objMap.get(id)?.visible ?? false,
                    setVisible: (value, id = ent.id) => {
                        const entity = entityMap.get(id), object = objMap.get(id);
                        if (!entity || !object) return false;
                        entity.visible = Boolean(value); object.visible = entity.visible; return true;
                    },
                    getScale: (id = ent.id) => {
                        const object = objMap.get(id);
                        return object ? { x: object.scale.x, y: object.scale.y, z: object.scale.z } : { x: 1, y: 1, z: 1 };
                    },
                    camera: {
                        follow: (id = ent.id) => { followTarget = id; },
                        stopFollow: () => { followTarget = null; playCamera.stop(); },
                        setClickToMove: value => playCamera.setClickToMove(value)
                    },
                    character: {
                        getMoveDirection: (x,z) => playCamera.moveDirection(x,z,ent.id),
                        isGrounded: (slope = 50) => physics.isGrounded(ent.id, slope),
                        move: (x,z,opts = {}) => {
                            const b = physics.getBody(ent.id)?.body;
                            if (!b || b.type !== 'dynamic') return false;
                            const len = Math.max(1, Math.hypot(x,z)), speed = opts.speed ?? data.scene?.settings?.starterPlayer?.walkSpeed ?? 4;
                            b.velocity.x = x / len * speed; b.velocity.z = z / len * speed; return true;
                        },
                        jump: (speed = data.scene?.settings?.starterPlayer?.jumpPower ?? 6, slope = 50) => {
                            const b = physics.getBody(ent.id)?.body;
                            if (!b || !physics.isGrounded(ent.id, slope)) return false;
                            b.velocity.y = speed; return true;
                        }
                    },
                    ui: {
                        setText: (key, value) => { const e = findUI(key); if (e && e.text !== String(value)) { e.text = String(value); renderUI(); } },
                        getText: key => findUI(key)?.text || '',
                        setVisible: (key, value) => { const e = findUI(key); if (e) { e.visible = Boolean(value); renderUI(); } },
                        setValue: (key, value) => { const e = findUI(key); if (e) { e.value = Math.max(0, Math.min(1, value)); renderUI(); } },
                        onClick: (key, cb) => {
                            const e = findUI(key); if (!e) return () => {};
                            if (!clicks.has(e.id)) clicks.set(e.id, new Set());
                            clicks.get(e.id).add(cb); return () => clicks.get(e.id)?.delete(cb);
                        }
                    },
                    spawnObject, destroyObject,
                    getChildren: (id = ent.id) => [...entityMap.values()].filter(e => e.parentId === id).map(e => ({ id: e.id, name: e.name })),
                    findObject: key => {
                        const e = entityMap.get(key) || [...entityMap.values()].find(item => item.name === key);
                        return e ? { id: e.id, name: e.name, type: e.type } : null;
                    },
                    setRotation: (x,y,z,id=ent.id) => { const o = objMap.get(id); if (o) o.rotation.set(x*DEG2RAD,y*DEG2RAD,z*DEG2RAD); },
                    getRotation: (id=ent.id) => { const o = objMap.get(id); return o ? {x:o.rotation.x/DEG2RAD,y:o.rotation.y/DEG2RAD,z:o.rotation.z/DEG2RAD} : {x:0,y:0,z:0}; },
                    setScale: (x,y,z,id=ent.id) => setScaleAnchored(id, x, y, z),
                    getContacts: (id=ent.id) => physics.getContacts(id),
                    isInWater: (id=ent.id) => physics.isInWater(id),
                    getWaterContacts: (id=ent.id) => physics.getWaterContacts(id),
                    physics: {
                        isInWater: (id=ent.id) => physics.isInWater(id),
                        getWaterContacts: (id=ent.id) => physics.getWaterContacts(id)
                    },
                    applyForce: (x,y,z,id=ent.id) => physics.getBody(id)?.body.applyForce(x,y,z),
                    getPosition: (id = ent.id) => { const o = objMap.get(id); return o ? { x: o.position.x, y: o.position.y, z: o.position.z } : { x:0,y:0,z:0 }; },
                    setPosition: (x,y,z, id = ent.id) => {
                        const o = objMap.get(id); if (o) o.position.set(x,y,z);
                        const b = physics.getBody(id)?.body; if (b) Object.assign(b.position, {x,y,z});
                    },
                    translate: (dx,dy,dz, id = ent.id) => { const o = objMap.get(id); if (o) o.position.add(new THREE.Vector3(dx,dy,dz)); },
                    rotate: (dx,dy,dz, id = ent.id) => { const o = objMap.get(id); if (o) { o.rotation.x += dx*DEG2RAD; o.rotation.y += dy*DEG2RAD; o.rotation.z += dz*DEG2RAD; } },
                    input: {
                        isKeyDown: c => keys.has(c), isKeyPressed: c => pressed.has(c),
                        getAction: a => (bindings[a] || []).some(c => keys.has(c)),
                        getAxis: (n,p) => (isDown(p)?1:0)-(isDown(n)?1:0)
                    },
                    setVelocity: (x,y,z,id=ent.id) => { const b = physics.getBody(id)?.body; if (b) Object.assign(b.velocity, { x,y,z }); },
                    getVelocity: (id=ent.id) => ({ ...(physics.getBody(id)?.body.velocity || {x:0,y:0,z:0}) }),
                    applyImpulse: (x,y,z,id=ent.id) => physics.getBody(id)?.body.applyImpulse(x,y,z),
                    log: (...a) => console.log('[Game]', ...a)
                };
                if (typeof inst.onStart === 'function') inst.onStart(api);
                activeScripts.push({ inst, api, entityId: ent.id, failed: false });
            } catch (err) {
                console.error('Script failed:', scr.name, err);
            }
        }
    }

    physics.onCollision(event => {
        for (const script of activeScripts) {
            if ((script.entityId === event.a || script.entityId === event.b) && typeof script.inst.onCollision === 'function') {
                try { script.inst.onCollision(event, script.api); } catch (err) { console.error('Collision script failed', err); }
            }
        }
    });
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    let last = performance.now();
    function loop(now) {
        requestAnimationFrame(loop);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        for (const s of activeScripts) {
            if (!s.failed && typeof s.inst.onUpdate === 'function') {
                try { s.inst.onUpdate(dt, s.api); }
                catch (err) { s.failed = true; console.error('Game script update failed', err); }
            }
        }
        for (const [id, entity] of entityMap) {
            if (entity.type === 'water') advanceWaterMaterial(objMap.get(id)?.material, dt);
        }
        physics.step(dt);
        playCamera.update(objMap.get(followTarget) || null);
        pressed.clear();
        renderer.render(scene, camera);
    }
    requestAnimationFrame(loop);
}

boot();
`;
    }
}
