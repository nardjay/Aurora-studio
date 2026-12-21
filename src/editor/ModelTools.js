/**
 * ModelTools.js - Roblox-Studio-style model tools for the ribbon's Model tab:
 * Group/Ungroup, Align, Anchor, and Rotate 90°.
 *
 * Toolbar.js renders html() into the Model ribbon page and calls wire() after
 * every render; all selection/mutation logic lives here.
 */

import * as THREE from '../../vendor/three/three.module.min.js';
import { icon } from './Icons.js';

const GROUP_TYPES = ['group', 'modelGroup', 'folder'];
const AXIS_INDEX = { x: 0, y: 1, z: 2 };
const ALIGN_LABELS = {
    left: 'Left',
    'center-x': 'Center X',
    right: 'Right',
    top: 'Top',
    'middle-y': 'Middle Y',
    bottom: 'Bottom',
    front: 'Front',
    back: 'Back'
};

const round3 = (value) => Math.round(value * 1000) / 1000;

export class ModelTools {
    constructor(engine, editor) {
        this.engine = engine;
        this.editor = editor;
        this.root = null;
        this.timer = null;
        this.stateButtons = [];
        this.anchorButton = null;
    }

    /* ------------------------------------------------------------------ *
     * Ribbon markup
     * ------------------------------------------------------------------ */

    html() {
        const group = (name, content) =>
            `<div class="ribbon-group"><div class="ribbon-tools">${content}</div><span class="ribbon-caption">${name}</span></div>`;
        const tool = (action, label, glyph, title, needs = 1) =>
            `<button class="ribbon-tool" data-mt="${action}" data-needs="${needs}" title="${title}">${icon(glyph, 22)}<span>${label}</span></button>`;
        const bar = (name) => `<span class="mt-align-glyph mt-glyph-${name}"></span>`;
        const alignTool = (edge, label, title, glyph) =>
            `<button class="ribbon-tool mt-align-btn" data-mt="align" data-edge="${edge}" data-needs="2" title="${title}">${glyph}<span>${label}</span></button>`;
        const rotTool = (axis) =>
            `<button class="ribbon-tool" data-mt="rotate" data-axis="${axis}" data-needs="1" title="Rotate selection 90° around ${axis.toUpperCase()}">${icon('rotate', 22)}<span>${axis.toUpperCase()}</span></button>`;

        return [
            group('Group',
                tool('group', 'Group', 'modelGroup', 'Group selection into a Model (Ctrl+G)') +
                tool('group-folder', 'Folder', 'group', 'Group selection into a Folder (Ctrl+Shift+G)') +
                tool('ungroup', 'Ungroup', 'layers', 'Ungroup selection, keeping world positions (Ctrl+U)')),
            group('Align',
                alignTool('left', 'Left', 'Align left edges to the primary selection (X)', bar('left')) +
                alignTool('center-x', 'Center', 'Align horizontal centers to the primary selection (X)', bar('center-x')) +
                alignTool('right', 'Right', 'Align right edges to the primary selection (X)', bar('right')) +
                alignTool('top', 'Top', 'Align top edges to the primary selection (Y)', bar('top')) +
                alignTool('middle-y', 'Middle', 'Align vertical centers to the primary selection (Y)', bar('middle-y')) +
                alignTool('bottom', 'Bottom', 'Align bottom edges to the primary selection (Y)', bar('bottom')) +
                alignTool('front', 'Front', 'Align front faces to the primary selection (-Z)', icon('cube', 22)) +
                alignTool('back', 'Back', 'Align back faces to the primary selection (+Z)', icon('cube', 22))),
            group('Anchor', tool('anchor', 'Anchor', 'lock', 'Anchor selection: static body, gravity off')),
            group('Rotate 90°', rotTool('x') + rotTool('y') + rotTool('z'))
        ].join('');
    }

    /**
     * Bind the Model ribbon buttons and keep their disabled/active state in
     * sync with the selection while the Model page is visible.
     */
    wire(root) {
        this.root = root;
        if (this.timer) clearInterval(this.timer);
        this.timer = setInterval(() => this.refresh(), 250);
        this.stateButtons = Array.from(root.querySelectorAll('[data-mt][data-needs]'));
        this.anchorButton = root.querySelector('[data-mt="anchor"]');
        root.querySelectorAll('[data-mt]').forEach((button) => {
            button.addEventListener('click', () => this.run(button));
        });
        this.refresh();
    }

    run(button) {
        const action = button.dataset.mt;
        if (action === 'group') this.group('modelGroup');
        else if (action === 'group-folder') this.group('folder');
        else if (action === 'ungroup') this.ungroup();
        else if (action === 'align') this.align(button.dataset.edge);
        else if (action === 'anchor') this.anchor();
        else if (action === 'rotate') this.rotate(button.dataset.axis);
    }

