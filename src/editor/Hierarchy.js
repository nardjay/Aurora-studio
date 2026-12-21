import { iconColorKind } from './ExplorerColors.js';
import { ServiceExplorer } from './ServiceExplorer.js?v=useful-insert1';
/**
 * Hierarchy.js - Scene outliner tree panel with parent/child drag-drop, rename, hide/show, and lock.
 */

import { escapeHtml } from '../utils/Helpers.js';
import { icon } from './Icons.js';
import { SCRIPT_TEMPLATES } from '../scripting/ScriptManager.js?v=script-templates1';

export function getVirtualRowRange(rowCount, scrollTop, viewportHeight, contentOffset = 0, rowHeight = 32, overscan = 8) {
    if (rowCount <= 0) return { start: 0, end: 0 };
    const firstVisible = Math.min(rowCount - 1, Math.max(0, Math.floor((scrollTop - contentOffset) / rowHeight)));
    const start = Math.max(0, firstVisible - overscan);
    const end = Math.min(rowCount, firstVisible + Math.ceil(viewportHeight / rowHeight) + overscan * 2);
    return { start, end };
}

export function getInsertMenuItems(isChild = false) {
    const shapes = [
        ['cube', 'Block', 'cube', [1, 1, 1]], ['box', 'Box', 'cube', [1.2, 0.8, 1]],
        ['sphere', 'Sphere', 'sphere', [1, 1, 1]], ['cylinder', 'Cylinder', 'cylinder', [1, 1.2, 1]],
        ['plane', 'Plane', 'plane', [2, 1, 2]], ['cone', 'Cone', 'cone', [1, 1.2, 1]],
        ['torus', 'Torus', 'torus', [1, 1, 1]], ['capsule', 'Capsule', 'capsule', [1, 1.4, 1]]
    ];
    const items = shapes.map(([type, label, glyph, scale]) => [
        type, label, glyph, { name: label, scale }, 'Shapes'
    ]);
    const parts = [
        ['box', 'Floor Tile', [4, 0.25, 4]], ['box', 'Wall Section', [4, 3, 0.25]],
        ['box', 'Platform', [2, 0.4, 2]], ['box', 'Ramp', [2, 0.3, 3], [20, 0, 0]],
        ['cylinder', 'Pillar', [0.6, 3, 0.6]], ['cylinder', 'Target Post', [0.22, 1.5, 0.22]],
        ['torus', 'Checkpoint Ring', [1.2, 1.2, 0.22]], ['sphere', 'Bouncy Ball', [0.65, 0.65, 0.65]],
        ['box', 'Physics Crate', [1, 1, 1]], ['capsule', 'Player Capsule', [0.8, 1.8, 0.8]]
    ];
    for (const [type, label, scale, rotation] of parts) {
        const options = { name: label, scale };
        if (rotation) options.rotation = rotation;
        if (label === 'Bouncy Ball' || label === 'Physics Crate' || label === 'Player Capsule') {
            options.physics = {
                enabled: true,
                type: label === 'Physics Crate' ? 'dynamic' : 'dynamic',
                mass: label === 'Bouncy Ball' ? 0.6 : 1,
                restitution: label === 'Bouncy Ball' ? 0.8 : 0.35,
                collider: { shape: label === 'Player Capsule' ? 'capsule' : label === 'Bouncy Ball' ? 'sphere' : 'box' }
            };
        }
        items.push([type, label, type === 'cylinder' ? 'cylinder' : type === 'torus' ? 'torus' : type === 'sphere' ? 'sphere' : 'cube', options, 'Game Parts']);
    }

    const uiPresets = [
        ['Frame', 'HUD Panel', { text: '', width: 420, height: 190, color: '#18243a', opacity: 0.88 }],
        ['Frame', 'Sidebar Panel', { text: '', width: 220, height: 420, color: '#202735', opacity: 0.94 }],
        ['Frame', 'Modal Panel', { text: '', width: 360, height: 250, color: '#252b39', opacity: 0.98 }],
        ['Frame', 'Toast Panel', { text: '', width: 300, height: 58, color: '#26364d', opacity: 0.94 }],
        ['Label', 'Title Label', { text: 'Game Title', width: 300, height: 54, fontSize: 28, align: 'Left' }],
        ['Label', 'Score Label', { text: 'Score: 0', width: 180, height: 36, fontSize: 18, align: 'Left' }],
        ['Label', 'Hint Label', { text: 'Press a key to begin', width: 280, height: 32, fontSize: 13 }],
        ['Label', 'Small Caption', { text: 'Caption', width: 180, height: 26, fontSize: 11, align: 'Left' }],
        ['Button', 'Play Button', { text: 'Play', width: 170, height: 48, color: '#426fd0', fontSize: 18 }],
        ['Button', 'Confirm Button', { text: 'Confirm', width: 140, height: 42, color: '#37876b' }],
        ['Button', 'Cancel Button', { text: 'Cancel', width: 120, height: 40, color: '#555d6b' }],
        ['Button', 'Danger Button', { text: 'Delete', width: 130, height: 42, color: '#a94450' }],
        ['TextBox', 'Name Input', { text: '', width: 220, height: 42, fontSize: 15 }],
        ['TextBox', 'Chat Input', { text: '', width: 300, height: 42, fontSize: 14 }],
        ['TextBox', 'Search Input', { text: '', width: 220, height: 38, fontSize: 13 }],
        ['TextBox', 'Code Input', { text: '', width: 260, height: 42, fontSize: 13 }],
        ['ProgressBar', 'Health Bar', { text: '', width: 220, height: 24, color: '#422c35', fillColor: '#df5362', value: 1 }],
        ['ProgressBar', 'XP Bar', { text: '', width: 260, height: 18, color: '#293653', fillColor: '#66a4ff', value: 0.35 }],
        ['ProgressBar', 'Loading Bar', { text: '', width: 300, height: 20, color: '#303644', fillColor: '#b28cff', value: 0.65 }],
        ['ProgressBar', 'Energy Bar', { text: '', width: 200, height: 22, color: '#263a35', fillColor: '#55c98a', value: 0.8 }]
    ];
    for (const [uiType, label, uiOptions] of uiPresets) {
        const glyph = uiType === 'Button' ? 'focus' : uiType === 'Label' ? 'edit' : 'layers';
        items.push(['ui', label, glyph, { uiType, uiOptions }, 'User Interface']);
    }

    for (const [template, definition] of Object.entries(SCRIPT_TEMPLATES)) {
        items.push(['script', definition.label, 'code', { template, storage: !isChild }, 'Scripts & Logic']);
    }
    items.push(
        ['empty', 'Empty Object', 'cube', { name: 'Empty Object' }, 'Scene Tools'],
        ['group', 'Group', 'modelGroup', {}, 'Scene Tools'],
        ['modelGroup', 'Model Group', 'modelGroup', {}, 'Scene Tools'],
        ['folder', 'Folder', 'group', {}, 'Scene Tools'],
        ['camera', 'Camera', 'camera', {}, 'Scene Tools'],
        ['animation', 'Animation Clip', 'rotate', {}, 'Scene Tools'],
        ['asset', 'Import Asset', 'folder', {}, 'Scene Tools'],
        ['directionalLight', 'Directional Light', 'light', {}, 'Lighting'],
        ['pointLight', 'Point Light', 'light', {}, 'Lighting'],
        ['spotLight', 'Spot Light', 'light', {}, 'Lighting']
    );
    return items;
}

