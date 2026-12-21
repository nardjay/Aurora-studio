/**
 * ResourceManager.js - Tracks reusable geometries, textures, and asset object URLs with disposal.
 */

import * as THREE from '../../vendor/three/three.module.min.js';
import { buildThreeMaterial, createDefaultMaterialData } from '../rendering/Materials.js';

export class ResourceManager {
    constructor() {
        this.geometries = new Map();
        this.materials = new Map();
        this.materialKeys = new WeakMap();
        this.textures = new Map();
        this.objectUrls = new Map();
        this.textureLoader = new THREE.TextureLoader();
    }

    getPrimitiveGeometry(type, params = {}) {
        const key = `${type}:${JSON.stringify(params)}`;
        if (this.geometries.has(key)) {
            return this.geometries.get(key);
        }
        let geom;
        switch (type) {
            case 'box':
            case 'cube':
                geom = new THREE.BoxGeometry(params.width ?? 1, params.height ?? 1, params.depth ?? 1);
                break;
            case 'sphere':
                geom = new THREE.SphereGeometry(params.radius ?? 0.5, params.widthSegments ?? 24, params.heightSegments ?? 18);
                break;
            case 'cylinder':
                geom = new THREE.CylinderGeometry(
                    params.radiusTop ?? 0.5,
                    params.radiusBottom ?? 0.5,
                    params.height ?? 1,
                    params.radialSegments ?? 24
                );
                break;
            case 'plane':
                geom = new THREE.PlaneGeometry(params.width ?? 1, params.height ?? 1, 1, 1);
                break;
            case 'water':
                geom = new THREE.PlaneGeometry(params.width ?? 1, params.height ?? 1, params.widthSegments ?? 64, params.heightSegments ?? 64);
                break;
            case 'cone':
                geom = new THREE.ConeGeometry(params.radius ?? 0.5, params.height ?? 1, params.radialSegments ?? 24);
                break;
            case 'torus':
                geom = new THREE.TorusGeometry(
                    params.radius ?? 0.5,
                    params.tube ?? 0.18,
                    params.radialSegments ?? 16,
                    params.tubularSegments ?? 36
                );
                break;
            case 'capsule':
                geom = new THREE.CapsuleGeometry(params.radius ?? 0.35, params.length ?? 0.8, 8, 16);
                break;
            default:
                geom = new THREE.BoxGeometry(1, 1, 1);
                break;
        }
        this.geometries.set(key, geom);
        return geom;
    }

    getSharedMaterial(materialData = {}, textureResolver = null) {
        const data = createDefaultMaterialData(materialData);
        const key = JSON.stringify(Object.keys(data).sort().map(name => [name, data[name]]));
        let material = this.materials.get(key);
        if (!material) {
            material = buildThreeMaterial(data, textureResolver);
            this.materials.set(key, material);
            this.materialKeys.set(material, key);
        }
        return material;
    }

    async loadTextureFromUrl(key, url, isColor = true) {
        if (this.textures.has(key)) {
            return this.textures.get(key);
        }
        const tex = await new Promise((resolve, reject) => {
            this.textureLoader.load(
                url,
                (loaded) => resolve(loaded),
                undefined,
                (err) => reject(err)
            );
        });
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.needsUpdate = true;
        this.textures.set(key, tex);
        return tex;
    }

    createObjectUrl(assetId, blobOrBuffer, mimeType = 'application/octet-stream') {
        this.revokeObjectUrl(assetId);
        const blob = blobOrBuffer instanceof Blob ? blobOrBuffer : new Blob([blobOrBuffer], { type: mimeType });
        const url = URL.createObjectURL(blob);
        this.objectUrls.set(assetId, url);
        return url;
    }

    revokeObjectUrl(assetId) {
        const existing = this.objectUrls.get(assetId);
        if (existing) {
            URL.revokeObjectURL(existing);
            this.objectUrls.delete(assetId);
        }
    }

    disposeTexture(key) {
        const tex = this.textures.get(key);
        if (tex) {
            tex.dispose();
            this.textures.delete(key);
        }
    }

    disposeObject3D(obj) {
        if (!obj) return;
        obj.traverse((child) => {
            if (child.isMesh) {
                if (child.geometry && !this._isCachedGeometry(child.geometry)) {
                    child.geometry.dispose();
                }
                if (child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    for (const mat of mats) {
                        if (!this.materialKeys.has(mat)) mat.dispose();
                    }
                }
            }
        });
    }

    _isCachedGeometry(geom) {
        for (const cached of this.geometries.values()) {
            if (cached === geom) return true;
        }
        return false;
    }

    getStats() {
        return {
            cachedGeometries: this.geometries.size,
            cachedTextures: this.textures.size,
            cachedMaterials: this.materials.size,
            activeObjectUrls: this.objectUrls.size
        };
    }

    disposeAll() {
        for (const geom of this.geometries.values()) geom.dispose();
        this.geometries.clear();
        for (const material of this.materials.values()) material.dispose();
        this.materials.clear();
        this.materialKeys = new WeakMap();
        for (const tex of this.textures.values()) tex.dispose();
        this.textures.clear();
        for (const url of this.objectUrls.values()) URL.revokeObjectURL(url);
        this.objectUrls.clear();
    }
}
