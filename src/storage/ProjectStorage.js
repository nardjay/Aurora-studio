/**
 * ProjectStorage.js - Persists projects and binary assets in IndexedDB, with a
 * session-memory fallback when the existing database can be read and migrated.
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

    async _activateMemoryFallback(cause) {
        if (this._memoryMode) return;
        // Preserve existing records before switching modes. If they cannot be
        // read, fail the operation rather than silently hiding persisted data.
        try {
            const [projects, assets, meta] = await Promise.all([
                this.db.getAll('projects'), this.db.getAll('assets'), this.db.getAll('meta')
            ]);
            for (const project of projects) this._memProjects.set(project.id, project);
            for (const asset of assets) this._memAssets.set(asset.id, asset);
            for (const record of meta) this._memMeta.set(record.key, record.value);
            this._memoryMode = true;
            this.logger?.warn(`IndexedDB operation failed; using migrated session memory storage: ${cause.message}`);
        } catch {
            throw cause;
        }
    }

    async saveProject(project) {
        const record = { ...project, updatedAt: Date.now() };
        if (this._memoryMode) {
            this._memProjects.set(record.id, record);
            return record;
        }
        try { return await this.db.put('projects', record); }
        catch (err) {
            await this._activateMemoryFallback(err);
            this._memProjects.set(record.id, record);
            return record;
        }
    }

    async getProject(id) {
        if (this._memoryMode) return this._memProjects.get(id) || null;
        try { return await this.db.get('projects', id); }
        catch (err) {
            await this._activateMemoryFallback(err);
            return this._memProjects.get(id) || null;
        }
    }

    async listProjects() {
        let list;
        if (this._memoryMode) list = Array.from(this._memProjects.values());
        else {
            try { list = await this.db.getAll('projects'); }
            catch (err) {
                await this._activateMemoryFallback(err);
                list = Array.from(this._memProjects.values());
            }
        }
        return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }

    async deleteProject(id) {
        const assets = await this.listProjectAssets(id);
        for (const asset of assets) await this.deleteAsset(asset.id);
        if (this._memoryMode) {
            this._memProjects.delete(id);
            return true;
        }
        try { return await this.db.delete('projects', id); }
        catch (err) {
            await this._activateMemoryFallback(err);
            this._memProjects.delete(id);
            return true;
        }
    }

    async saveAsset(asset) {
        if (this._memoryMode) {
            this._memAssets.set(asset.id, asset);
            return asset;
        }
        try { return await this.db.put('assets', asset); }
        catch (err) {
            await this._activateMemoryFallback(err);
            this._memAssets.set(asset.id, asset);
            return asset;
        }
    }

    async getAsset(id) {
        if (this._memoryMode) return this._memAssets.get(id) || null;
        try { return await this.db.get('assets', id); }
        catch (err) {
            await this._activateMemoryFallback(err);
            return this._memAssets.get(id) || null;
        }
    }

    async listProjectAssets(projectId) {
        if (this._memoryMode) {
            return Array.from(this._memAssets.values()).filter((asset) => asset.projectId === projectId);
        }
        try { return await this.db.getByIndex('assets', 'projectId', projectId); }
        catch (err) {
            await this._activateMemoryFallback(err);
            return Array.from(this._memAssets.values()).filter((asset) => asset.projectId === projectId);
        }
    }

    async deleteAsset(id) {
        if (this._memoryMode) {
            this._memAssets.delete(id);
            return true;
        }
        try { return await this.db.delete('assets', id); }
        catch (err) {
            await this._activateMemoryFallback(err);
            this._memAssets.delete(id);
            return true;
        }
    }

    async listPersonalToolboxModels() {
        let records;
        if (this._memoryMode) records = Array.from(this._memMeta, ([key, value]) => ({ key, value }));
        else {
            try { records = await this.db.getAll('meta'); }
            catch (err) {
                await this._activateMemoryFallback(err);
                records = Array.from(this._memMeta, ([key, value]) => ({ key, value }));
            }
        }
        return records.filter(record => record.key?.startsWith('toolboxModel:')).map(record => record.value).filter(Boolean);
    }

    async savePersonalToolboxModel(model) {
        const record = { key: `toolboxModel:${model.id}`, value: model };
        if (this._memoryMode) {
            this._memMeta.set(record.key, record.value);
            return model;
        }
        try { await this.db.put('meta', record); }
        catch (err) {
            await this._activateMemoryFallback(err);
            this._memMeta.set(record.key, record.value);
        }
        return model;
    }

    async deletePersonalToolboxModel(modelId) {
        const key = `toolboxModel:${modelId}`;
        if (this._memoryMode) {
            this._memMeta.delete(key);
            return true;
        }
        try { return await this.db.delete('meta', key); }
        catch (err) {
            await this._activateMemoryFallback(err);
            this._memMeta.delete(key);
            return true;
        }
    }

    async setLastProjectId(projectId) {
        if (this._memoryMode) {
            this._memMeta.set('lastProjectId', projectId);
            return;
        }
        try { await this.db.put('meta', { key: 'lastProjectId', value: projectId }); }
        catch (err) {
            await this._activateMemoryFallback(err);
            this._memMeta.set('lastProjectId', projectId);
        }
    }

    async getLastProjectId() {
        if (this._memoryMode) return this._memMeta.get('lastProjectId') || null;
        try {
            const record = await this.db.get('meta', 'lastProjectId');
            return record ? record.value : null;
        } catch (err) {
            await this._activateMemoryFallback(err);
            return this._memMeta.get('lastProjectId') || null;
        }
    }
}