const TYPE_ICONS = {
    empty: 'cube', group: 'modelGroup', modelGroup: 'modelGroup', folder: 'group', cube: 'cube', box: 'cube', sphere: 'sphere',
    cylinder: 'cylinder', plane: 'plane', cone: 'cone', torus: 'torus',
    capsule: 'capsule', directionalLight: 'light', pointLight: 'light',
    spotLight: 'light', camera: 'camera', model: 'layers'
};

export class HierarchyPanel {
    constructor(container, engine, editor) {
        this.container = container;
        this.engine = engine;
        this.editor = editor;
        this.draggedEntityId = null;
        this.collapsedIds = new Set();
        this.seenIds = new Set();
        this.search = '';
        this.workspaceExpanded = true;
        this.renamingId = null;
        this.services = new ServiceExplorer(this);
        this.render();
    }

    render() {
        const entities = this.engine.sceneManager.getAllEntities();
        this._childrenByParent = new Map();
        for (const entity of entities) {
            const parentId = entity.parentId && this.engine.sceneManager.entities.has(entity.parentId) ? entity.parentId : null;
            if (!this._childrenByParent.has(parentId)) this._childrenByParent.set(parentId, []);
            this._childrenByParent.get(parentId).push(entity);
        }
        this._matchCache = new Map();
        const roots = (this._childrenByParent.get(null) || []).filter(e => !this.services.isLight(e));

        const oldScroll = this.container.querySelector('.hierarchy-list')?.scrollTop || 0;
        const focused = document.activeElement?.matches('.hier-search-input');
        const cursor = focused ? document.activeElement.selectionStart : null;
        const visibleRoots = roots.filter(e => this._matches(e));
        this._virtualRows = [];
        visibleRoots.forEach(entity => this._collectVisibleRows(entity, 1, this._virtualRows));
        this._virtualRange = null;
        this.container.innerHTML = `
            <div class="panel-header">
                <span class="panel-title">Explorer</span>
                <button class="icon-btn hier-root-add" title="Insert into scene">${icon('plus', 16)}</button>
            </div>
            <div class="hier-search">${icon('search', 15)}
                <input class="hier-search-input" type="search" placeholder="Search objects" aria-label="Search Explorer" value="${escapeHtml(this.search)}" />
            </div>
            <div class="panel-body hierarchy-list" id="hierarchy-tree">
                <div class="hier-row workspace-row-item ${this.editor.selectedService === 'workspace' ? 'selected' : ''}">
                    <button class="hier-expand workspace-expand" aria-label="${this.workspaceExpanded ? 'Collapse Workspace' : 'Expand Workspace'}" aria-expanded="${this.workspaceExpanded}">${icon(this.workspaceExpanded || this.search ? 'chevronDown' : 'chevronRight', 14)}</button>
                    <span class="hier-icon" data-icon-kind="service">${icon('layers', 17)}</span><span class="hier-name">Workspace</span>
                    <button class="icon-btn workspace-add" title="Insert into Workspace">${icon('plus', 14)}</button>
                </div>
                ${this.workspaceExpanded || this.search ? this.services.cameraRow() : ''}
                ${this.workspaceExpanded || this.search ? '<div class="hierarchy-virtual" aria-label="Scene objects"></div>' : ''}
                ${this.services.render()}
            </div>
        `;
        const search = this.container.querySelector('.hier-search-input');
        search.addEventListener('input', e => { this.search = e.target.value; this.render(); });
        if (focused) { search.focus(); search.setSelectionRange(cursor, cursor); }
        this.container.querySelector('.hier-root-add').addEventListener('click', e => {
            const r = e.currentTarget.getBoundingClientRect();
            this.openInsertMenu(r.left, r.bottom, null);
        });

        const tree = this.container.querySelector('#hierarchy-tree');
        tree.scrollTop = oldScroll;
        tree.addEventListener('scroll', () => this._renderVirtualWindow(), { passive: true });
        this._renderVirtualWindow();
        this.container.querySelector('.workspace-row-item').addEventListener('click', e => {
            if (!e.target.closest('button')) this.editor.selectService('workspace');
        });
        this.container.querySelector('.workspace-row-item').addEventListener('contextmenu', e => {
            e.preventDefault();
            this.editor.selectService('workspace');
            this.openServiceMenu(e.clientX, e.clientY, 'workspace');
        });
        this.services.bind();
        this._bindServiceEntityRows();
        this.container.querySelector('.workspace-expand').addEventListener('click', () => {
            this.workspaceExpanded = !this.workspaceExpanded;
            this.render();
        });
        this.container.querySelector('.workspace-row-item').addEventListener('dragover', e => {
            e.preventDefault();
            e.currentTarget.classList.add('drop-target');
        });
        this.container.querySelector('.workspace-row-item').addEventListener('dragleave', e => e.currentTarget.classList.remove('drop-target'));
        this.container.querySelector('.workspace-row-item').addEventListener('drop', e => {
            e.preventDefault();
            e.stopPropagation();
            if (this.draggedEntityId && this.engine.sceneManager.reparentEntity(this.draggedEntityId, null)) {
                this.engine.recordUndoSnapshot('Move to Workspace');
            }
            this.draggedEntityId = null;
        });
        this.container.querySelector('.workspace-add').addEventListener('click', e => {
            const r = e.currentTarget.getBoundingClientRect();
            this.openInsertMenu(r.left, r.bottom, null);
        });
        tree?.addEventListener('dragover', (e) => e.preventDefault());
        tree?.addEventListener('drop', (e) => {
            if (e.target === tree && this.draggedEntityId) {
                e.preventDefault();
                this.engine.sceneManager.reparentEntity(this.draggedEntityId, null);
                this.draggedEntityId = null;
                this.engine.recordUndoSnapshot('Unparent Object');
            }
        });
    }

