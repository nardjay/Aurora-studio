/**
 * Viewport.js - Interactive 3D viewport helpers, selection raycasting, multi-select, and drag-and-drop.
 */

import * as THREE from '../../vendor/three/three.module.min.js';
import { TransformGizmo } from './TransformGizmo.js?v=character5';
import { SelectionOutline } from './SelectionOutline.js?v=character5';

export class Viewport {
    constructor(engine, container, editor) {
        this.engine = engine;
        this.container = container;
        this.editor = editor;
        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2();

        // Grid & Axes helpers
        this.gridHelper = new THREE.GridHelper(40, 40, 0x3b4861, 0x262f40);
        this.gridHelper.userData.__ignoreRaycast = true;
        this.engine.scene.add(this.gridHelper);

        this.axesHelper = new THREE.AxesHelper(3);
        this.axesHelper.position.y = 0.01;
        this.axesHelper.userData.__ignoreRaycast = true;
        this.engine.scene.add(this.axesHelper);

        // Gizmo
        this.gizmo = new TransformGizmo(engine);

        // Multi-selection highlight boxes
        this.selectionBoxes = new THREE.Group();
        this.selectionBoxes.userData.__ignoreRaycast = true;
        this.engine.scene.add(this.selectionBoxes);

        this.wireframeAll = false;
        this._pointerDownPos = { x: 0, y: 0 };

        this._bindEvents();
        this._buildNavigationWidget();
    }

    _buildNavigationWidget() {
        this._navRoot = document.createElement('div');
        this._navRoot.className = 'viewport-navigation';
        this._navRoot.innerHTML = `
            <div class="viewport-view-cube" role="group" aria-label="Camera view">
                <span class="viewport-nav-label">VIEW</span>
                <button type="button" data-view="iso" aria-label="Isometric view" title="Isometric view">ISO</button>
                <button type="button" data-view="top" aria-label="Top view" title="Top view">TOP</button>
                <button type="button" data-view="front" aria-label="Front view" title="Front view">FRONT</button>
                <button type="button" data-view="right" aria-label="Right view" title="Right view">RIGHT</button>
                <button type="button" class="viewport-focus-btn" data-focus-selection title="Focus selection (F)">Focus</button>
            </div>
            <div class="viewport-control-hint" aria-label="Viewport controls">
                <span><kbd>RMB</kbd> Orbit</span><span><kbd>MMB</kbd> Pan</span><span><kbd>Wheel</kbd> Zoom</span>
                <span><kbd>RMB + WASD</kbd> Fly</span><span><kbd>Shift</kbd> Faster</span><span><kbd>Num 1/3/7</kbd> Views</span>
            </div>`;
        this._navClick = event => {
            const button = event.target.closest('button');
            if (!button) return;
            event.preventDefault();
            event.stopPropagation();
            if (button.dataset.view) this.engine.editorCamera.setViewPreset(button.dataset.view);
            else if (button.hasAttribute('data-focus-selection')) this.editor.focusSelected();
        };
        this._navRoot.addEventListener('click', this._navClick);
        this.container.append(this._navRoot);
        this._runtimeNavOff = this.engine.events.on('runtime:state', state => {
            this._navRoot?.classList.toggle('is-hidden', state !== 'stopped');
        });
    }

    _bindEvents() {
        const dom = this.engine.renderer.domElement;

        dom.addEventListener('pointerdown', (e) => {
            this._pointerDownPos = { x: e.clientX, y: e.clientY };
        });

        dom.addEventListener('pointerup', (e) => {
            if (this.engine.runtime.state !== 'stopped') return;
            if (e.button !== 0) return;
            const dx = e.clientX - this._pointerDownPos.x;
            const dy = e.clientY - this._pointerDownPos.y;
            if (dx * dx + dy * dy > 25) return; // Was an orbit drag, not a click

            this._pickAt(e);
        });

        // Allow dropping assets from AssetBrowser into viewport
        this.container.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
        });

        this.container.addEventListener('drop', (e) => {
            e.preventDefault();
            const assetId = e.dataTransfer.getData('text/aurora-asset-id');
            if (assetId) {
                this.editor.spawnAssetIntoScene(assetId);
            }
        });
    }

    _pickAt(event) {
        const rect = this.engine.renderer.domElement.getBoundingClientRect();
        this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.pointer, this.engine.editorCamera.active);
        const pickables = this.engine.sceneManager.getPickableObjects();
        const hits = this.raycaster.intersectObjects(pickables, false);

        if (hits.length > 0) {
            let obj = hits[0].object;
            while (obj && !obj.userData.entityId && obj.parent) {
                obj = obj.parent;
            }
            const entityId = obj?.userData?.entityId;
            if (entityId) {
                this.editor.selectEntity(entityId, event.shiftKey);
                return;
            }
        }
        if (!event.shiftKey) {
            this.editor.clearSelection();
        }
    }

    updateSelectionVisuals(selectedIds) {
        for (const [id, helper] of this.engine.sceneManager.helpers) {
            helper.visible = this.engine.runtime.state === 'stopped' && selectedIds.includes(id);
        }
        while (this.selectionBoxes.children.length > 0) {
            const c = this.selectionBoxes.children[0];
            this.selectionBoxes.remove(c);
            c.dispose?.();
        }
        if (selectedIds.length === 0) {
            this.gizmo.detach();
            return;
        }
        this.gizmo.attach(selectedIds[selectedIds.length - 1]);
        for (const id of selectedIds) {
            const obj = this.engine.sceneManager.getObject3D(id);
            if (!obj) continue;
            const helper = new SelectionOutline(obj);
            this.selectionBoxes.add(helper);
        }
    }

    setGridVisible(visible) {
        this.gridHelper.visible = Boolean(visible);
    }

    setAxesVisible(visible) {
        this.axesHelper.visible = Boolean(visible);
    }

    setWireframeAll(enabled) {
        this.wireframeAll = Boolean(enabled);
        for (const obj of this.engine.sceneManager.objects.values()) {
            obj.traverse((child) => {
                if (child.isMesh && child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    for (const m of mats) {
                        m.wireframe = this.wireframeAll;
                        m.needsUpdate = true;
                    }
                }
            });
        }
    }

    setEditorHelpersVisible(visible) {
        this.gridHelper.visible = Boolean(visible);
        this.axesHelper.visible = Boolean(visible);
        this.selectionBoxes.visible = Boolean(visible);
        this.gizmo.setVisible(visible);
        for (const [id, helper] of this.engine.sceneManager.helpers) {
            helper.visible = Boolean(visible) && this.editor.selectedIds.includes(id);
        }
    }

    dispose() {
        this._runtimeNavOff?.();
        this._navRoot?.removeEventListener('click', this._navClick);
        this._navRoot?.remove();
        this.gizmo.dispose();
        this.engine.scene.remove(this.gridHelper);
        this.engine.scene.remove(this.axesHelper);
        this.engine.scene.remove(this.selectionBoxes);
    }
}
