/**
 * TransformGizmo.js - Wraps Three.js TransformControls for Move/Rotate/Scale manipulation.
 */

import { TransformControls } from '../../vendor/three/addons/controls/TransformControls.js';

export class TransformGizmo {
    constructor(engine) {
        this.engine = engine;
        this.controls = new TransformControls(
            engine.editorCamera.active,
            engine.renderer.domElement
        );
        this.controls.setSize(0.85);
        this.controls.setMode('translate');

        // Three.js r169+: TransformControls exposes helper via getHelper()
        this.helper = typeof this.controls.getHelper === 'function' ? this.controls.getHelper() : this.controls;
        this.helper.userData.__ignoreRaycast = true;
        engine.scene.add(this.helper);

        this.selectedId = null;
        this.uniformScale = false;
        this.selectionMode = false;
        this._scaleStart = null;

        this.controls.addEventListener('dragging-changed', (event) => {
            engine.editorCamera.controls.enabled = !event.value;
            if (event.value && this.controls.mode === 'scale' && this.controls.object) {
                this._scaleStart = this.controls.object.scale.clone();
            }
            if (!event.value && this.selectedId) {
                engine.sceneManager.syncEntityFromObject3D(this.selectedId);
                engine.events.emit('entity:transformed', this.selectedId);
                engine.recordUndoSnapshot('Transform Object');
            }
        });

        this.controls.addEventListener('objectChange', () => {
            if (this.controls.mode === 'scale' && this.controls.object) {
                const scale = this.controls.object.scale;
                // Stop at zero instead of flipping the object across an axis.
                scale.set(Math.max(0.001, scale.x), Math.max(0.001, scale.y), Math.max(0.001, scale.z));
            }
            if (this.uniformScale && this.controls.mode === 'scale' && this._scaleStart && this.controls.object) {
                const scale = this.controls.object.scale;
                const start = this._scaleStart;
                const ratios = ['x', 'y', 'z'].filter(axis => Math.abs(start[axis]) > 1e-8)
                    .map(axis => scale[axis] / start[axis]);
                const ratio = ratios.reduce((best, value) => Math.abs(value - 1) > Math.abs(best - 1) ? value : best, 1);
                scale.copy(start).multiplyScalar(Math.max(0.001, ratio));
            }
            if (this.selectedId) {
                engine.sceneManager.syncEntityFromObject3D(this.selectedId);
                engine.events.emit('entity:transformed', this.selectedId);
            }
        });
    }

    syncCamera() {
        this.controls.camera = this.engine.editorCamera.active;
    }

    attach(entityId) {
        this.selectedId = entityId;
        if (!entityId) {
            this.controls.detach();
            return;
        }
        const entity = this.engine.sceneManager.getEntity(entityId);
        const obj = this.engine.sceneManager.getObject3D(entityId);
        if (!entity || !obj || entity.locked) {
            this.controls.detach();
            return;
        }
        this.syncCamera();
        if (this.selectionMode) this.controls.detach();
        else this.controls.attach(obj);
    }

    detach() {
        this.selectedId = null;
        this.controls.detach();
    }

    setMode(mode) {
        if (!['select', 'translate', 'rotate', 'scale'].includes(mode)) return;
        this.selectionMode = mode === 'select';
        this.controls.enabled = !this.selectionMode;
        if (this.selectionMode) {
            this.controls.detach();
        } else {
            this.controls.setMode(mode);
            if (this.selectedId) this.attach(this.selectedId);
        }
    }

    getMode() {
        return this.selectionMode ? 'select' : this.controls.getMode();
    }

    setSpace(space) {
        this.controls.setSpace(space === 'local' ? 'local' : 'world');
    }

    setVisible(visible) {
        this.controls.enabled = Boolean(visible) && !this.selectionMode;
        if (!visible) this.controls.detach();
        else if (!this.selectionMode && this.selectedId) this.attach(this.selectedId);
    }

    dispose() {
        this.controls.detach();
        this.engine.scene.remove(this.helper);
        this.controls.dispose();
    }
}