    _bindServiceEntityRows() {
        const virtual = this.container.querySelector('.hierarchy-virtual-content');
        this.container.querySelectorAll('.hier-row[data-id]').forEach(row => {
            if (virtual?.contains(row)) return;
            const id = row.dataset.id;
            row.addEventListener('click', e => {
                if (!e.target.closest('button') && (!this.editor.selectedIds.includes(id) || e.shiftKey)) this.editor.selectEntity(id, e.shiftKey);
            });
            row.addEventListener('contextmenu', event => {
                event.preventDefault();
                if (!this.editor.selectedIds.includes(id)) this.editor.selectEntity(id);
                this.openContextMenu(event.clientX, event.clientY, id);
            });
            row.querySelector('[data-toggle-id]')?.addEventListener('click', e => {
                if (e.shiftKey) this.setBranchExpanded(id, this.collapsedIds.has(id));
                else this.setExpanded(id, this.collapsedIds.has(id));
            });
            row.querySelector('.btn-vis')?.addEventListener('click', () => {
                const entity = this.engine.sceneManager.getEntity(id);
                if (entity) { this.engine.sceneManager.updateEntity(id, { visible: !entity.visible }); this.render(); }
            });
            row.querySelector('.btn-lock')?.addEventListener('click', () => {
                const entity = this.engine.sceneManager.getEntity(id);
                if (entity) { this.engine.sceneManager.updateEntity(id, { locked: !entity.locked }); this.render(); }
            });
            row.querySelector('.hier-insert')?.addEventListener('click', event => {
                const rect = event.currentTarget.getBoundingClientRect();
                this.openInsertMenu(rect.left, rect.bottom, id);
            });
            row.addEventListener('dblclick', event => { if (!event.target.closest('button, input')) this.startRename(id); });
            row.addEventListener('dragstart', () => { this.draggedEntityId = id; });
            row.addEventListener('dragend', () => { this.draggedEntityId = null; });
            row.addEventListener('dragover', event => { event.preventDefault(); row.classList.add('drop-target'); });
            row.addEventListener('dragleave', () => row.classList.remove('drop-target'));
            row.addEventListener('drop', event => {
                event.preventDefault(); event.stopPropagation(); row.classList.remove('drop-target');
                if (this.draggedEntityId && this.draggedEntityId !== id) {
                    this.engine.sceneManager.reparentEntity(this.draggedEntityId, id);
                    this.setExpanded(id, true);
                    this.engine.recordUndoSnapshot('Reparent Object');
                }
                this.draggedEntityId = null;
            });
        });
    }

