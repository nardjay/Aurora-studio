/**
 * SceneManager.js - Entity hierarchy, Three.js object binding, serialization, and scene operations.
 */

import * as THREE from '../../vendor/three/three.module.min.js';
import { GLTFLoader } from '../../vendor/three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from '../../vendor/three/addons/loaders/OBJLoader.js';
import { generateId, degToRad, radToDeg, deepClone, roundTo } from '../utils/Helpers.js';
import { createDefaultMaterialData } from '../rendering/Materials.js';
import { createWaterData, createWaterMaterial, updateWaterMaterial, advanceWaterMaterial } from '../rendering/Water.js?v=water-shader1';
import { anchorObjectBounds, getObjectWorldBounds } from './TransformMath.js';

function vector3(value, fallback, field, { positive = false } = {}) {
    const source = value ?? fallback;
    if (!Array.isArray(source) || source.length !== 3) {
        throw new TypeError(`${field} must be a 3-number array.`);
    }
    const result = source.map(Number);
    if (!result.every(Number.isFinite)) throw new TypeError(`${field} must contain only finite numbers.`);
    return positive ? result.map(component => Math.max(0.001, Math.abs(component))) : result;
}

export function createEmptyScene(name = 'Main Scene') {
    return {
        id: generateId('scn'),
        name,
        settings: {
            skyColor: '#1a202c',
            ambientIntensity: 0.35,
            environmentEnabled: true,
            gravity: -9.81,
            shadowsEnabled: true,
            graphicsQuality: 'high',
            starterPlayer: { walkSpeed: 4, sprintSpeed: 7, jumpPower: 6 }
        },
        entities: []
    };
}

export class SceneManager {
    constructor(threeScene, resourceManager, events, logger) {
        this.threeScene = threeScene;
        this.resources = resourceManager;
        this.events = events;
        this.logger = logger;

        this.sceneId = generateId('scn');
        this.sceneName = 'Main Scene';
        this.settings = createEmptyScene().settings;

        this.entities = new Map(); // entityId -> entityData
        this.objects = new Map();  // entityId -> THREE.Object3D
        this.helpers = new Map();  // entityId -> helper Object3D (light/camera helpers)
        this.debugColliders = new THREE.Group();
        this.debugColliders.name = '__AuroraPhysicsDebug';
        this.debugColliders.visible = false;
        this.debugColliders.userData.__ignoreRaycast = true;
        this.threeScene.add(this.debugColliders);

        this.textureResolver = null; // async (assetId, isColor) => THREE.Texture
        this.assetLoader = null;     // async (assetId) => assetRecord
        this.gltfLoader = new GLTFLoader();
        this.objLoader = new OBJLoader();
    }

    setAssetResolvers({ textureResolver, assetLoader }) {
        this.textureResolver = textureResolver;
        this.assetLoader = assetLoader;
    }

    clearScene() {
        for (const obj of this.objects.values()) {
            this.threeScene.remove(obj);
            this.resources.disposeObject3D(obj);
        }
        for (const helper of this.helpers.values()) {
            this.threeScene.remove(helper);
            helper.dispose?.();
        }
        this.entities.clear();
        this.objects.clear();
        this.helpers.clear();
        this._clearDebugColliders();
        if (!this._loadingScene) this.events.emit('scene:changed');
    }