    /** Refresh disabled/active states; cheap no-op while the Model tab is hidden. */
    refresh() {
        if (!this.root) return;
        const page = this.root.querySelector('[data-page="Model"]');
        if (!page || page.hidden) return;
        const sm = this.engine.sceneManager;
        const ids = this.editor.selectedIds.filter((id) => sm.getEntity(id));
        const stopped = this.engine.runtime.state === 'stopped';
        for (const button of this.stateButtons) {
            const needs = Number(button.dataset.needs || 1);
            button.disabled = !stopped || ids.length < needs;
        }
        const primary = ids.length ? sm.getEntity(ids[ids.length - 1]) : null;
        const anchored = primary?.physics?.type === 'static';
        if (this.anchorButton) {
            this.anchorButton.classList.toggle('active', anchored);
            this.anchorButton.title = anchored
                ? 'Unanchor selection: dynamic body, gravity on'
                : 'Anchor selection: static body, gravity off';
        }
    }

    /* ------------------------------------------------------------------ *
     * Actions
     * ------------------------------------------------------------------ */

    /** Group the selection into a Model (or Folder) container at its average position. */
    group(type = 'modelGroup') {
        const editor = this.editor;
        if (this.engine.runtime.state !== 'stopped') {
            return editor.toast('Stop Play mode before grouping objects.', 'warn');
        }
        const before = [...editor.selectedIds].filter((id) => this.engine.sceneManager.getEntity(id));
        if (!before.length) return editor.toast('Select one or more objects to group.', 'warn');
        editor.groupSelected(type);
        const after = editor.selectedIds;
        const id = after[after.length - 1];
        const container = id ? this.engine.sceneManager.getEntity(id) : null;
        if (after.length === 1 && container && container.type === type && !before.includes(id)) {
            editor.toast(`Grouped ${before.length} object${before.length === 1 ? '' : 's'} into ${container.name}.`);
        } else {
            editor.toast('Nothing to group.', 'warn');
        }
        this.refresh();
    }

    /**
     * Release children of selected groups (or any selected parent) to the parent
     * level, keeping world positions, then select the released children.
     */
    ungroup() {
        const editor = this.editor;
        if (this.engine.runtime.state !== 'stopped') {
            return editor.toast('Stop Play mode before ungrouping objects.', 'warn');
        }
        const sm = this.engine.sceneManager;
        const targets = editor.selectedIds
            .map((id) => sm.getEntity(id))
            .filter((entity) => entity && (GROUP_TYPES.includes(entity.type) || sm.getChildren(entity.id).length > 0));
        if (!targets.length) {
            return editor.toast('Select a group (Model or Folder) with children to ungroup.', 'warn');
        }
        const moved = [];
        for (const target of targets) {
            const isContainer = GROUP_TYPES.includes(target.type);
            for (const child of sm.getChildren(target.id)) {
                if (sm.reparentEntity(child.id, target.parentId || null)) moved.push(child.id);
            }
            if (isContainer) sm.removeEntity(target.id);
        }
        if (!moved.length) return editor.toast('Nothing to ungroup: the selection has no children.', 'warn');
        editor.clearSelection();
        moved.forEach((id, i) => editor.selectEntity(id, i > 0));
        this.engine.recordUndoSnapshot('Ungroup');
        editor.toast(`Ungrouped ${moved.length} object${moved.length === 1 ? '' : 's'}.`);
        this.refresh();
    }

    /**
     * Align every selected object to the primary (last-selected) object's
     * world-space bounding box on one edge or axis center.
     */
    align(edge) {
        const editor = this.editor;
        if (this.engine.runtime.state !== 'stopped') {
            return editor.toast('Stop Play mode before aligning objects.', 'warn');
        }
        const sm = this.engine.sceneManager;
        const ids = editor.selectedIds.filter((id) => sm.getEntity(id));
        if (ids.length < 2) return editor.toast('Select at least two objects to align.', 'warn');
        const primaryId = ids[ids.length - 1];
        const primaryObj = sm.getObject3D(primaryId);
        const primaryBox = primaryObj ? new THREE.Box3().setFromObject(primaryObj) : null;
        if (!primaryBox || primaryBox.isEmpty()) {
            return editor.toast('The primary selection has no bounds to align to.', 'warn');
        }
        // Skip nested selections: moving a parent would invalidate sibling boxes.
        const idSet = new Set(ids);
        const isNested = (entity) => {
            for (let p = entity.parentId; p; p = sm.getEntity(p)?.parentId) {
                if (idSet.has(p)) return true;
            }
            return false;
        };
        const targets = ids.slice(0, -1).filter((id) => {
            const entity = sm.getEntity(id);
            return entity && !entity.locked && !isNested(entity);
        });
        const moved = [];
        for (const id of targets) {
            const obj = sm.getObject3D(id);
            if (!obj) continue;
            const box = new THREE.Box3().setFromObject(obj);
            if (box.isEmpty()) continue;
            const delta = ModelTools.alignDelta(edge, box, primaryBox);
            if (!delta) continue;
            // Translate in world space, then convert back to the parent's local space.
            const world = obj.getWorldPosition(new THREE.Vector3()).add(delta);
            if (obj.parent) obj.parent.worldToLocal(world);
            sm.updateEntity(id, { position: [round3(world.x), round3(world.y), round3(world.z)] });
            moved.push(id);
        }
        if (!moved.length) {
            return editor.toast('Nothing to align: no other movable objects in the selection.', 'warn');
        }
        const label = ALIGN_LABELS[edge] || edge;
        this.afterEdit(`Align ${label}`, moved,
            `Aligned ${moved.length} object${moved.length === 1 ? '' : 's'} to ${label} of the primary selection.`);
    }