    _collectVisibleRows(entity, depth, rows) {
        const children = this._childrenByParent.get(entity.id) || [];
        const scripts = (entity.scripts || []).map(id => this.engine.scriptManager.getScript(id)).filter(Boolean);
        if (!this.seenIds.has(entity.id)) {
            this.seenIds.add(entity.id);
            if (['group', 'modelGroup', 'folder'].includes(entity.type)) this.collapsedIds.add(entity.id);
        }
        const expanded = !!this.search.trim() || !this.collapsedIds.has(entity.id);
        rows.push({ type: 'entity', entity, depth, hasChildren: children.length > 0 || scripts.length > 0, expanded });
        if (!expanded) return;
        scripts.forEach(script => rows.push({ type: 'script', script, depth: depth + 1 }));
        children.filter(child => this._matches(child)).forEach(child => this._collectVisibleRows(child, depth + 1, rows));
    }

    _renderVirtualWindow() {
        const host = this.container.querySelector('.hierarchy-virtual');
        const tree = this.container.querySelector('.hierarchy-list');
        if (!host || !tree) return;
        const rowHeight = 32;
        const count = this._virtualRows.length;
        const offset = host.getBoundingClientRect().top - tree.getBoundingClientRect().top + tree.scrollTop;
        const { start, end } = getVirtualRowRange(count, tree.scrollTop, tree.clientHeight, offset, rowHeight);
        const rangeKey = `${start}:${end}:${count}`;
        if (rangeKey === this._virtualRange) return;
        this._virtualRange = rangeKey;
        host.style.height = `${count * rowHeight}px`;
        const rendered = this._virtualRows.slice(start, end).map((row, index) => {
            const top = (start + index) * rowHeight;
            const html = row.type === 'entity' ? this._renderVirtualEntity(row, start + index) :
                `<button class="hier-script" data-script-node="${escapeHtml(row.script.id)}" style="position:absolute;top:${top}px;left:0;height:${rowHeight}px;width:100%;padding-left:${4 + row.depth * 15 + 35}px">${icon('code', 15)} <span>${escapeHtml(row.script.name)}</span></button>`;
            return html;
        }).join('');
        host.innerHTML = `<div class="hierarchy-virtual-content" style="position:relative;height:${count * rowHeight}px">${rendered}</div>`;
        this._bindVisibleEntityRows();
    }

