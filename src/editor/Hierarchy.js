import { iconColorKind } from './ExplorerColors.js';
import { ServiceExplorer } from './ServiceExplorer.js?v=ui22';
/**
 * Hierarchy.js - Scene outliner tree panel with parent/child drag-drop, rename, hide/show, and lock.
 */

import { escapeHtml } from '../utils/Helpers.js';
import { icon } from './Icons.js';

export function getInsertMenuItems(isChild = false) {
    return [
        ['cube','Part','cube'], ['sphere','Sphere','sphere'], ['cylinder','Cylinder','cylinder'],
        ['plane','Plane','plane'], ['cone','Cone','cone'], ['torus','Torus','torus'],
        ['capsule','Capsule','capsule'], ['empty','Empty','cube'], ['group','Group','modelGroup'],
        ['modelGroup','Model','modelGroup'], ['folder','Folder','group'],
        ...(isChild ? [
            ['directionalLight','Directional Light','light'],
            ['pointLight','Point Light','light'],
            ['spotLight','Spot Light','light']
        ] : []),
        ['camera','Camera','camera'], ['script','Script','code']
    ];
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
        const roots = entities.filter(e => (!e.parentId || !this.engine.sceneManager.entities.has(e.parentId)) && !this.services.isLight(e));

        const oldScroll = this.container.querySelector('.hierarchy-list')?.scrollTop || 0;
        const focused = document.activeElement?.matches('.hier-search-input');
        const cursor = focused ? document.activeElement.selectionStart : null;
        const visibleRoots = roots.filter(e => this._matches(e));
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
                ${this.workspaceExpanded || this.search ? (visibleRoots.length ? visibleRoots.map(e => this._renderNode(e, 1)).join('') : '') : ''}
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
        this.container.querySelector('.workspace-row-item').addEventListener('click', e => {
            if (!e.target.closest('button')) this.editor.selectService('workspace');
        });
        this.container.querySelector('.workspace-row-item').addEventListener('contextmenu', e => {
            e.preventDefault();
            this.editor.selectService('workspace');
            this.openServiceMenu(e.clientX, e.clientY, 'workspace');
        });
        this.services.bind();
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
        this.container.querySelectorAll('[data-toggle-id]').forEach(button => {
            button.addEventListener('click', e => {
                if (e.shiftKey) {
                    const expand = this.collapsedIds.has(button.dataset.toggleId);
                    this.setBranchExpanded(button.dataset.toggleId, expand);
                } else this.setExpanded(button.dataset.toggleId, this.collapsedIds.has(button.dataset.toggleId));
            });
        });

        this.container.querySelectorAll('[data-script-node]').forEach(button => {
            button.addEventListener('click', () => this.editor.openScript(button.dataset.scriptNode));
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

        this.container.querySelectorAll('.hier-rename').forEach(input => {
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
        this.container.querySelectorAll('.hier-row[data-id]').forEach((row) => {
            const id = row.dataset.id;

            row.addEventListener('contextmenu', event => {
                event.preventDefault();
                if (!this.editor.selectedIds.includes(id)) this.editor.selectEntity(id);
                this.openContextMenu(event.clientX, event.clientY, id);
            });

            row.addEventListener('click', (e) => {
                if (e.target.closest('button')) return;
                if (!this.editor.selectedIds.includes(id) || e.shiftKey) this.editor.selectEntity(id, e.shiftKey);
            });

            row.addEventListener('dblclick', e => {
                if (!e.target.closest('button, input')) this.startRename(id);
            });

            row.addEventListener('dragstart', () => {
                this.draggedEntityId = id;
                row.classList.add('dragging');
            });
            row.addEventListener('dragend', () => {
                row.classList.remove('dragging');
                this.draggedEntityId = null;
            });
            row.addEventListener('dragover', (e) => {
                e.preventDefault();
                row.classList.add('drop-target');
            });
            row.addEventListener('dragleave', () => row.classList.remove('drop-target'));
            row.addEventListener('drop', (e) => {
                e.preventDefault();
                e.stopPropagation();
                row.classList.remove('drop-target');
                if (this.draggedEntityId && this.draggedEntityId !== id) {
                    this.engine.sceneManager.reparentEntity(this.draggedEntityId, id);
                    this.setExpanded(id, true);
                    this.engine.recordUndoSnapshot('Reparent Object');
                }
                this.draggedEntityId = null;
            });

            row.querySelector('.hier-insert')?.addEventListener('click', e => {
                const r = e.currentTarget.getBoundingClientRect();
                this.openInsertMenu(r.left, r.bottom, id);
            });

            row.querySelector('.btn-vis')?.addEventListener('click', () => {
                const ent = this.engine.sceneManager.getEntity(id);
                if (!ent) return;
                this.engine.sceneManager.updateEntity(id, { visible: !ent.visible });
                this.render();
            });

            row.querySelector('.btn-lock')?.addEventListener('click', () => {
                const ent = this.engine.sceneManager.getEntity(id);
                if (!ent) return;
                this.engine.sceneManager.updateEntity(id, { locked: !ent.locked });
                if (ent.locked && this.editor.selectedIds.includes(id)) {
                    this.editor.viewport.updateSelectionVisuals(this.editor.selectedIds);
                }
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
        const row = [...this.container.querySelectorAll('.hier-row[data-id]')].find(el => el.dataset.id === id);
        if (!row) return;
        const list = this.container.querySelector('.hierarchy-list');
        const top = row.offsetTop - list.offsetTop;
        if (top < list.scrollTop) list.scrollTop = top;
        else if (top + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + row.offsetHeight - list.clientHeight;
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
        if ((entity.name + ' ' + entity.type).toLowerCase().includes(term)) return true;
        if ((entity.scripts || []).some(id => this.engine.scriptManager.getScript(id)?.name.toLowerCase().includes(term))) return true;
        return this.engine.sceneManager.getChildren(entity.id).some(child => this._matches(child));
    }

    openInsertMenu(x, y, parentId) {
        if (this.engine.runtime.state !== 'stopped') return;
        document.querySelector('.explorer-menu-backdrop')?.remove();
        const backdrop = document.createElement('div');
        backdrop.className = 'explorer-menu-backdrop';
        const menu = document.createElement('div');
        menu.className = 'explorer-menu insert-menu';
        const items = getInsertMenuItems(Boolean(parentId));
        menu.innerHTML = `<div class="insert-heading">Insert object</div>
            <input class="insert-search" type="search" placeholder="Search objects" aria-label="Search insert objects">
            <div class="insert-results">${items.map(([type, label, glyph]) => `<button data-type="${type}">${icon(glyph, 16)}<span>${label}</span></button>`).join('')}</div>`;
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
        const filter = () => {
            const term = search.value.trim().toLowerCase();
            buttons.forEach(button => { button.hidden = !button.textContent.toLowerCase().includes(term) && !button.dataset.type.toLowerCase().includes(term); });
        };
        search.addEventListener('input', filter);
        search.addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); buttons.find(b => !b.hidden)?.click(); }
            if (e.key === 'ArrowDown') { e.preventDefault(); buttons.find(b => !b.hidden)?.focus(); }
        });
        search.focus();
        menu.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
            const type = button.dataset.type;
            close();
            if (type === 'script') {
                this.editor.requestCreateScript({ parentId });
            } else {
                const entity = this.engine.sceneManager.createEntity(type, { parentId, position: [0, 0, 0] });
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