    /**
     * Toggle the selection's physics body: anchored = static without gravity,
     * unanchored = dynamic with gravity. Active state follows the primary object.
     */
    anchor() {
        const editor = this.editor;
        if (this.engine.runtime.state !== 'stopped') {
            return editor.toast('Stop Play mode before changing anchors.', 'warn');
        }
        const sm = this.engine.sceneManager;
        const ids = editor.selectedIds.filter((id) => sm.getEntity(id));
        if (!ids.length) return editor.toast('Select one or more objects to anchor.', 'warn');
        const primary = sm.getEntity(ids[ids.length - 1]);
        const makeStatic = primary?.physics?.type !== 'static';
        let count = 0;
        for (const id of ids) {
            const entity = sm.getEntity(id);
            if (!entity || !entity.physics) continue;
            sm.updateEntity(id, {
                physics: makeStatic ? { type: 'static', useGravity: false } : { type: 'dynamic', useGravity: true }
            });
            count++;
        }
        if (!count) return editor.toast('The selection has no physics bodies.', 'warn');
        this.afterEdit(makeStatic ? 'Anchor Objects' : 'Unanchor Objects', ids,
            makeStatic
                ? `Anchored ${count} object${count === 1 ? '' : 's'}: static, gravity off.`
                : `Unanchored ${count} object${count === 1 ? '' : 's'}: dynamic, gravity on.`);
    }

    /** Rotate every selected object by 90° around one local axis (degrees). */
    rotate(axis) {
        const editor = this.editor;
        if (this.engine.runtime.state !== 'stopped') {
            return editor.toast('Stop Play mode before rotating objects.', 'warn');
        }
        const index = AXIS_INDEX[axis];
        if (index === undefined) return;
        const sm = this.engine.sceneManager;
        const ids = editor.selectedIds.filter((id) => {
            const entity = sm.getEntity(id);
            return entity && !entity.locked;
        });
        if (!ids.length) return editor.toast('Select an unlocked object to rotate.', 'warn');
        for (const id of ids) {
            const entity = sm.getEntity(id);
            const rotation = Array.isArray(entity.rotation) ? [...entity.rotation] : [0, 0, 0];
            rotation[index] = ModelTools.wrapDegrees(rotation[index] + 90);
            sm.updateEntity(id, { rotation });
        }
        const name = axis.toUpperCase();
        this.afterEdit(`Rotate 90° ${name}`, ids,
            `Rotated ${ids.length} object${ids.length === 1 ? '' : 's'} 90° around ${name}.`);
    }

    /* ------------------------------------------------------------------ *
     * Helpers
     * ------------------------------------------------------------------ */

    /** Shared bookkeeping after a selection mutation: visuals, inspector, undo, toast. */
    afterEdit(label, ids, message) {
        this.editor.viewport.updateSelectionVisuals(ids);
        this.editor.inspector.render();
        this.engine.recordUndoSnapshot(label);
        if (message) this.editor.toast(message);
        this.refresh();
    }

    /** World-space translation that moves `box` onto `primary` for one edge/center. */
    static alignDelta(edge, box, primary) {
        const delta = new THREE.Vector3();
        switch (edge) {
            case 'left': delta.x = primary.min.x - box.min.x; break;
            case 'center-x': delta.x = (primary.min.x + primary.max.x - box.min.x - box.max.x) / 2; break;
            case 'right': delta.x = primary.max.x - box.max.x; break;
            case 'top': delta.y = primary.max.y - box.max.y; break;
            case 'middle-y': delta.y = (primary.min.y + primary.max.y - box.min.y - box.max.y) / 2; break;
            case 'bottom': delta.y = primary.min.y - box.min.y; break;
            case 'front': delta.z = primary.min.z - box.min.z; break;
            case 'back': delta.z = primary.max.z - box.max.z; break;
            default: return null;
        }
        return delta;
    }

    /** Wrap degrees into [-180, 180). */
    static wrapDegrees(value) {
        return Math.round((((value + 180) % 360) + 360) % 360 - 180);
    }
}