    _renderVirtualEntity(row, rowIndex) {
        const { entity, depth, hasChildren, expanded } = row;
        const selected = this.editor.selectedIds.includes(entity.id);
        const cut = this.editor.explorerClipboard.entry?.cut && this.editor.explorerClipboard.entry.roots.some(root => {
            let current = entity;
            while (current) {
                if (current.id === root) return true;
                current = this.engine.sceneManager.getEntity(current.parentId);
            }
            return false;
        });
        const glyph = TYPE_ICONS[entity.type] || 'cube';
        const pad = 4 + depth * 15;
        const top = rowIndex * 32;
        return `<div class="hier-row ${cut ? 'cut-item' : ''} ${selected ? 'selected' : ''} ${entity.visible ? '' : 'hidden-item'}" data-id="${escapeHtml(entity.id)}" draggable="true" style="position:absolute;top:${top}px;left:0;right:0;height:32px;min-height:32px;margin:0;box-sizing:border-box;padding-left:${pad}px">
            ${hasChildren ? `<button class="hier-expand" data-toggle-id="${escapeHtml(entity.id)}" aria-label="${expanded ? 'Collapse' : 'Expand'} ${escapeHtml(entity.name)}" aria-expanded="${expanded}">${icon(expanded ? 'chevronDown' : 'chevronRight', 14)}</button>` : '<span class="hier-spacer"></span>'}
            <span class="hier-icon" data-icon-kind="${iconColorKind(glyph)}">${icon(glyph, 17)}</span>
            ${this.renamingId === entity.id ? `<input class="hier-rename" aria-label="Rename object" value="${escapeHtml(entity.name)}">` : `<span class="hier-name">${escapeHtml(entity.name)}</span>`}
            <button class="icon-btn hier-insert" title="Insert into ${escapeHtml(entity.name)}">${icon('plus', 14)}</button>
            <div class="hier-toggles">
                <button class="icon-btn btn-vis" title="${entity.visible ? 'Hide' : 'Show'}">${icon(entity.visible ? 'eye' : 'eyeOff', 14)}</button>
                <button class="icon-btn btn-lock" title="${entity.locked ? 'Unlock' : 'Lock'}">${icon(entity.locked ? 'lock' : 'unlock', 14)}</button>
            </div>
        </div>`;
    }

    _bindVisibleEntityRows() {
        const virtualContent = this.container.querySelector('.hierarchy-virtual-content');
        if (!virtualContent) return;
        virtualContent.querySelectorAll('[data-toggle-id]').forEach(button => {
            button.addEventListener('click', e => {
                if (e.shiftKey) this.setBranchExpanded(button.dataset.toggleId, this.collapsedIds.has(button.dataset.toggleId));
                else this.setExpanded(button.dataset.toggleId, this.collapsedIds.has(button.dataset.toggleId));
            });
        });
        virtualContent.querySelectorAll('[data-script-node]').forEach(button => {
            button.addEventListener('click', () => this.editor.openScript(button.dataset.scriptNode));
        });
        virtualContent.querySelectorAll('.hier-rename').forEach(input => {
            const id = input.closest('.hier-row').dataset.id;
            let finished = false;
            const finish = commit => {
                if (finished) return;
                finished = true;
                const name = input.value.trim();
                this.renamingId = null;
                if (commit && name && name !== this.engine.sceneManager.getEntity(id)?.name) {
                    this.engine.sceneManager.updateEntity(id, { name });
                    this.engine.recordUndoSnapshot('Rename Object');
                }
                this.render();
            };
            input.addEventListener('click', e => e.stopPropagation());
            input.addEventListener('keydown', e => {
                e.stopPropagation();
                if (e.key === 'Enter') { e.preventDefault(); finish(true); }
                if (e.key === 'Escape') { e.preventDefault(); finish(false); }
            });
            input.addEventListener('blur', () => finish(true));
        });
        virtualContent.querySelectorAll('.hier-row[data-id]').forEach(row => {
            const id = row.dataset.id;
            row.addEventListener('contextmenu', event => {
                event.preventDefault();
                if (!this.editor.selectedIds.includes(id)) this.editor.selectEntity(id);
                this.openContextMenu(event.clientX, event.clientY, id);
            });
            row.addEventListener('click', e => {
                if (!e.target.closest('button') && (!this.editor.selectedIds.includes(id) || e.shiftKey)) this.editor.selectEntity(id, e.shiftKey);
            });
            row.addEventListener('dblclick', e => {
                if (!e.target.closest('button, input')) this.startRename(id);
            });
            row.addEventListener('dragstart', () => { this.draggedEntityId = id; row.classList.add('dragging'); });
            row.addEventListener('dragend', () => { row.classList.remove('dragging'); this.draggedEntityId = null; });
            row.addEventListener('dragover', e => { e.preventDefault(); row.classList.add('drop-target'); });
            row.addEventListener('dragleave', () => row.classList.remove('drop-target'));
            row.addEventListener('drop', e => {
                e.preventDefault(); e.stopPropagation(); row.classList.remove('drop-target');
                if (this.draggedEntityId && this.draggedEntityId !== id) {
                    this.engine.sceneManager.reparentEntity(this.draggedEntityId, id);
                    this.setExpanded(id, true);
                    this.engine.recordUndoSnapshot('Reparent Object');
                }
                this.draggedEntityId = null;
            });
            row.querySelector('.hier-insert')?.addEventListener('click', e => {
                const rect = e.currentTarget.getBoundingClientRect();
                this.openInsertMenu(rect.left, rect.bottom, id);
            });
            row.querySelector('.btn-vis')?.addEventListener('click', () => {
                const entity = this.engine.sceneManager.getEntity(id);
                if (!entity) return;
                this.engine.sceneManager.updateEntity(id, { visible: !entity.visible });
                this.render();
            });
            row.querySelector('.btn-lock')?.addEventListener('click', () => {
                const entity = this.engine.sceneManager.getEntity(id);
                if (!entity) return;
                this.engine.sceneManager.updateEntity(id, { locked: !entity.locked });
                if (entity.locked && this.editor.selectedIds.includes(id)) this.editor.viewport.updateSelectionVisuals(this.editor.selectedIds);
                this.render();
            });
        });
    }

