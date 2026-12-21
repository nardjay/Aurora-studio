/**
 * Helpers.js - Shared utility functions for Aurora 3D Engine.
 */

export function generateId(prefix = 'obj') {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
    }
    return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function deepClone(value) {
    if (value === null || typeof value !== 'object') return value;
    if (value instanceof Date) return new Date(value.getTime());
    if (value instanceof ArrayBuffer) return value.slice(0);
    if (ArrayBuffer.isView(value)) {
        return new value.constructor(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
    }
    if (Array.isArray(value)) return value.map(deepClone);
    const out = {};
    for (const [k, v] of Object.entries(value)) {
        out[k] = deepClone(v);
    }
    return out;
}

/** Remap asset IDs stored by entities when cloning/importing a project. */
export function remapProjectAssetReferences(project, assetIds) {
    for (const scene of project?.scenes || []) {
        for (const entity of scene.entities || []) {
            if (entity.modelAssetId && assetIds.has(entity.modelAssetId)) {
                entity.modelAssetId = assetIds.get(entity.modelAssetId);
            }
            if (entity.audio?.assetId && assetIds.has(entity.audio.assetId)) {
                entity.audio.assetId = assetIds.get(entity.audio.assetId);
            }
            for (const key of ['mapAssetId', 'normalMapAssetId', 'roughnessMapAssetId', 'metalnessMapAssetId']) {
                const id = entity.material?.[key];
                if (id && assetIds.has(id)) entity.material[key] = assetIds.get(id);
            }
        }
    }
    return project;
}

export function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
}

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function degToRad(deg) {
    return deg * DEG2RAD;
}

export function radToDeg(rad) {
    return rad * RAD2DEG;
}

export function roundTo(num, decimals = 3) {
    const f = Math.pow(10, decimals);
    return Math.round(num * f) / f;
}

export function sanitizeFilename(name) {
    return String(name || 'untitled')
        .trim()
        .replace(/[^a-zA-Z0-9._-]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'untitled';
}

export function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
    }, 250);
}

export function downloadText(text, filename, mime = 'application/json') {
    const blob = new Blob([text], { type: mime });
    downloadBlob(blob, filename);
}

export function debounce(fn, delay = 120) {
    let timer = null;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}

export function safeJsonParse(str, fallback = null) {
    try {
        return JSON.parse(str);
    } catch {
        return fallback;
    }
}

export function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
}

export function base64ToArrayBuffer(base64) {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

export function getFileExtension(filename) {
    const idx = String(filename || '').lastIndexOf('.');
    return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : '';
}

export function isEditableElement(el) {
    if (!el) return false;
    const tag = el.tagName ? el.tagName.toLowerCase() : '';
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
}
