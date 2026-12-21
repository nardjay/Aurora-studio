/**
 * AssetBrowser.js - Local asset manager with a folder tree for models, textures, and audio.
 */

import { escapeHtml, formatBytes, getFileExtension } from '../utils/Helpers.js';
import { icon } from './Icons.js';

export class AssetBrowser {
    constructor(container, engine, editor) {
        this.container = container;
        this.engine = engine;
        this.editor = editor;
        this.filter = 'all';
        this.currentFolder = null; // null = All Assets (no folder filtering)
        this.render();
    }

    /** Assets visible under the current type filter + folder selection. */
    _getFiltered() {
        const all = this.engine.projectManager.assets;
        let filtered = this.filter === 'all' ? all : all.filter((a) => a.type === this.filter);
        if (this.currentFolder) {
            const prefix = this.currentFolder + '/';
            filtered = filtered.filter((a) => {
                const f = a.folder || '/';
                return f === this.currentFolder || f.startsWith(prefix);
            });
        }
        return filtered;
    }

    /** Number of assets inside a folder subtree (exact + descendants). */
    _countIn(path) {
        const prefix = path + '/';
        return this.engine.projectManager.assets.filter((a) => {
            const f = a.folder || '/';
            return f === path || f.startsWith(prefix);
        }).length;
    }

    /** Relative child path for a new folder created under the current folder. */
    _childPath(name) {
        const base = (this.currentFolder || '').replace(/\/+$/, '');
        return `${base}/${name}`;
    }