    focusSearch() {
        this.container.querySelector('.hier-search-input')?.focus();
    }

    openInsertForSelection() {
        const id = this.editor.selectedIds.at(-1) || null;
        const row = [...this.container.querySelectorAll('.hier-row[data-id]')].find(el => el.dataset.id === id);
        const anchor = row || this.container.querySelector('.workspace-row-item') || this.container;
        const rect = anchor.getBoundingClientRect();
        this.openInsertMenu(rect.left + 20, rect.bottom, id);
    }

    setExpanded(id, expanded) {
        this.seenIds.add(id);
        if (expanded) this.collapsedIds.delete(id);
        else this.collapsedIds.add(id);
        this.render();
    }

    setBranchExpanded(id, expanded) {
        const visit = current => {
            this.seenIds.add(current);
            if (expanded) this.collapsedIds.delete(current);
            else this.collapsedIds.add(current);
            this.engine.sceneManager.getChildren(current).forEach(child => visit(child.id));
        };
        visit(id);
        this.render();
    }

    reveal(id) {
        if (this.editor.studioMenu?.layout.autoExpand === false) return;
        const sm = this.engine.sceneManager;
        let entity = sm.getEntity(id);
        if (!entity) return;
        if (this.search && !this._matches(entity)) this.search = '';
        this.workspaceExpanded = true;
        let top = entity;
        const ancestors = new Set();
        while (top?.parentId && !ancestors.has(top.parentId)) {
            ancestors.add(top.parentId);
            top = sm.getEntity(top.parentId);
        }
        if (top && this.services.isLight(top)) this.services.expanded.add('lighting');
        const visited = new Set();
        while (entity?.parentId && !visited.has(entity.parentId)) {
            visited.add(entity.parentId);
            this.seenIds.add(entity.parentId);
            this.collapsedIds.delete(entity.parentId);
            entity = sm.getEntity(entity.parentId);
        }
    }

    scrollToEntity(id) {
        const index = this._virtualRows.findIndex(row => row.type === 'entity' && row.entity.id === id);
        if (index < 0) return;
        const list = this.container.querySelector('.hierarchy-list');
        const host = this.container.querySelector('.hierarchy-virtual');
        if (!list || !host) return;
        const offset = host.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
        const top = offset + index * 32;
        if (top < list.scrollTop) list.scrollTop = top;
        else if (top + 32 > list.scrollTop + list.clientHeight) list.scrollTop = top + 32 - list.clientHeight;
        this._renderVirtualWindow();
    }

    startRename(id) {
        if (this.engine.runtime.state !== 'stopped' || !this.engine.sceneManager.getEntity(id)) return;
        this.renamingId = id;
        this.render();
        const input = this.container.querySelector('.hier-rename');
        input?.focus();
        input?.select();
    }