    createEntity(type = 'cube', options = {}) {
        const id = options.id || generateId('ent');
        if (typeof id !== 'string' || !id.trim()) throw new TypeError('Entity id must be a non-empty string.');
        if (this.entities.has(id)) throw new Error(`Entity id already exists: ${id}`);
        if (options.parentId && !this.objects.has(options.parentId)) {
            throw new Error(`Parent entity does not exist: ${options.parentId}`);
        }
        const defaultNameMap = {
            empty: 'Empty',
            group: 'Group',
            modelGroup: 'Model',
            folder: 'Folder',
            cube: 'Cube',
            box: 'Cube',
            sphere: 'Sphere',
            cylinder: 'Cylinder',
            plane: 'Plane',
            cone: 'Cone',
            torus: 'Torus',
            capsule: 'Capsule',
            water: 'Water',
            directionalLight: 'Directional Light',
            pointLight: 'Point Light',
            spotLight: 'Spot Light',
            camera: 'Camera',
            model: 'Model'
        };

        const isMeshType = ['cube', 'box', 'sphere', 'cylinder', 'plane', 'cone', 'torus', 'capsule', 'water'].includes(type);
        const isLightType = ['directionalLight', 'pointLight', 'spotLight'].includes(type);

        const entity = {
            id,
            name: options.name || `${defaultNameMap[type] || 'Object'} ${this._nextIndex(type)}`,
            type,
            parentId: options.parentId || null,
            visible: options.visible !== false,
            locked: Boolean(options.locked),
            position: vector3(options.position, [0, type === 'plane' ? 0 : type === 'water' ? 0.25 : 0.5, 0], 'position'),
            rotation: vector3(options.rotation, ['plane', 'water'].includes(type) ? [-90, 0, 0] : [0, 0, 0], 'rotation'),
            scale: vector3(options.scale, ['plane', 'water'].includes(type) ? [12, 12, 1] : [1, 1, 1], 'scale', { positive: true }),
            castShadow: options.castShadow !== undefined ? options.castShadow : (type !== 'plane' && type !== 'water'),
            receiveShadow: options.receiveShadow !== false,
            material: isMeshType && type !== 'water' ? createDefaultMaterialData(options.material || {}) : null,
            water: type === 'water' ? createWaterData(options.water || {}) : null,
            light: isLightType ? {
                color: options.light?.color || '#ffffff',
                intensity: Number(options.light?.intensity ?? (type === 'directionalLight' ? 1.5 : 2.0)),
                distance: Number(options.light?.distance ?? 25),
                angle: Number(options.light?.angle ?? 0.6),
                penumbra: Number(options.light?.penumbra ?? 0.3),
                castShadow: options.light?.castShadow !== false
            } : null,
            camera: type === 'camera' ? {
                fov: Number(options.camera?.fov ?? 60),
                near: Number(options.camera?.near ?? 0.1),
                far: Number(options.camera?.far ?? 1000)
            } : null,
            physics: options.physics ? deepClone(options.physics) : null,
            audio: options.audio ? deepClone(options.audio) : null,
            scripts: Array.isArray(options.scripts) ? [...options.scripts] : [],
            modelAssetId: options.modelAssetId || null,
            modelFormat: options.modelFormat || null
        };

        this.entities.set(id, entity);
        const obj = this._buildObject3D(entity);
        this.objects.set(id, obj);
        this._attachToHierarchy(id, entity.parentId);
        this._createHelperIfNeeded(entity, obj);

        if (entity.type === 'model' && entity.modelAssetId && this.assetLoader) {
            this._loadModelIntoObject(entity, obj).catch((err) => {
                this.logger?.error(`Failed to load model asset for ${entity.name}: ${err.message}`);
            });
        }

        if (this.debugColliders.visible) {
            this.rebuildPhysicsDebug();
        }
        if (!this._loadingScene) this.events.emit('scene:changed');
        return entity;
    }

    _nextIndex(type) {
        let count = 1;
        for (const e of this.entities.values()) {
            if (e.type === type) count++;
        }
        return count;
    }

    _buildObject3D(entity) {
        let obj;
        switch (entity.type) {
            case 'cube':
            case 'box':
            case 'sphere':
            case 'cylinder':
            case 'plane':
            case 'cone':
            case 'torus':
            case 'capsule':
            case 'water': {
                const geom = this.resources.getPrimitiveGeometry(entity.type);
                const mat = entity.type === 'water'
                    ? createWaterMaterial(entity.water)
                    : this.resources.getSharedMaterial(entity.material || {}, this.textureResolver);
                obj = new THREE.Mesh(geom, mat);
                obj.castShadow = entity.castShadow !== false;
                obj.receiveShadow = entity.receiveShadow !== false;
                break;
            }
            case 'directionalLight': {
                const l = entity.light || {};
                obj = new THREE.DirectionalLight(l.color || '#ffffff', l.intensity ?? 1.5);
                obj.castShadow = l.castShadow !== false;
                obj.shadow.mapSize.set(2048, 2048);
                obj.shadow.camera.near = 0.5;
                obj.shadow.camera.far = 60;
                const d = 14;
                obj.shadow.camera.left = -d;
                obj.shadow.camera.right = d;
                obj.shadow.camera.top = d;
                obj.shadow.camera.bottom = -d;
                obj.shadow.bias = -0.0005;
                break;
            }
            case 'pointLight': {
                const l = entity.light || {};
                obj = new THREE.PointLight(l.color || '#ffffff', l.intensity ?? 2.0, l.distance ?? 25);
                obj.castShadow = Boolean(l.castShadow);
                break;
            }
            case 'spotLight': {
                const l = entity.light || {};
                obj = new THREE.SpotLight(
                    l.color || '#ffffff',
                    l.intensity ?? 2.0,
                    l.distance ?? 25,
                    l.angle ?? 0.6,
                    l.penumbra ?? 0.3
                );
                obj.castShadow = Boolean(l.castShadow);
                break;
            }
            case 'camera': {
                const c = entity.camera || {};
                obj = new THREE.PerspectiveCamera(c.fov ?? 60, 16 / 9, c.near ?? 0.1, c.far ?? 1000);
                break;
            }
            default:
                obj = new THREE.Group();
                break;
        }

        obj.name = entity.name;
        obj.visible = entity.visible !== false;
        obj.position.set(entity.position[0], entity.position[1], entity.position[2]);
        obj.rotation.set(degToRad(entity.rotation[0]), degToRad(entity.rotation[1]), degToRad(entity.rotation[2]));
        obj.scale.set(entity.scale[0], entity.scale[1], entity.scale[2]);
        obj.userData.entityId = entity.id;
        return obj;
    }