    render() {
        const pm = this.engine.projectManager;
        const all = pm.assets;
        const folders = pm.getAssetFolders();
        const filtered = this._getFiltered();

        // If the selected folder disappeared (deleted elsewhere), fall back to All Assets.
        if (this.currentFolder && !folders.includes(this.currentFolder)) {
            this.currentFolder = null;
        }

        const treeItem = ({ path, label, depth, count, isRoot }) => `
            <div class="asset-tree-item ${this.currentFolder === path ? 'active' : ''}"
                 data-folder="${escapeHtml(path || '')}"
                 style="padding-left:${6 + depth * 12}px"
                 title="${escapeHtml(path || 'All Assets')}">
                ${icon(isRoot ? 'grid' : 'folder', 13)}
                <span class="tree-label">${escapeHtml(label)}</span>
                <span class="tree-count">${count}</span>
                ${isRoot ? '' : `
                <span class="asset-tree-actions">
                    <button class="icon-btn btn-fold-ren" data-folder="${escapeHtml(path)}" title="Rename folder">${icon('edit', 12)}</button>
                    <button class="icon-btn btn-fold-del" data-folder="${escapeHtml(path)}" title="Delete folder">${icon('close', 12)}</button>
                </span>`}
            </div>
        `;

        const treeItems = [
            treeItem({ path: null, label: 'All Assets', depth: 0, count: all.length, isRoot: true }),
            ...folders.map((path) => {
                const parts = path.split('/').filter(Boolean);
                return treeItem({
                    path,
                    label: parts[parts.length - 1],
                    depth: parts.length,
                    count: this._countIn(path),
                    isRoot: false
                });
            })
        ].join('');

        // Breadcrumb: All Assets / segment / segment …
        const crumbSegs = (this.currentFolder || '').split('/').filter(Boolean);
        let acc = '';
        const crumbs = crumbSegs.map((seg) => {
            acc += '/' + seg;
            const target = acc;
            return `<span class="crumb-sep">/</span><button data-folder="${escapeHtml(target)}">${escapeHtml(seg)}</button>`;
        }).join('');

        const emptyText = this.currentFolder
            ? '<strong>This folder is empty</strong><span>Import files here, or drag assets from All Assets onto this folder.</span>'
            : '<strong>Asset library is empty</strong><span>Import a model, texture, or audio file to get started.</span>';

        this.container.innerHTML = `
            <div class="asset-toolbar">
                <div class="asset-filters">
                    ${['all', 'model', 'texture', 'audio'].map((f) => `
                        <button class="chip-btn ${this.filter === f ? 'active' : ''}" data-filter="${f}">${f.toUpperCase()}</button>
                    `).join('')}
                </div>
                <div class="asset-actions">
                    <label class="btn-primary btn-sm file-btn">
                        + Import Asset
                        <input id="asset-file-input" type="file" multiple accept=".glb,.gltf,.obj,.png,.jpg,.jpeg,.webp,.mp3,.wav,.ogg" hidden />
                    </label>
                </div>
            </div>
            <div class="asset-browser-body">
                <div class="asset-tree">
                    <div class="asset-tree-head">
                        <span>Folders</span>
                        <button class="icon-btn btn-fold-new" title="New folder">${icon('plus', 12)}</button>
                    </div>
                    ${treeItems}
                </div>
                <div class="asset-pane">
                    ${this.currentFolder ? `
                    <div class="asset-crumb">
                        <button data-folder="">All Assets</button>${crumbs}
                    </div>` : ''}
                    <div class="asset-grid">
                        ${filtered.length === 0 ? `<div class="asset-empty">${emptyText}</div>` : filtered.map((a) => `
                            <div class="asset-card" draggable="true" data-id="${escapeHtml(a.id)}" title="Drag to viewport to spawn, or onto a folder to move">
                                <div class="asset-icon">${icon(a.type === 'model' ? 'cube' : a.type === 'texture' ? 'image' : 'audio', 22)}</div>
                                <div class="asset-meta">
                                    <div class="asset-name">${escapeHtml(a.name)}</div>
                                    <div class="asset-sub">${escapeHtml(a.type)} &bull; ${formatBytes(a.size)}</div>
                                </div>
                                <div class="asset-card-btns">
                                    ${a.type === 'audio' ? `<button class="icon-btn btn-aud-prev" data-id="${escapeHtml(a.id)}" title="Play preview">${icon('play', 14)}</button>` : ''}
                                    ${a.type === 'model' ? `<button class="icon-btn btn-mod-spawn" data-id="${escapeHtml(a.id)}" title="Spawn in scene">+</button>` : ''}
                                    <button class="icon-btn btn-ast-ren" data-id="${escapeHtml(a.id)}" title="Rename">${icon('edit', 14)}</button>
                                    <button class="icon-btn btn-ast-del" data-id="${escapeHtml(a.id)}" title="Delete">${icon('close', 14)}</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>
        `;

        this._bindTreeEvents();
        this._bindGridEvents();
    }

    _bindTreeEvents() {
        const pm = this.engine.projectManager;

        // Select folder (click on item or breadcrumb segment)
        this.container.querySelectorAll('.asset-tree-item, .asset-crumb button').forEach((el) => {
            el.addEventListener('click', (e) => {
                if (e.target.closest('.btn-fold-ren, .btn-fold-del')) return;
                const folder = el.dataset.folder || null;
                this.currentFolder = folder || null;
                this.render();
            });
        });

        // New folder
        this.container.querySelector('.btn-fold-new')?.addEventListener('click', async () => {
            const name = prompt('New folder name:');
            if (!name || !name.trim()) return;
            const path = await pm.createAssetFolder(this._childPath(name.trim()));
            if (path) this.currentFolder = path;
            this.render();
        });

        // Rename folder
        this.container.querySelectorAll('.btn-fold-ren').forEach((btn) => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const oldPath = btn.dataset.folder;
                const current = oldPath.split('/').filter(Boolean).pop();
                const next = prompt('Rename folder:', current);
                if (!next || !next.trim() || next.trim() === current) return;
                const parentPath = oldPath.split('/').slice(0, -1).join('/');
                const newPath = await pm.renameAssetFolder(oldPath, `${parentPath}/${next.trim()}`);
                if (newPath && this.currentFolder === oldPath) this.currentFolder = newPath;
                this.render();
            });
        });

        // Delete folder (contents move to parent)
        this.container.querySelectorAll('.btn-fold-del').forEach((btn) => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const path = btn.dataset.folder;
                if (!confirm(`Delete folder "${path.split('/').filter(Boolean).pop()}"? Its assets move to the parent folder.`)) return;
                if (this.currentFolder && (this.currentFolder === path || this.currentFolder.startsWith(path + '/'))) {
                    this.currentFolder = null;
                }
                await pm.deleteAssetFolder(path);
                this.render();
            });
        });

        // Drag-and-drop assets onto folders
        this.container.querySelectorAll('.asset-tree-item').forEach((item) => {
            item.addEventListener('dragover', (e) => {
                if (!e.dataTransfer.types.includes('text/aurora-asset-id')) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                item.classList.add('drop-target');
            });
            item.addEventListener('dragleave', () => item.classList.remove('drop-target'));
            item.addEventListener('drop', async (e) => {
                e.preventDefault();
                item.classList.remove('drop-target');
                const assetId = e.dataTransfer.getData('text/aurora-asset-id');
                if (!assetId) return;
                await pm.moveAsset(assetId, item.dataset.folder || '/');
                this.render();
            });
        });
    }

    _bindGridEvents() {
        this.container.querySelectorAll('.chip-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                this.filter = btn.dataset.filter;
                this.render();
            });
        });

        const fileInput = this.container.querySelector('#asset-file-input');
        fileInput?.addEventListener('change', async (e) => {
            const files = Array.from(e.target.files || []);
            for (const file of files) {
                await this._importFile(file);
            }
            e.target.value = '';
        });

        this.container.querySelectorAll('.asset-card').forEach((card) => {
            card.addEventListener('dragstart', (e) => {
                e.dataTransfer.setData('text/aurora-asset-id', card.dataset.id);
            });
        });

        this.container.querySelectorAll('.btn-mod-spawn').forEach((btn) => {
            btn.addEventListener('click', () => this.editor.spawnAssetIntoScene(btn.dataset.id));
        });

        this.container.querySelectorAll('.btn-aud-prev').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const asset = this.engine.projectManager.getAsset(btn.dataset.id);
                if (!asset) return;
                if (!this.engine.audio.hasBuffer(asset.id)) {
                    await this.engine.audio.decodeAssetBuffer(asset.id, asset.data);
                }
                this.engine.audio.playAsset(asset.id, { volume: 0.7 });
            });
        });

        this.container.querySelectorAll('.btn-ast-ren').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const asset = this.engine.projectManager.getAsset(btn.dataset.id);
                if (!asset) return;
                const next = prompt('Rename asset:', asset.name);
                if (next && next.trim()) {
                    await this.engine.projectManager.renameAsset(asset.id, next.trim());
                }
            });
        });

        this.container.querySelectorAll('.btn-ast-del').forEach((btn) => {
            btn.addEventListener('click', async () => {
                if (!confirm('Delete this asset from project?')) return;
                await this.engine.projectManager.deleteAsset(btn.dataset.id);
            });
        });
    }

    async _importFile(file) {
        const ext = getFileExtension(file.name);
        let type = 'other';
        if (['glb', 'gltf', 'obj'].includes(ext)) type = 'model';
        else if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) type = 'texture';
        else if (['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) type = 'audio';

        const data = await file.arrayBuffer();
        const asset = await this.engine.projectManager.addAsset({
            name: file.name,
            type,
            folder: this.currentFolder || '/',
            mimeType: file.type || 'application/octet-stream',
            data
        });

        if (type === 'audio') {
            await this.engine.audio.decodeAssetBuffer(asset.id, data);
        }

        this.editor.toast(`Imported asset: ${file.name}`);
    }
}
