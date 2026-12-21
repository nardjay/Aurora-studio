import { SCRIPT_TEMPLATES } from '../scripting/ScriptManager.js?v=script-templates1';
import { ProfilerPanel } from './ProfilerPanel.js?v=heavy-metrics1';
import { ExplorerClipboard } from './ExplorerClipboard.js?v=clipboard10';
import { StudioMenu } from './StudioMenu.js?v=pizza-tycoon1';
import { icon } from './Icons.js';
/**
 * Editor.js - Master editor shell connecting toolbar, viewport, hierarchy, inspector, bottom drawer, shortcuts, and modals.
 */

import { Viewport } from './Viewport.js?v=worldoutline1';
import { HierarchyPanel } from './Hierarchy.js?v=useful-insert1';
import { InspectorPanel } from './Inspector.js?v=dirty-properties1';
import { AssetBrowser } from './AssetBrowser.js?v=studio3';
import { Toolbox } from './Toolbox.js?v=toolbox27';
import { Toolbar } from './Toolbar.js?v=water-insert1';
import { ScriptEditorPanel } from './ScriptEditor.js?v=broadcast1';
import { AnimationPanel } from './AnimationPanel.js';
import { escapeHtml, isEditableElement } from '../utils/Helpers.js';

export class Editor {
    constructor(engine, domRefs) {
        this.engine = engine;
        this.dom = domRefs;
        this.selectedIds = [];
        this.selectedService = null;
        this.explorerClipboard = new ExplorerClipboard(engine.sceneManager, engine.scriptManager);
        this.activeBottomTab = 'console';
        this.activeScriptId = null;
        this.dirtyScripts = new Set();
        this.scriptExpanded = false;
        this.openScriptIds = [];
        this.activeDocument = null;
        this.documentTabs = document.getElementById('document-tabs');
        this.scriptDocument = document.getElementById('script-document');

        this.viewport = new Viewport(engine, domRefs.viewportContainer, this);
        this.profiler = new ProfilerPanel(this);
        this.toolbar = new Toolbar(domRefs.toolbarContainer, engine, this);
        this.hierarchy = new HierarchyPanel(domRefs.hierarchyContainer, engine, this);
        this.inspector = new InspectorPanel(domRefs.inspectorContainer, engine, this);
        this.assetBrowser = new AssetBrowser(domRefs.bottomBody, engine, this);
        this.scriptEditor = null;
        this.animationPanel = null;
        this.toolbox = null;

        this.renderDocumentTabs();
        this._bindEngineEvents();
        this._bindShortcuts();
        this._bindBottomTabs();
        this._bindResizers();
        this._bindConsoleStream();
        this._renderBottomTab();
        this.studioMenu = new StudioMenu(this);
    }

    _bindEngineEvents() {
        const e = this.engine.events;
        e.on('scene:changed', () => {
            if (this.engine.runtime.state !== 'stopped') return;
            this.selectedIds = this.selectedIds.filter((id) => this.engine.sceneManager.entities.has(id));
            this.viewport.updateSelectionVisuals(this.selectedIds);
            this.hierarchy.render();
            this.inspector.render();
            this.toolbar.render();
        });
        e.on('entity:transformed', change => {
            if (!change || typeof change !== 'object') return;
            this.inspector.syncTransformFields(change.id, change.fields || []);
        });
        e.on('undo:changed', () => this.toolbar.render());
        e.on('project:changed', () => {
            this.toolbar.render();
            if (this.activeBottomTab === 'toolbox') this.toolbox?.render();
        });
        e.on('assets:changed', () => {
            this.hierarchy?.render();
            if (this.activeBottomTab === 'assets') this.assetBrowser?.render();
            this.inspector.render();
        });
        e.on('stats:updated', (stats) => {
            if (!this.dom.statsBar) return;
            const memTxt = stats.memory ? ` | Heap ${stats.memory.usedJSHeapMB} MB` : '';
            this.dom.statsBar.textContent =
                `FPS ${stats.fps} | ${stats.frameTimeMs} ms | Draws ${stats.drawCalls} | Tris ${stats.triangles.toLocaleString()} | Objects ${stats.objectCount}${memTxt}`;
        });
    }

