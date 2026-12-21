/**
 * ProjectStorage.js - Persists projects and binary assets inside IndexedDB (with memory fallback).
 */

import { Database } from './Database.js';

export class ProjectStorage {
    constructor(logger = null) {
        this.logger = logger;
        this.db = new Database();
        this._memoryMode = typeof indexedDB === 'undefined';
        this._memProjects = new Map();
        this._memAssets = new Map();
        this._memMeta = new Map();
    }

    async saveProject(project) {
        const record = { ...project, updatedAt: Date.now() };
        if (this._memoryMode) {
            this._memProjects.set(record.id, record);
            return record;
        }
        try {
            return await this.db.put('projects', record);
        } catch (err) {
            this.logger?.warn(`IndexedDB unavailable, falling back to memory storage: ${err.message}`);
            this._memoryMode = true;
            this._memProjects.set(record.id, record);
            return record;
        }
    }

    async getProject(id) {
        if (this._memoryMode) return this._memProjects.get(id) || null;
        return this.db.get('projects', id);
    }

    async listProjects() {
        if (this._memoryMode) {
            return Array.from(this._memProjects.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        }
        const list = await this.db.getAll('projects');
        return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }

    async deleteProject(id) {
        const assets = await this.listProjectAssets(id);
        for (const a of assets) {
            await this.deleteAsset(a.id);
        }
        if (this._memoryMode) {
            this._memProjects.delete(id);
            return true;
        }
        return this.db.delete('projects', id);
    }

    async saveAsset(asset) {
        if (this._memoryMode) {
            this._memAssets.set(asset.id, asset);
            return asset;
        }
        return this.db.put('assets', asset);
    }

    async getAsset(id) {
        if (this._memoryMode) return this._memAssets.get(id) || null;
        return this.db.get('assets', id);
    }

    async listProjectAssets(projectId) {
        if (this._memoryMode) {
            return Array.from(this._memAssets.values()).filter((a) => a.projectId === projectId);
        }
        return this.db.getByIndex('assets', 'projectId', projectId);
    }

    async deleteAsset(id) {
        if (this._memoryMode) {
            this._memAssets.delete(id);
            return true;
        }
        return this.db.delete('assets', id);
    }

    async setLastProjectId(projectId) {
        if (this._memoryMode) {
            this._memMeta.set('lastProjectId', projectId);
            return;
        }
        await this.db.put('meta', { key: 'lastProjectId', value: projectId });
    }

    async getLastProjectId() {
        if (this._memoryMode) return this._memMeta.get('lastProjectId') || null;
        const rec = await this.db.get('meta', 'lastProjectId');
        return rec ? rec.value : null;
    }
}