    showActions(x, y, actions) {
        document.querySelector('.explorer-menu-backdrop')?.remove();
        const backdrop = document.createElement('div');
        backdrop.className = 'explorer-menu-backdrop';
        const menu = document.createElement('div');
        menu.className = 'explorer-menu';
        menu.innerHTML = actions.map(([label, glyph, fn, shortcut], index) => `
            <button data-action="${index}" ${fn ? '' : 'disabled'}>
                ${icon(glyph, 16)} <span>${label}</span><small>${shortcut || ''}</small>
            </button>`).join('');
        backdrop.append(menu);
        document.body.append(backdrop);
        menu.style.left = Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 5)) + 'px';
        menu.style.top = Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 5)) + 'px';
        const controller = new AbortController();
        const close = () => { controller.abort(); backdrop.remove(); };
        backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
        window.addEventListener('keydown', e => { if (e.key === 'Escape') close(); }, { signal: controller.signal });
        menu.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', () => {
            close();
            actions[Number(button.dataset.action)][2]?.();
        }));
    }

    openServiceMenu(x, y, service) {
        const actions = service === 'workspace' ? [
            ['Insert object', 'plus', () => this.openInsertMenu(x, y, null)],
            ['Paste into Workspace', 'layers', this.editor.explorerClipboard.entry ? () => this.editor.pasteExplorer(null) : null],
            ['Delete', 'close', null]
        ] : [['Lighting settings', 'sliders', () => this.editor.selectService('lighting')], ['Delete', 'close', null]];
        this.showActions(x, y, actions);
    }

    openContextMenu(x, y, id) {
        const entity = this.engine.sceneManager.getEntity(id);
        if (!entity || this.engine.runtime.state !== 'stopped') return;
        const canPaste = !!this.editor.explorerClipboard.entry;
        this.showActions(x, y, [
            ['Cut', 'edit', () => this.editor.copyExplorer(true), 'Ctrl X'],
            ['Copy', 'layers', () => this.editor.copyExplorer(), 'Ctrl C'],
            ['Paste into', 'plus', canPaste ? () => this.editor.pasteExplorer(id) : null, 'Ctrl Shift V'],
            ['Duplicate', 'layers', () => this.editor.duplicateSelected(), 'Ctrl D'],
            ['Rename', 'edit', () => this.startRename(id), 'F2'],
            ['Delete', 'close', () => this.editor.deleteSelected(), 'Del'],
            ['Insert object', 'plus', () => this.openInsertMenu(x, y, id)],
            ['Group as Model', 'modelGroup', () => this.editor.groupSelected('modelGroup'), 'Ctrl G'],
            ['Group as Folder', 'group', () => this.editor.groupSelected('folder'), 'Ctrl Shift G'],
            ['Ungroup', 'layers', ['group','modelGroup','folder'].includes(entity.type) ? () => this.editor.ungroupSelected() : null, 'Ctrl U']
        ]);
    }

    _matches(entity) {
        const term = this.search.trim().toLowerCase();
        if (!term) return true;
        if (this._matchCache?.has(entity.id)) return this._matchCache.get(entity.id);
        this._matchCache?.set(entity.id, false);
        let matches = (entity.name + ' ' + entity.type).toLowerCase().includes(term) ||
            (entity.scripts || []).some(id => this.engine.scriptManager.getScript(id)?.name.toLowerCase().includes(term));
        if (!matches) matches = (this._childrenByParent?.get(entity.id) || []).some(child => this._matches(child));
        this._matchCache?.set(entity.id, matches);
        return matches;
    }

    openInsertMenu(x, y, parentId) {
        if (this.engine.runtime.state !== 'stopped') return;
        document.querySelector('.explorer-menu-backdrop')?.remove();
        const backdrop = document.createElement('div');
        backdrop.className = 'explorer-menu-backdrop';
        const menu = document.createElement('div');
        menu.className = 'explorer-menu insert-menu';
        const items = getInsertMenuItems(Boolean(parentId));
        let previousCategory = '';
        const itemMarkup = items.map(([type, label, glyph, , category], index) => {
            const heading = category !== previousCategory
                ? `<div class="insert-category" data-insert-category="${escapeHtml(category)}">${escapeHtml(category)}</div>`
                : '';
            previousCategory = category;
            return `${heading}<button data-index="${index}" data-type="${escapeHtml(type)}" data-category="${escapeHtml(category)}">${icon(glyph, 16)}<span>${escapeHtml(label)}</span></button>`;
        }).join('');
        menu.innerHTML = `<div class="insert-heading">Insert object · ${items.length} options</div>
            <input class="insert-search" type="search" placeholder="Search 50+ objects" aria-label="Search insert objects">
            <div class="insert-results">${itemMarkup}</div>`;
        backdrop.append(menu);
        document.body.append(backdrop);
        menu.style.left = Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 5)) + 'px';
        menu.style.top = Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 5)) + 'px';
        const controller = new AbortController();
        const close = () => { controller.abort(); backdrop.remove(); };
        backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
        window.addEventListener('keydown', e => { if (e.key === 'Escape') close(); }, { signal: controller.signal });
        const search = menu.querySelector('.insert-search');
        const buttons = [...menu.querySelectorAll('button')];
        const categoryHeadings = [...menu.querySelectorAll('[data-insert-category]')];
        const filter = () => {
            const term = search.value.trim().toLowerCase();
            buttons.forEach(button => {
                button.hidden = !button.textContent.toLowerCase().includes(term) &&
                    !button.dataset.type.toLowerCase().includes(term) && !button.dataset.category.toLowerCase().includes(term);
            });
            categoryHeadings.forEach(heading => {
                heading.hidden = !buttons.some(button => button.dataset.category === heading.dataset.insertCategory && !button.hidden);
            });
        };
        search.addEventListener('input', filter);
        search.addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); buttons.find(b => !b.hidden)?.click(); }
            if (e.key === 'ArrowDown') { e.preventDefault(); buttons.find(b => !b.hidden)?.focus(); }
        });
        search.focus();
        menu.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
            const [type, label, , options = {}] = items[Number(button.dataset.index)];
            close();
            if (type === 'script') {
                this.editor.requestCreateScript({ parentId, storage: options.storage, template: options.template });
            } else if (type === 'ui') {
                this.services.addUI(options.uiType, null, { name: label, ...options.uiOptions });
            } else if (type === 'animation') {
                const clips = this.engine.animationManager.clips;
                let index = 1;
                while (clips.some(clip => clip.name.toLowerCase() === `animation ${index}`)) index++;
                const clip = this.engine.animationManager.createClip(`Animation ${index}`);
                this.services.expanded.add('animations');
                this.editor.selectService('animation:' + clip.id);
                this.engine.recordUndoSnapshot('Create Animation Clip');
                this.render();
            } else if (type === 'asset') {
                this.services.addMenu('assets', x, y);
            } else {
                const entity = this.engine.sceneManager.createEntity(type, { position: [0, 0, 0], ...options, parentId });
                if (parentId) this.setExpanded(parentId, true);
                this.editor.selectEntity(entity.id);
                this.engine.recordUndoSnapshot(`Add ${entity.name}`);
            }
        }));
    }

    _renderNode(entity, depth) {
        const selected = this.editor.selectedIds.includes(entity.id);
        const cut = this.editor.explorerClipboard.entry?.cut && this.editor.explorerClipboard.entry.roots.some(root => {
            let current = entity;
            while (current) {
                if (current.id === root) return true;
                current = this.engine.sceneManager.getEntity(current.parentId);
            }
            return false;
        });
        const children = this.engine.sceneManager.getChildren(entity.id);
        const scripts = (entity.scripts || []).map(id => this.engine.scriptManager.getScript(id)).filter(Boolean);
        const hasChildren = children.length > 0 || scripts.length > 0;
        if (!this.seenIds.has(entity.id)) {
            this.seenIds.add(entity.id);
            if (['group','modelGroup','folder'].includes(entity.type)) this.collapsedIds.add(entity.id);
        }
        const expanded = !!this.search.trim() || !this.collapsedIds.has(entity.id);
        const glyph = TYPE_ICONS[entity.type] || 'cube';
        const pad = 4 + depth * 15;
        return `
            <div class="hier-row ${cut ? 'cut-item' : ''} ${selected ? 'selected' : ''} ${entity.visible ? '' : 'hidden-item'}"
                 data-id="${escapeHtml(entity.id)}" draggable="true" style="padding-left:${pad}px">
                ${hasChildren ? `<button class="hier-expand" data-toggle-id="${escapeHtml(entity.id)}" aria-label="${expanded ? 'Collapse' : 'Expand'} ${escapeHtml(entity.name)}" aria-expanded="${expanded}">${icon(expanded ? 'chevronDown' : 'chevronRight', 14)}</button>` : '<span class="hier-spacer"></span>'}
                <span class="hier-icon" data-icon-kind="${iconColorKind(glyph)}">${icon(glyph, 17)}</span>
                ${this.renamingId === entity.id ? `<input class="hier-rename" aria-label="Rename object" value="${escapeHtml(entity.name)}">` : `<span class="hier-name">${escapeHtml(entity.name)}</span>`}
                <button class="icon-btn hier-insert" title="Insert into ${escapeHtml(entity.name)}">${icon('plus', 14)}</button>
                <div class="hier-toggles">
                    <button class="icon-btn btn-vis" title="${entity.visible ? 'Hide' : 'Show'}">${icon(entity.visible ? 'eye' : 'eyeOff', 14)}</button>
                    <button class="icon-btn btn-lock" title="${entity.locked ? 'Unlock' : 'Lock'}">${icon(entity.locked ? 'lock' : 'unlock', 14)}</button>
                </div>
            </div>
            ${expanded ? scripts.map(script => `<button class="hier-script" data-script-node="${escapeHtml(script.id)}" style="padding-left:${pad + 35}px">${icon('code', 15)} <span>${escapeHtml(script.name)}</span></button>`).join('') : ''}
            ${expanded ? children.filter(c => this._matches(c)).map(c => this._renderNode(c, depth + 1)).join('') : ''}
        `;
    }
}

