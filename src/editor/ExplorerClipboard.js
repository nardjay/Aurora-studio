import { deepClone } from '../utils/Helpers.js';

export class ExplorerClipboard {
    constructor(scene, scripts) {
        this.scene = scene;
        this.scripts = scripts;
        this.entry = null;
    }

    roots(ids) {
        const selected = new Set(ids);
        return [...selected].filter(id => {
            let entity = this.scene.getEntity(id);
            if (!entity) return false;
            const seen = new Set();
            while (entity.parentId && !seen.has(entity.parentId)) {
                if (selected.has(entity.parentId)) return false;
                seen.add(entity.parentId);
                entity = this.scene.getEntity(entity.parentId);
                if (!entity) break;
            }
            return true;
        });
    }

    capture(ids, cut = false) {
        const roots = this.roots(ids);
        if (!roots.length) return false;
        const snapshot = id => ({
            entity: deepClone(this.scene.getEntity(id)),
            children: this.scene.getChildren(id).map(child => snapshot(child.id))
        });
        const trees = roots.map(snapshot);
        const scripts = new Map();
        const collect = tree => {
            for (const id of tree.entity.scripts || []) {
                const script = this.scripts.getScript(id);
                if (script) scripts.set(id, deepClone(script));
            }
            tree.children.forEach(collect);
        };
        trees.forEach(collect);
        this.entry = { cut, roots, trees, scripts, sceneId: this.scene.sceneId };
        return true;
    }

    paste(parentId = null) {
        const entry = this.entry;
        if (!entry || (parentId && !this.scene.getEntity(parentId))) return [];
        if (entry.cut) {
            if (entry.sceneId !== this.scene.sceneId || entry.roots.some(id => !this.scene.getEntity(id))) return [];
            let cursor = parentId;
            const seen = new Set();
            while (cursor && !seen.has(cursor)) {
                if (entry.roots.includes(cursor)) return [];
                seen.add(cursor);
                cursor = this.scene.getEntity(cursor)?.parentId;
            }
            const moved = entry.roots.filter(id => this.scene.reparentEntity(id, parentId));
            if (moved.length) this.entry = null;
            return moved;
        }
        const scriptIds = new Map();
        const clone = (tree, parent, isRoot) => {
            const data = deepClone(tree.entity);
            delete data.id;
            data.parentId = parent;
            if (isRoot) data.name += ' Copy';
            data.scripts = (data.scripts || []).flatMap(id => {
                const source = entry.scripts.get(id);
                if (!source) return [];
                if (!scriptIds.has(id)) scriptIds.set(id, this.scripts.createScript(source.name, source.source).id);
                return [scriptIds.get(id)];
            });
            const created = this.scene.createEntity(data.type, data);
            tree.children.forEach(child => clone(child, created.id, false));
            return created.id;
        };
        return entry.trees.map(tree => clone(tree, parentId, true));
    }
}
