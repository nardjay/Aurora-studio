/**
 * Materials.js - PBR Material factory, updater, and texture binding.
 */

import * as THREE from '../../vendor/three/three.module.min.js';

export function createDefaultMaterialData(overrides = {}) {
    return {
        color: '#6e8efb',
        metalness: 0.15,
        roughness: 0.5,
        opacity: 1.0,
        transparent: false,
        emissive: '#000000',
        emissiveIntensity: 0.0,
        wireframe: false,
        side: 'front', // 'front' | 'double'
        mapAssetId: null,
        normalMapAssetId: null,
        roughnessMapAssetId: null,
        metalnessMapAssetId: null,
        ...overrides
    };
}

export function buildThreeMaterial(matData = {}, resourceResolver = null) {
    const data = createDefaultMaterialData(matData);
    const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(data.color || '#6e8efb'),
        metalness: Number(data.metalness ?? 0.15),
        roughness: Number(data.roughness ?? 0.5),
        opacity: Number(data.opacity ?? 1.0),
        transparent: Boolean(data.transparent || (data.opacity !== undefined && data.opacity < 1)),
        emissive: new THREE.Color(data.emissive || '#000000'),
        emissiveIntensity: Number(data.emissiveIntensity ?? 0.0),
        wireframe: Boolean(data.wireframe),
        side: data.side === 'double' ? THREE.DoubleSide : THREE.FrontSide
    });

    if (resourceResolver) {
        applyMaterialMaps(mat, data, resourceResolver);
    }
    return mat;
}

export async function applyMaterialMaps(threeMat, matData, resourceResolver) {
    if (!threeMat || !matData || !resourceResolver) return;

    const mapFields = [
        { key: 'mapAssetId', prop: 'map', isColor: true },
        { key: 'normalMapAssetId', prop: 'normalMap', isColor: false },
        { key: 'roughnessMapAssetId', prop: 'roughnessMap', isColor: false },
        { key: 'metalnessMapAssetId', prop: 'metalnessMap', isColor: false }
    ];

    let changed = false;
    for (const { key, prop, isColor } of mapFields) {
        const assetId = matData[key];
        if (!assetId) {
            if (threeMat[prop] !== null) {
                threeMat[prop] = null;
                changed = true;
            }
            continue;
        }
        try {
            const tex = await resourceResolver(assetId, isColor);
            if (tex && threeMat[prop] !== tex) {
                threeMat[prop] = tex;
                changed = true;
            }
        } catch {
            // Leave slot empty if texture fails to load
        }
    }
    if (changed) {
        threeMat.needsUpdate = true;
    }
}

export function updateThreeMaterial(threeMat, matData, resourceResolver = null) {
    if (!threeMat || !matData) return;
    if (matData.color !== undefined) threeMat.color.set(matData.color);
    if (matData.metalness !== undefined) threeMat.metalness = Number(matData.metalness);
    if (matData.roughness !== undefined) threeMat.roughness = Number(matData.roughness);
    if (matData.opacity !== undefined) {
        threeMat.opacity = Number(matData.opacity);
        threeMat.transparent = Boolean(matData.transparent || threeMat.opacity < 1);
    } else if (matData.transparent !== undefined) {
        threeMat.transparent = Boolean(matData.transparent);
    }
    if (matData.emissive !== undefined) threeMat.emissive.set(matData.emissive);
    if (matData.emissiveIntensity !== undefined) threeMat.emissiveIntensity = Number(matData.emissiveIntensity);
    if (matData.wireframe !== undefined) threeMat.wireframe = Boolean(matData.wireframe);
    if (matData.side !== undefined) {
        threeMat.side = matData.side === 'double' ? THREE.DoubleSide : THREE.FrontSide;
    }
    threeMat.needsUpdate = true;
    if (resourceResolver) {
        applyMaterialMaps(threeMat, matData, resourceResolver);
    }
}