    _bindShortcuts() {
        window.addEventListener('keydown', (e) => {
            // While RMB navigation is active, W/A/S/D/Q/E/Shift belong to the camera, not editor hotkeys.
            if (this.engine.editorCamera.flying) return;
            if (document.querySelector('.studio-dialog-backdrop, .explorer-menu-backdrop')) return;
            if (isEditableElement(e.target)) return;
            if (this.engine.runtime.state === 'stopped' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i' && !e.shiftKey) {
                e.preventDefault();
                this.hierarchy.openInsertForSelection();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'x') {
                e.preventDefault();
                if (this.studioMenu?.layout.focus || this.studioMenu?.layout.explorer === false) {
                    this.studioMenu.layout.focus = false;
                    this.studioMenu.layout.explorer = true;
                    this.studioMenu.apply();
                }
                this.hierarchy.focusSearch();
                return;
            }
            if (this.engine.runtime.state !== 'stopped') return;
            const viewPresets = { Numpad1: 'front', Numpad3: 'right', Numpad7: 'top', Numpad5: 'iso' };
            if (viewPresets[e.code]) {
                e.preventDefault();
                this.engine.editorCamera.setViewPreset(viewPresets[e.code]);
                return;
            }

            if (e.key === 'F2' && this.selectedIds.length) {
                e.preventDefault();
                this.hierarchy.startRename(this.selectedIds.at(-1));
                return;
            }
            if ((e.ctrlKey || e.metaKey) && ['x','c','v'].includes(e.key.toLowerCase())) {
                const key = e.key.toLowerCase();
                if (key === 'v' && this.explorerClipboard.entry) {
                    e.preventDefault();
                    const selected = this.selectedIds.at(-1);
                    const parent = e.shiftKey ? selected || null : this.engine.sceneManager.getEntity(selected)?.parentId || null;
                    this.pasteExplorer(parent);
                } else if (key !== 'v' && this.selectedIds.length) {
                    e.preventDefault();
                    this.copyExplorer(key === 'x');
                }
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                this.engine.projectManager.saveCurrentProject().then(() => this.toast('Project saved.'));
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                if (e.shiftKey) this.engine.performRedo();
                else this.engine.performUndo();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                this.engine.performRedo();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
                e.preventDefault();
                this.groupSelected(e.shiftKey ? 'folder' : 'modelGroup');
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
                e.preventDefault();
                this.ungroupSelected();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
                e.preventDefault();
                this.duplicateSelected();
                return;
            }

            if (this.activeDocument !== null || e.ctrlKey || e.metaKey || e.altKey) return;
            const modes = { q: 'select', '1': 'translate', w: 'translate', '2': 'rotate', e: 'rotate', '3': 'scale', r: 'scale' };
            const mode = modes[e.key.toLowerCase()];
            if (mode) {
                e.preventDefault();
                this.viewport.gizmo.setMode(mode);
                this.toolbar.render();
                return;
            }
            const nudges = {
                ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0],
                ArrowUp: [0, 0, -1], ArrowDown: [0, 0, 1],
                PageUp: [0, 1, 0], PageDown: [0, -1, 0]
            };
            if (nudges[e.key] && this.selectedIds.length) {
                e.preventDefault();
                const step = e.shiftKey ? 1 : 0.1;
                for (const id of this.selectedIds) {
                    const entity = this.engine.sceneManager.getEntity(id);
                    if (!entity || entity.locked) continue;
                    const delta = nudges[e.key];
                    const position = entity.position.map((v, i) => Math.round((v + delta[i] * step) * 1000) / 1000);
                    this.engine.sceneManager.updateEntity(id, { position });
                }
                this.viewport.updateSelectionVisuals(this.selectedIds);
                this.inspector.render();
                this.engine.recordUndoSnapshot('Nudge Object');
                return;
            }
            switch (e.key.toLowerCase()) {
                case 'w':
                    this.viewport.gizmo.setMode('translate');
                    this.toolbar.render();
                    break;
                case 'e':
                    this.viewport.gizmo.setMode('rotate');
                    this.toolbar.render();
                    break;
                case 'r':
                    this.viewport.gizmo.setMode('scale');
                    this.toolbar.render();
                    break;
                case 'g':
                    this.viewport.setGridVisible(!this.viewport.gridHelper.visible);
                    this.toolbar.render();
                    break;
                case 'f':
                    this.focusSelected();
                    break;
                case 'delete':
                case 'backspace':
                    if (this.selectedIds.length > 0) this.deleteSelected();
                    break;
            }
        });
    }

    groupSelected(type = 'modelGroup') {
        if (this.engine.runtime.state !== 'stopped' || !this.selectedIds.length) return;
        const sm = this.engine.sceneManager;
        const selected = new Set(this.selectedIds);
        const roots = this.selectedIds.map(id => sm.getEntity(id)).filter(entity => {
            if (!entity) return false;
            for (let p = entity.parentId; p; p = sm.getEntity(p)?.parentId) {
                if (selected.has(p)) return false;
            }
            return true;
        });
        if (!roots.length) return;
        const parentId = roots.every(e => e.parentId === roots[0].parentId) ? roots[0].parentId : null;
        const parent = parentId ? sm.getObject3D(parentId) : null;
        const center = sm.getObject3D(roots[0].id).position.clone().set(0, 0, 0);
        for (const entity of roots) {
            const obj = sm.getObject3D(entity.id);
            const point = obj.getWorldPosition(center.clone());
            if (parent) parent.worldToLocal(point);
            center.add(point);
        }
        center.multiplyScalar(1 / roots.length);
        const container = sm.createEntity(type, {
            name: type === 'folder' ? 'Folder' : 'Model', parentId, position: center.toArray()
        });
        for (const entity of roots) sm.reparentEntity(entity.id, container.id);
        this.selectEntity(container.id);
        this.hierarchy.setExpanded(container.id, true);
        this.engine.recordUndoSnapshot(type === 'folder' ? 'Group into Folder' : 'Group into Model');
    }

    ungroupSelected() {
        if (this.engine.runtime.state !== 'stopped') return;
        const sm = this.engine.sceneManager;
        const groups = this.selectedIds.map(id => sm.getEntity(id)).filter(e => e && ['group','modelGroup','folder'].includes(e.type));
        const moved = [];
        for (const group of groups) {
            for (const child of sm.getChildren(group.id)) {
                if (sm.reparentEntity(child.id, group.parentId)) moved.push(child.id);
            }
            sm.removeEntity(group.id);
        }
        if (!groups.length) return;
        this.clearSelection();
        moved.forEach((id, i) => this.selectEntity(id, i > 0));
        this.engine.recordUndoSnapshot('Ungroup');
    }

    createExplorerContainer(type, parentId = null) {
        if (this.engine.runtime.state !== 'stopped') return;
        const entity = this.engine.sceneManager.createEntity(type, {
            name: type === 'folder' ? 'Folder' : 'Model', parentId, position: [0, 0, 0]
        });
        this.selectEntity(entity.id);
        if (parentId) this.hierarchy.setExpanded(parentId, true);
        this.engine.recordUndoSnapshot('Create ' + entity.name);
    }

    renderDocumentTabs() {
        if (!this.documentTabs) return;
        const manager = this.engine.scriptManager;
        this.openScriptIds = this.openScriptIds.filter(id => manager.getScript(id));
        this.documentTabs.innerHTML = `
            <button class="document-tab ${this.activeDocument === null ? 'active' : ''}" data-scene-tab>${icon('cube', 15)} Scene View</button>
            ${this.openScriptIds.map(id => `
                <div class="document-tab ${this.activeDocument === id ? 'active' : ''}">
                    <button data-doc-id="${escapeHtml(id)}">${icon('code', 15)} <span>${escapeHtml(manager.getScript(id).name)}</span></button>
                    <button class="document-close" data-close-id="${escapeHtml(id)}" title="Close tab">${icon('close', 13)}</button>
                </div>`).join('')}`;
        this.documentTabs.querySelector('[data-scene-tab]').addEventListener('click', () => this.showScene());
        this.documentTabs.querySelectorAll('[data-doc-id]').forEach(button => {
            button.addEventListener('click', () => this.openScript(button.dataset.docId));
        });
        this.documentTabs.querySelectorAll('[data-close-id]').forEach(button => {
            button.addEventListener('click', () => {
                const id = button.dataset.closeId;
                this.openScriptIds = this.openScriptIds.filter(x => x !== id);
                if (this.activeDocument === id) {
                    const next = this.openScriptIds.at(-1);
                    if (next) this.openScript(next);
                    else this.showScene();
                } else this.renderDocumentTabs();
            });
        });
    }

    requestCreateScript({ parentId = null, storage = false, template = 'basic' } = {}) {
        if (this.engine.runtime.state !== 'stopped') return;
        const manager = this.engine.scriptManager;
        const scripts = manager.getAllScripts();
        let n = 1;
        while (scripts.some(s => s.name.toLowerCase() === `script${n}.js`)) n++;
        const { backdrop, close } = this.studioMenu.dialog('Create script', `
            <form class="create-script-form">
                <label for="create-script-name">Script name</label>
                <input id="create-script-name" type="text" value="Script${n}.js" maxlength="100" required autocomplete="off">
                <label for="create-script-template">Template</label>
                <select id="create-script-template">
                    ${Object.entries(SCRIPT_TEMPLATES).map(([key, definition]) => `<option value="${key}" ${key === template ? 'selected' : ''}>${escapeHtml(definition.label)}</option>`).join('')}
                </select>
                <div class="script-name-error" role="alert" hidden></div>
                <div class="menu-footer"><button type="button" class="script-small-btn create-cancel">Cancel</button>
                <button type="submit" class="btn-primary">Create</button></div>
            </form>`);
        const form = backdrop.querySelector('form');
        const input = form.querySelector('input');
        const error = form.querySelector('.script-name-error');
        form.querySelector('.create-cancel').addEventListener('click', close);
        input.addEventListener('input', () => { error.hidden = true; });
        form.addEventListener('submit', e => {
            e.preventDefault();
            const raw = input.value.trim();
            const name = raw.replace(/\.js$/i, '') + '.js';
            let message = '';
            if (!raw || !name.slice(0, -3).trim() || /[\\/:*?"<>|]/.test(raw)) message = 'Enter a valid script name.';
            else if (scripts.some(s => s.name.toLowerCase() === name.toLowerCase())) message = 'A script with that name already exists.';
            if (message) { error.textContent = message; error.hidden = false; input.focus(); return; }
            if (parentId && !this.engine.sceneManager.getEntity(parentId)) { close(); return; }
            const templateKey = form.querySelector('#create-script-template').value;
            const script = manager.createScript(name, SCRIPT_TEMPLATES[templateKey]?.source || SCRIPT_TEMPLATES.basic.source);
            if (parentId) {
                const parent = this.engine.sceneManager.getEntity(parentId);
                this.engine.sceneManager.updateEntity(parentId, { scripts: [...(parent.scripts || []), script.id] });
                this.hierarchy.setExpanded(parentId, true);
            }
            this.dirtyScripts.add(script.id);
            if (storage) {
                this.hierarchy.services.expanded.add('scripts');
                this.selectService('script:' + script.id);
            }
            this.hierarchy.render();
            this.engine.recordUndoSnapshot('Create Script');
            close();
            this.openScript(script.id);
        });
        input.focus();
        input.setSelectionRange(0, input.value.length - 3);
    }

    openScript(id) {
        if (!this.engine.scriptManager.getScript(id)) return;
        if (!this.openScriptIds.includes(id)) this.openScriptIds.push(id);
        this.activeScriptId = id;
        this.activeDocument = id;
        this.scriptDocument.hidden = false;
        this.scriptDocument.innerHTML = '';
        this.documentScriptEditor = new ScriptEditorPanel(this.scriptDocument, this.engine, this);
        this.renderDocumentTabs();
    }

    showScene() {
        this.activeDocument = null;
        document.querySelector('.editor-shell').classList.remove('focus-document');
        this.scriptDocument.hidden = true;
        this.scriptDocument.innerHTML = '';
        this.documentScriptEditor = null;
        this.renderDocumentTabs();
        requestAnimationFrame(() => this.engine.resize());
    }

    renderScriptLibrary() {
        const body = this.dom.bottomBody;
        const scripts = this.engine.scriptManager.getAllScripts();
        body.innerHTML = `
            <div class="script-library-toolbar"><strong>Project scripts</strong><button class="script-small-btn primary" id="library-new">${icon('plus', 15)} New Script</button></div>
            <div class="script-library-cards">
                ${scripts.length ? scripts.map(s => `<button class="library-script" data-library-id="${escapeHtml(s.id)}">${icon('code', 18)} <span>${escapeHtml(s.name)}</span></button>`).join('') : '<span class="muted-note">No scripts yet.</span>'}
            </div>`;
        body.querySelectorAll('[data-library-id]').forEach(button => {
            button.addEventListener('click', () => this.openScript(button.dataset.libraryId));
        });
        body.querySelector('#library-new').addEventListener('click', () => this.requestCreateScript());
    }

    _bindBottomTabs() {
        this.dom.bottomTabs?.querySelectorAll('.drawer-tab').forEach((btn) => {
            btn.addEventListener('click', () => {
                this.activeBottomTab = btn.dataset.tab;
                this.dom.bottomTabs.querySelectorAll('.drawer-tab').forEach((b) => b.classList.toggle('active', b === btn));
                this._renderBottomTab();
            });
        });
    }

    _renderBottomTab() {
        const body = this.dom.bottomBody;
        if (!body) return;
        this.dom.bottomDrawer.classList.remove('script-expanded', 'toolbox-expanded');
        if (this.activeBottomTab === 'toolbox') this.dom.bottomDrawer.classList.add('toolbox-expanded');
        requestAnimationFrame(() => this.engine.resize());
        if (this.activeBottomTab === 'assets') {
            this.assetBrowser = new AssetBrowser(body, this.engine, this);
        } else if (this.activeBottomTab === 'scripts') {
            this.renderScriptLibrary();
        } else if (this.activeBottomTab === 'animation') {
            this.animationPanel = new AnimationPanel(body, this.engine, this);
        } else if (this.activeBottomTab === 'toolbox') {
            if (this.toolbox) this.toolbox.render();
            else this.toolbox = new Toolbox(body, this.engine, this);
        } else if (this.activeBottomTab === 'console') {
            this._renderConsole();
        }
    }

    _bindConsoleStream() {
        this.engine.logger.subscribe(() => {
            if (this.activeBottomTab === 'console') this._renderConsole();
        });
    }

    _renderConsole() {
        const entries = this.engine.logger.getEntries();
        this.dom.bottomBody.innerHTML = `
            <div class="console-bar">
                <button id="con-clear" class="tb-btn">Clear Console</button>
                <span class="muted-note">${entries.length} log entries</span>
            </div>
            <div class="console-list">
                ${entries.length === 0 ? '<div class="muted-note">No log entries.</div>' : entries.slice(-100).reverse().map((e) => `
                    <div class="console-row level-${e.level}">
                        <span class="con-time">${escapeHtml(e.time)}</span>
                        <span class="con-lvl">[${e.level.toUpperCase()}]</span>
                        <span class="con-msg">${escapeHtml(e.message)}</span>
                    </div>
                `).join('')}
            </div>
        `;
        this.dom.bottomBody.querySelector('#con-clear')?.addEventListener('click', () => {
            this.engine.logger.clear();
            this._renderConsole();
        });
    }

    _bindResizers() {
        const leftHandle = this.dom.resizerLeft;
        const rightHandle = this.dom.resizerRight;
        const bottomHandle = this.dom.resizerBottom;

        if (leftHandle) {
            leftHandle.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                const onMove = (ev) => {
                    const w = Math.min(460, Math.max(220, ev.clientX));
                    this.dom.inspectorContainer.style.width = `${w}px`;
                    this.engine.resize();
                };
                const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
            });
        }

        if (rightHandle) {
            rightHandle.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                const onMove = (ev) => {
                    const w = Math.min(420, Math.max(180, window.innerWidth - ev.clientX));
                    this.dom.hierarchyContainer.style.width = `${w}px`;
                    this.engine.resize();
                };
                const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
            });
        }

        if (bottomHandle) {
            bottomHandle.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                const onMove = (ev) => {
                    const h = Math.min(420, Math.max(130, window.innerHeight - ev.clientY - 24));
                    this.dom.bottomDrawer.style.height = `${h}px`;
                    this.engine.resize();
                };
                const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
            });
        }
    }

    selectService(service) {
        this.selectedService = service;
        this.selectedIds = [];
        this.hierarchy.services.renderOverlay();
        this.viewport.updateSelectionVisuals([]);
        this.hierarchy.render();
        this.inspector.render();
    }

    copyExplorer(cut = false) {
        if (this.engine.runtime.state !== 'stopped') return;
        if (this.explorerClipboard.capture(this.selectedIds, cut)) this.hierarchy.render();
    }

    pasteExplorer(parentId = null) {
        if (this.engine.runtime.state !== 'stopped') return;
        const ids = this.explorerClipboard.paste(parentId);
        if (!ids.length) {
            this.toast('Nothing to paste here.', 'warn');
            return;
        }
        this.clearSelection();
        ids.forEach((id, index) => this.selectEntity(id, index > 0));
        this.engine.recordUndoSnapshot('Paste Objects');
    }

    selectEntity(id, additive = false) {
        this.selectedService = null;
        this.hierarchy.services.renderOverlay();
        if (additive) {
            if (this.selectedIds.includes(id)) {
                this.selectedIds = this.selectedIds.filter((x) => x !== id);
            } else {
                this.selectedIds.push(id);
            }
        } else {
            this.selectedIds = [id];
        }
        this.hierarchy.reveal(id);
        this.viewport.updateSelectionVisuals(this.selectedIds);
        this.hierarchy.render();
        this.hierarchy.scrollToEntity(id);
        this.inspector.render();
        if (this.activeBottomTab === 'animation') this.animationPanel?.render();
    }

    clearSelection() {
        this.selectedService = null;
        this.hierarchy.services.renderOverlay();
        this.selectedIds = [];
        this.viewport.updateSelectionVisuals([]);
        this.hierarchy.render();
        this.inspector.render();
    }

    focusSelected() {
        const id = this.selectedIds[this.selectedIds.length - 1];
        const obj = id ? this.engine.sceneManager.getObject3D(id) : null;
        this.engine.editorCamera.focusOnObject(obj);
    }

    duplicateSelected() {
        if (this.engine.runtime.state !== 'stopped') return;
        const clipboard = this.explorerClipboard;
        const previous = clipboard.entry;
        const selected = clipboard.roots(this.selectedIds);
        if (!selected.length) return;
        const parents = selected.map(id => this.engine.sceneManager.getEntity(id).parentId || null);
        let copies = [];
        try {
            for (let i = 0; i < selected.length; i++) {
                clipboard.capture([selected[i]]);
                copies.push(...clipboard.paste(parents[i]));
            }
        } finally { clipboard.entry = previous; }
        if (!copies.length) return;
        this.clearSelection();
        copies.forEach((id, i) => this.selectEntity(id, i > 0));
        this.engine.recordUndoSnapshot('Duplicate Objects');
    }

    deleteSelected() {
        if (this.engine.runtime.state !== 'stopped' || this.selectedIds.length === 0) return;
        const ids = [...this.selectedIds];
        this.selectedIds = [];
        for (const id of ids) {
            this.engine.sceneManager.removeEntity(id);
        }
        this.viewport.updateSelectionVisuals([]);
        this.hierarchy.render();
        this.inspector.render();
        this.engine.recordUndoSnapshot('Delete Object');
    }

    spawnAssetIntoScene(assetId) {
        const asset = this.engine.projectManager.getAsset(assetId);
        if (!asset) return;
        if (asset.type === 'model') {
            const ext = asset.name.split('.').pop().toLowerCase();
            const ent = this.engine.sceneManager.createEntity('model', {
                name: asset.name.replace(/\.[^.]+$/, ''),
                modelAssetId: asset.id,
                modelFormat: ext,
                position: [0, 0, 0]
            });
            this.selectEntity(ent.id, false);
            this.engine.recordUndoSnapshot(`Spawn ${ent.name}`);
            this.toast(`Spawned model: ${asset.name}`);
        } else if (asset.type === 'texture') {
            const selId = this.selectedIds[this.selectedIds.length - 1];
            const ent = selId ? this.engine.sceneManager.getEntity(selId) : null;
            if (ent && ent.material) {
                this.engine.sceneManager.updateEntity(selId, { material: { mapAssetId: asset.id } });
                this.inspector.render();
                this.toast(`Applied texture ${asset.name} to ${ent.name}`);
            } else {
                this.toast('Select a mesh object first to apply a texture.', 'warn');
            }
        } else if (asset.type === 'audio') {
            const selId = this.selectedIds[this.selectedIds.length - 1];
            if (selId) {
                this.engine.sceneManager.updateEntity(selId, {
                    audio: { enabled: true, assetId: asset.id, playOnStart: true }
                });
                this.inspector.render();
                this.toast(`Attached audio ${asset.name}`);
            }
        }
    }

    refreshPanels() {
        this.hierarchy.render();
        this.inspector.render();
        this.toolbar.render();
        this._renderBottomTab();
    }

    async openProjectsModal() {
        const projects = await this.engine.projectManager.listProjects();
        const modal = document.createElement('div');
        modal.className = 'modal-backdrop';
        modal.innerHTML = `
            <div class="modal-card">
                <div class="modal-header">
                    <h3>Local Projects (IndexedDB)</h3>
                    <button class="icon-btn modal-close">${icon('close', 14)}</button>
                </div>
                <div class="modal-body">
                    <div class="modal-actions-top">
                        <input id="new-proj-name" type="text" placeholder="New project name..." />
                        <button id="btn-create-proj" class="btn-primary">Create Project</button>
                    </div>
                    <div class="project-list">
                        ${projects.map((p) => `
                            <div class="project-row ${p.id === this.engine.projectManager.currentProject?.id ? 'active' : ''}">
                                <div>
                                    <div class="proj-name">${escapeHtml(p.name)}</div>
                                    <div class="proj-sub">${(p.scenes || []).length} scene(s) &bull; Updated ${new Date(p.updatedAt || Date.now()).toLocaleString()}</div>
                                </div>
                                <div class="proj-btns">
                                    <button class="tb-btn btn-p-open" data-id="${escapeHtml(p.id)}">Open</button>
                                    <button class="tb-btn btn-p-dup" data-id="${escapeHtml(p.id)}">Dup</button>
                                    <button class="tb-btn btn-p-ren" data-id="${escapeHtml(p.id)}">Rename</button>
                                    <button class="tb-btn btn-danger btn-p-del" data-id="${escapeHtml(p.id)}">Del</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const close = () => modal.remove();
        modal.querySelector('.modal-close').addEventListener('click', close);
        modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

        modal.querySelector('#btn-create-proj').addEventListener('click', async () => {
            const name = modal.querySelector('#new-proj-name').value.trim() || 'Untitled Project';
            await this.engine.projectManager.createProject(name);
            close();
            this.refreshPanels();
            this.toast(`Created project: ${name}`);
        });

        modal.querySelectorAll('.btn-p-open').forEach((b) => b.addEventListener('click', async () => {
            await this.engine.projectManager.openProject(b.dataset.id);
            close();
            this.clearSelection();
            this.refreshPanels();
        }));
        modal.querySelectorAll('.btn-p-dup').forEach((b) => b.addEventListener('click', async () => {
            await this.engine.projectManager.duplicateProject(b.dataset.id);
            close();
            this.openProjectsModal();
        }));
        modal.querySelectorAll('.btn-p-ren').forEach((b) => b.addEventListener('click', async () => {
            const next = prompt('Rename project:');
            if (!next) return;
            await this.engine.projectManager.renameProject(b.dataset.id, next);
            close();
            this.openProjectsModal();
        }));
        modal.querySelectorAll('.btn-p-del').forEach((b) => b.addEventListener('click', async () => {
            if (!confirm('Delete this project permanently from IndexedDB?')) return;
            await this.engine.projectManager.deleteProject(b.dataset.id);
            close();
            this.openProjectsModal();
        }));
    }

    toast(message, type = 'info') {
        if (!this.dom.toastContainer) return;
        const el = document.createElement('div');
        el.className = `toast toast-${type}`;
        el.textContent = message;
        this.dom.toastContainer.appendChild(el);
        setTimeout(() => {
            el.classList.add('fade-out');
            setTimeout(() => el.remove(), 300);
        }, 3000);
    }
}