    _createHelperIfNeeded(entity, obj) {
        let helper = null;
        if (entity.type === 'directionalLight') {
            helper = new THREE.DirectionalLightHelper(obj, 1.5, 0xfbbf24);
        } else if (entity.type === 'pointLight') {
            helper = new THREE.PointLightHelper(obj, 0.5, 0xfbbf24);
        } else if (entity.type === 'spotLight') {
            helper = new THREE.SpotLightHelper(obj, 0xfbbf24);
        } else if (entity.type === 'camera') {
            helper = new THREE.CameraHelper(obj);
        }
        if (helper) {
            helper.userData.__ignoreRaycast = true;
            helper.visible = false;
            this.threeScene.add(helper);
            this.helpers.set(entity.id, helper);
        }
    }

    async _loadModelIntoObject(entity, group) {
        const asset = await this.assetLoader(entity.modelAssetId);
        if (!asset || !asset.data) return;

        const ext = (entity.modelFormat || asset.name.split('.').pop() || '').toLowerCase();
        if (ext === 'obj') {
            const text = new TextDecoder().decode(new Uint8Array(asset.data));
            const obj = this.objLoader.parse(text);
            obj.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = entity.castShadow !== false;
                    child.receiveShadow = entity.receiveShadow !== false;
                    child.userData.entityId = entity.id;
                }
            });
            group.add(obj);
        } else {
            const url = this.resources.createObjectUrl(asset.id + '_model', asset.data, 'model/gltf-binary');
            await new Promise((resolve, reject) => {
                this.gltfLoader.load(
                    url,
                    (gltf) => {
                        gltf.scene.traverse((child) => {
                            if (child.isMesh) {
                                child.castShadow = entity.castShadow !== false;
                                child.receiveShadow = entity.receiveShadow !== false;
                                child.userData.entityId = entity.id;
                            }
                        });
                        group.add(gltf.scene);
                        this.events.emit('model:loaded', { entityId: entity.id, root: gltf.scene, animations: gltf.animations || [] });
                        resolve();
                    },
                    undefined,
                    (err) => reject(err)
                );
            });
        }
    }

    _attachToHierarchy(entityId, parentId) {
        const obj = this.objects.get(entityId);
        if (!obj) return;
        const parentObj = parentId ? this.objects.get(parentId) : null;
        if (parentObj && parentObj !== obj) {
            parentObj.add(obj);
        } else {
            this.threeScene.add(obj);
        }
    }

    reparentEntity(entityId, newParentId) {
        const entity = this.entities.get(entityId);
        if (!entity) return false;
        if (newParentId === entityId) return false;
        // Prevent cycles
        let cursor = newParentId;
        while (cursor) {
            if (cursor === entityId) return false;
            cursor = this.entities.get(cursor)?.parentId || null;
        }
        if (newParentId && !this.objects.has(newParentId)) return false;
        const obj = this.objects.get(entityId);
        const parent = newParentId ? this.objects.get(newParentId) : this.threeScene;
        if (!obj || !parent) return false;
        // Object3D.attach keeps the world transform when moving between containers.
        parent.updateWorldMatrix(true, false);
        obj.updateWorldMatrix(true, false);
        parent.attach(obj);
        entity.parentId = newParentId || null;
        this.syncEntityFromObject3D(entityId);
        if (!this._loadingScene) this.events.emit('scene:changed');
        return true;
    }

    getEntity(id) {
        return this.entities.get(id) || null;
    }

    findEntity(nameOrId) {
        if (this.entities.has(nameOrId)) return this.entities.get(nameOrId);
        for (const e of this.entities.values()) {
            if (e.name === nameOrId) return e;
        }
        return null;
    }

    getObject3D(id) {
        return this.objects.get(id) || null;
    }

    updateWater(deltaTime) {
        for (const entity of this.entities.values()) {
            if (entity.type === 'water') advanceWaterMaterial(this.objects.get(entity.id)?.material, deltaTime);
        }
    }

    getAllEntities() {
        return Array.from(this.entities.values());
    }

    getChildren(parentId = null) {
        return this.getAllEntities().filter((e) => (e.parentId || null) === (parentId || null));
    }

    syncEntityFromObject3D(entityId) {
        const entity = this.entities.get(entityId);
        const obj = this.objects.get(entityId);
        if (!entity || !obj) return [];
        const next = {
            position: [roundTo(obj.position.x), roundTo(obj.position.y), roundTo(obj.position.z)],
            rotation: [roundTo(radToDeg(obj.rotation.x)), roundTo(radToDeg(obj.rotation.y)), roundTo(radToDeg(obj.rotation.z))],
            scale: [roundTo(obj.scale.x), roundTo(obj.scale.y), roundTo(obj.scale.z)]
        };
        const changedFields = [];
        for (const [field, value] of Object.entries(next)) {
            if (!Array.isArray(entity[field]) || value.some((component, index) => component !== entity[field][index])) {
                entity[field] = value;
                changedFields.push(field);
            }
        }
        if (changedFields.length) this.helpers.get(entityId)?.update?.();
        if (this.debugColliders.visible && changedFields.length) {
            this.rebuildPhysicsDebug();
        }
        return changedFields;
    }

    updateEntity(entityId, patch) {
        const entity = this.entities.get(entityId);
        const obj = this.objects.get(entityId);
        if (!entity || !obj) return null;

        if (patch.name !== undefined) {
            entity.name = String(patch.name);
            obj.name = entity.name;
        }
        if (patch.visible !== undefined) {
            entity.visible = Boolean(patch.visible);
            obj.visible = entity.visible;
        }
        if (patch.locked !== undefined) {
            entity.locked = Boolean(patch.locked);
        }
        if (patch.position && patch.position.some((value, index) => Number(value) !== entity.position[index])) {
            entity.position = patch.position.map(Number);
            obj.position.set(entity.position[0], entity.position[1], entity.position[2]);
        }
        if (patch.rotation && patch.rotation.some((value, index) => Number(value) !== entity.rotation[index])) {
            entity.rotation = patch.rotation.map(Number);
            obj.rotation.set(degToRad(entity.rotation[0]), degToRad(entity.rotation[1]), degToRad(entity.rotation[2]));
        }
        if (patch.scale) {
            const nextScale = patch.scale.map(value => Math.max(0.001, Math.abs(Number(value) || 0)));
            if (nextScale.every((value, index) => value === entity.scale[index])) {
                // A repeated UI/input value is not a scene change.
            } else {
                const changedAxes = ['x', 'y', 'z'].filter((axis, index) => nextScale[index] !== obj.scale[axis]);
                const oldBounds = changedAxes.length ? getObjectWorldBounds(obj) : null;
                entity.scale = nextScale;
                obj.scale.set(entity.scale[0], entity.scale[1], entity.scale[2]);
                obj.updateMatrix();
                obj.updateMatrixWorld(true);
                if (oldBounds && !oldBounds.isEmpty()) {
                    const newBounds = getObjectWorldBounds(obj);
                    for (const axis of changedAxes) anchorObjectBounds(obj, oldBounds, newBounds, axis, 1);
                    entity.position = obj.position.toArray().map(value => roundTo(value));
                }
            }
        }
        if (patch.castShadow !== undefined && obj.isMesh) {
            entity.castShadow = Boolean(patch.castShadow);
            obj.castShadow = entity.castShadow;
        }
        if (patch.receiveShadow !== undefined && obj.isMesh) {
            entity.receiveShadow = Boolean(patch.receiveShadow);
            obj.receiveShadow = entity.receiveShadow;
        }
        if (patch.material && obj.isMesh && obj.material) {
            entity.material = { ...(entity.material || createDefaultMaterialData()), ...patch.material };
            obj.material = this.resources.getSharedMaterial(entity.material, this.textureResolver);
        }
        if (patch.water && entity.type === 'water') {
            entity.water = createWaterData({ ...entity.water, ...patch.water });
            updateWaterMaterial(obj.material, entity.water);
        }
        if (patch.light && entity.light) {
            entity.light = { ...entity.light, ...patch.light };
            if (obj.isLight) {
                obj.color.set(entity.light.color);
                obj.intensity = Number(entity.light.intensity);
                if (obj.isPointLight || obj.isSpotLight) obj.distance = Number(entity.light.distance);
                if (obj.isSpotLight) {
                    obj.angle = Number(entity.light.angle);
                    obj.penumbra = Number(entity.light.penumbra);
                }
                obj.castShadow = Boolean(entity.light.castShadow);
            }
        }
        if (patch.camera && entity.camera && obj.isCamera) {
            entity.camera = { ...entity.camera, ...patch.camera };
            obj.fov = Number(entity.camera.fov);
            obj.near = Number(entity.camera.near);
            obj.far = Number(entity.camera.far);
            obj.updateProjectionMatrix();
        }
        if (Object.prototype.hasOwnProperty.call(patch, 'physics')) {
            entity.physics = patch.physics === null ? null : {
                ...(entity.physics || {}),
                ...patch.physics,
                collider: {
                    ...(entity.physics?.collider || {}),
                    ...(patch.physics.collider || {})
                }
            };
        }
        if (Object.prototype.hasOwnProperty.call(patch, 'audio')) {
            entity.audio = patch.audio === null ? null : { ...(entity.audio || {}), ...patch.audio };
        }
        if (patch.scripts) {
            entity.scripts = [...patch.scripts];
        }

        const helper = this.helpers.get(entityId);
        helper?.update?.();
        if (this.debugColliders.visible) {
            this.rebuildPhysicsDebug();
        }

        this.events.emit('entity:updated', entity);
        return entity;
    }

    duplicateEntity(entityId) {
        const src = this.entities.get(entityId);
        if (!src) return null;
        const cloneData = deepClone(src);
        delete cloneData.id;
        cloneData.name = `${src.name} Copy`;
        cloneData.position = [src.position[0] + 1, src.position[1], src.position[2]];
        return this.createEntity(cloneData.type, cloneData);
    }

    removeEntity(entityId) {
        const entity = this.entities.get(entityId);
        if (!entity) return false;

        // Remove children first
        for (const child of this.getChildren(entityId)) {
            this.removeEntity(child.id);
        }

        const obj = this.objects.get(entityId);
        if (obj) {
            if (obj.parent) obj.parent.remove(obj);
            else this.threeScene.remove(obj);
            this.resources.disposeObject3D(obj);
            this.objects.delete(entityId);
        }
        const helper = this.helpers.get(entityId);
        if (helper) {
            this.threeScene.remove(helper);
            helper.dispose?.();
            this.helpers.delete(entityId);
        }
        this.entities.delete(entityId);
        if (this.debugColliders.visible) {
            this.rebuildPhysicsDebug();
        }
        if (!this._loadingScene) this.events.emit('scene:changed');
        return true;
    }

    setPhysicsDebugVisible(visible) {
        this.debugColliders.visible = Boolean(visible);
        if (visible) this.rebuildPhysicsDebug();
        else this._clearDebugColliders();
    }

    _clearDebugColliders() {
        while (this.debugColliders.children.length > 0) {
            const c = this.debugColliders.children.pop();
            c.geometry?.dispose?.();
            c.material?.dispose?.();
        }
    }

    rebuildPhysicsDebug() {
        this._clearDebugColliders();
        const lineMat = new THREE.LineBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.85 });
        for (const entity of this.entities.values()) {
            if (!entity.physics?.enabled) continue;
            const obj = this.objects.get(entity.id);
            if (!obj) continue;
            const col = entity.physics.collider || { shape: 'box', size: [1, 1, 1], radius: 0.5, height: 1.5 };
            let geom;
            if (col.shape === 'sphere') {
                const r = (col.radius ?? 0.5) * Math.max(Math.abs(obj.scale.x), Math.abs(obj.scale.y), Math.abs(obj.scale.z));
                geom = new THREE.SphereGeometry(r, 12, 8);
            } else if (col.shape === 'capsule') {
                const r = (col.radius ?? 0.5) * Math.max(Math.abs(obj.scale.x), Math.abs(obj.scale.z));
                const h = Math.max(0.1, (col.height ?? 1.5) * Math.abs(obj.scale.y) - 2 * r);
                geom = new THREE.CapsuleGeometry(r, h, 4, 10);
            } else {
                const sx = (col.size?.[0] ?? 1) * Math.abs(obj.scale.x);
                const sy = (col.size?.[1] ?? 1) * Math.abs(obj.scale.y);
                const sz = (col.size?.[2] ?? 1) * Math.abs(obj.scale.z);
                geom = new THREE.BoxGeometry(sx, sy, sz);
            }
            const edges = new THREE.EdgesGeometry(geom);
            geom.dispose();
            const wire = new THREE.LineSegments(edges, lineMat);
            const wp = new THREE.Vector3();
            obj.getWorldPosition(wp);
            wire.position.set(
                wp.x + (col.offset?.[0] ?? 0),
                wp.y + (col.offset?.[1] ?? 0),
                wp.z + (col.offset?.[2] ?? 0)
            );
            if (col.shape !== 'sphere') {
                obj.getWorldQuaternion(wire.quaternion);
            }
            wire.userData.entityId = entity.id;
            wire.userData.offset = col.offset || [0, 0, 0];
            wire.userData.rotateWithObject = col.shape !== 'sphere';
            this.debugColliders.add(wire);
        }
    }

    getPickableObjects() {
        const list = [];
        for (const [id, obj] of this.objects.entries()) {
            const entity = this.entities.get(id);
            if (!entity || entity.locked || !entity.visible) continue;
            if (obj.isMesh) {
                list.push(obj);
            } else if (entity.type === 'model') {
                obj.traverse((c) => {
                    if (c.isMesh) list.push(c);
                });
            }
        }
        return list;
    }

    updateHelpers() {
        if (this.debugColliders.visible) {
            for (const wire of this.debugColliders.children) {
                const obj = this.objects.get(wire.userData.entityId);
                if (!obj) continue;
                obj.getWorldPosition(wire.position);
                const offset = wire.userData.offset;
                wire.position.x += offset[0] || 0;
                wire.position.y += offset[1] || 0;
                wire.position.z += offset[2] || 0;
                if (wire.userData.rotateWithObject) obj.getWorldQuaternion(wire.quaternion);
            }
        }
        for (const helper of this.helpers.values()) {
            helper.update?.();
        }
    }

    serialize() {
        return {
            id: this.sceneId,
            name: this.sceneName,
            settings: deepClone(this.settings),
            entities: this.getAllEntities().map((e) => deepClone(e))
        };
    }

    loadSceneData(sceneData) {
        if (!sceneData) return;
        this._loadingScene = true;
        try {
            this.clearScene();
            this.sceneId = sceneData.id || generateId('scn');
            this.sceneName = sceneData.name || 'Main Scene';
            const defaults = createEmptyScene().settings;
            this.settings = { ...defaults, ...(sceneData.settings || {}) };
            this.settings.starterPlayer = { ...defaults.starterPlayer, ...(sceneData.settings?.starterPlayer || {}) };

            const list = Array.isArray(sceneData.entities) ? sceneData.entities : [];
            // First pass: create entities without parenting so parent IDs exist
            for (const entData of list) {
                const copy = deepClone(entData);
                const parentId = copy.parentId || null;
                copy.parentId = null;
                this.createEntity(copy.type, copy);
                this.entities.get(entData.id).parentId = parentId;
            }
            // Second pass: restore parent/child hierarchy
            for (const entData of list) {
                if (entData.parentId) {
                    this._attachToHierarchy(entData.id, entData.parentId);
                }
            }
        } finally { this._loadingScene = false; }
        this.events.emit('scene:loaded', sceneData);
        if (!this._loadingScene) this.events.emit('scene:changed');
    }
}
