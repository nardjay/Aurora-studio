/**
 * TransformGizmo.js - TransformControls wrapper with safe scaling and true multi-selection transforms.
 */
import * as THREE from '../../vendor/three/three.module.min.js';
import { TransformControls } from '../../vendor/three/addons/controls/TransformControls.js?v=spaceModes1';
import { anchorObjectBounds, boundsAnchorDelta, getObjectLocalBounds, getObjectWorldBounds, getSelectionWorldBounds, shiftObjectByWorldDelta, bottomAnchoredPosition } from '../core/TransformMath.js';

export { getObjectLocalBounds, bottomAnchoredPosition, getObjectWorldBounds };

const MIN_SCALE = 0.001;
const MIN_SCALE_FACTOR = 0.001;

/** Choose the object-local scale component best aligned with a world-space axis. */
export function closestLocalAxisForWorldAxis(worldAxis, worldQuaternion) {
    const direction = new THREE.Vector3();
    direction[worldAxis.toLowerCase()] = 1;
    direction.applyQuaternion(worldQuaternion.clone().invert());
    const axes = ['x', 'y', 'z'];
    return axes.reduce((best, axis) => Math.abs(direction[axis]) > Math.abs(direction[best]) ? axis : best, 'x');
}

/** Convert a proposed scale into positive, non-mirroring dimensions. */
export function safeScaleFromDrag(start, proposed) {
    const axes = ['x', 'y', 'z'];
    const base = Object.fromEntries(axes.map(axis => [axis, Math.max(MIN_SCALE, Math.abs(Number(start[axis]) || 0))]));
    const ratios = Object.fromEntries(axes.map(axis => {
        const candidate = Number(proposed[axis]);
        const ratio = Number.isFinite(candidate) ? candidate / base[axis] : 1;
        return [axis, Math.max(MIN_SCALE_FACTOR, ratio)];
    }));
    return {
        x: Math.max(MIN_SCALE, base.x * ratios.x),
        y: Math.max(MIN_SCALE, base.y * ratios.y),
        z: Math.max(MIN_SCALE, base.z * ratios.z)
    };
}

export function keepAxisScaleHandlesOnly(controls) {
    // TransformControls exposes its picking gizmo through _gizmo (the visible helper
    // returned by getHelper() is a different object).
    const groups = [controls._gizmo?.gizmo?.scale, controls._gizmo?.picker?.scale];
    for (const group of groups) {
        if (!group) continue;
        for (const handle of [...group.children]) {
            if (!['X', 'Y', 'Z'].includes(handle.name)) group.remove(handle);
        }
    }
}

export class TransformGizmo {
    constructor(engine) {
        this.engine = engine;
        this.controls = new TransformControls(engine.editorCamera.active, engine.renderer.domElement);
        this.controls.setSize(0.85);
        this.controls.setMode('translate');
        // Leave only single-axis scale handles: no center-uniform or two-axis handles.
        keepAxisScaleHandlesOnly(this.controls);

        this.helper = typeof this.controls.getHelper === 'function' ? this.controls.getHelper() : this.controls;
        this.helper.userData.__ignoreRaycast = true;
        engine.scene.add(this.helper);

        this.pivot = new THREE.Group();
        this.pivot.name = '__AuroraMultiSelectionPivot';
        this.pivot.userData.__ignoreRaycast = true;
        engine.scene.add(this.pivot);

        this.selectedId = null;
        this.selectedIds = [];
        this.targets = [];
        this.multiSelection = false;
        this.selectionMode = false;
        this._scaleStart = null;
        this._scaleStartBounds = null;
        this._scaleAxis = null;
        this._scaleApplyAxis = null;
        this._scaleAnchorDirection = null;
        this._scaleSide = 1;
        this._scalePlaneWorldPosition = null;
        this.space = 'world';
        this._dragStart = null;
        this._cameraWasEnabled = true;

        // TransformControls emits mouseDown/mouseUp (not OrbitControls' dragging-changed event).
        this.controls.addEventListener('mouseDown', () => this._beginDrag());
        this.controls.addEventListener('mouseUp', () => this._endDrag());
        this.controls.addEventListener('objectChange', () => this._onObjectChange());
    }

    syncCamera() {
        this.controls.camera = this.engine.editorCamera.active;
    }

    _eligibleTargets(ids) {
        const sceneManager = this.engine.sceneManager;
        const candidates = [...new Set(ids)].map(id => ({ id, entity: sceneManager.getEntity(id), object: sceneManager.getObject3D(id) }))
            .filter(item => item.entity && item.object && !item.entity.locked);
        const eligibleIds = new Set(candidates.map(item => item.id));
        return candidates.filter(item => {
            let parentId = item.entity.parentId;
            const visited = new Set();
            while (parentId && !visited.has(parentId)) {
                if (eligibleIds.has(parentId)) return false;
                visited.add(parentId);
                parentId = sceneManager.getEntity(parentId)?.parentId || null;
            }
            return true;
        });
    }

    _normalizeTargetScales() {
        for (const { id, entity, object } of this.targets) {
            const normalized = safeScaleFromDrag(object.scale, object.scale);
            if (object.scale.x !== normalized.x || object.scale.y !== normalized.y || object.scale.z !== normalized.z) {
                object.scale.set(normalized.x, normalized.y, normalized.z);
                const fields = this.engine.sceneManager.syncEntityFromObject3D(id);
                if (fields?.length) this.engine.events.emit('entity:transformed', { id, fields });
            }
        }
    }

    _positionPivot() {
        const bounds = new THREE.Box3().makeEmpty();
        const average = new THREE.Vector3();
        let count = 0;
        for (const { object } of this.targets) {
            object.updateWorldMatrix(true, true);
            bounds.expandByObject(object);
            average.add(object.getWorldPosition(new THREE.Vector3()));
            count++;
        }
        const center = bounds.isEmpty() ? average.multiplyScalar(1 / Math.max(1, count)) : bounds.getCenter(new THREE.Vector3());
        this.pivot.position.copy(center);
        if (this.space === 'local' && this.targets.length) {
            this.targets.at(-1).object.getWorldQuaternion(this.pivot.quaternion);
        } else {
            this.pivot.quaternion.identity();
        }
        this.pivot.scale.set(1, 1, 1);
        this.pivot.updateMatrixWorld(true);
    }

    _clearScaleAnchor() {
        if (this._scalePlaneWorldPosition && this.controls?._plane) {
            this.controls._plane.worldPosition = this._scalePlaneWorldPosition;
        }
        this._scalePlaneWorldPosition = null;
        this._scaleStart = null;
        this._scaleStartBounds = null;
        this._scaleAxis = null;
        this._scaleApplyAxis = null;
        this._scaleAnchorDirection = null;
        this._scaleSide = 1;
    }

    attachSelection(ids = []) {
        this.selectedIds = [...ids];
        this.targets = this._eligibleTargets(this.selectedIds);
        this.selectedId = this.targets.at(-1)?.id || null;
        this.multiSelection = this.targets.length > 1;
        this._dragStart = null;
        this._clearScaleAnchor();
        this.syncCamera();

        if (!this.selectedId || this.selectionMode) {
            this.controls.detach();
            this.pivot.visible = false;
            return;
        }
        if (this.controls.mode === 'scale') this._normalizeTargetScales();
        if (this.multiSelection) {
            this._positionPivot();
            this.pivot.visible = true;
            this.controls.attach(this.pivot);
        } else {
            this.pivot.visible = false;
            this.controls.attach(this.targets[0].object);
        }
    }

    attach(entityId) {
        this.attachSelection(entityId ? [entityId] : []);
    }

    detach() {
        this.selectedId = null;
        this.selectedIds = [];
        this.targets = [];
        this.multiSelection = false;
        this._dragStart = null;
        this._clearScaleAnchor();
        this.pivot.visible = false;
        this.controls.detach();
    }

    _beginDrag() {
        this._cameraWasEnabled = this.engine.editorCamera.controls.enabled;
        this.engine.editorCamera.controls.enabled = false;
        const controlObject = this.controls.object;
        const isScaling = this.controls.mode === 'scale';
        this._scaleStart = isScaling ? controlObject?.scale.clone() || null : null;
        this._scaleAxis = isScaling ? this.controls.axis : null;
        this._scaleApplyAxis = this._scaleAxis?.toLowerCase() || null;
        this._scaleSide = 1;
        this._scaleStartBounds = null;
        this._scaleAnchorDirection = null;
        if (isScaling && this._scaleAxis && controlObject) {
            const axis = this._scaleAxis.toLowerCase();
            const startPoint = this.controls.pointStart.clone();
            if (this.space === 'local') startPoint.applyQuaternion(this.controls._worldQuaternionInv);
            this._scaleSide = Math.sign(startPoint[axis]) || 1;
            this._scaleAnchorDirection = new THREE.Vector3(
                axis === 'x' ? 1 : 0,
                axis === 'y' ? 1 : 0,
                axis === 'z' ? 1 : 0
            );
            const worldQuaternion = controlObject.getWorldQuaternion(new THREE.Quaternion());
            if (this.space === 'local') {
                this._scaleAnchorDirection.applyQuaternion(worldQuaternion).normalize();
            } else if (!this.multiSelection) {
                this._scaleApplyAxis = closestLocalAxisForWorldAxis(axis, worldQuaternion);
            }
            // Keep TransformControls' drag plane at pointer-down position. Our one-sided
            // AABB correction changes object.position during the drag; if the plane follows
            // that position, the next scale ratio feeds the correction back into the drag.
            if (this.controls._plane && this.controls.worldPositionStart) {
                this._scalePlaneWorldPosition = this.controls._plane.worldPosition;
                this.controls._plane.worldPosition = this.controls.worldPositionStart.clone();
            }
            this._scaleStartBounds = this.multiSelection
                ? getSelectionWorldBounds(this.targets.map(target => target.object))
                : getObjectWorldBounds(controlObject);
        }
        this._dragStart = null;
        if (!this.multiSelection || !this.controls.object) return;

        this.pivot.updateWorldMatrix(true, false);
        const pivotWorld = this.pivot.matrixWorld.clone();
        this._dragStart = {
            pivotWorldInverse: pivotWorld.clone().invert(),
            objects: this.targets.map(({ id, object }) => {
                object.updateWorldMatrix(true, false);
                return {
                    id,
                    object,
                    world: object.matrixWorld.clone(),
                    parent: object.parent,
                    parentWorldInverse: object.parent
                        ? object.parent.matrixWorld.clone().invert()
                        : new THREE.Matrix4()
                };
            })
        };
    }

    _applyMultiDelta() {
        if (!this._dragStart || !this.controls.object) return;
        this.pivot.updateWorldMatrix(true, false);
        const delta = new THREE.Matrix4().multiplyMatrices(this.pivot.matrixWorld, this._dragStart.pivotWorldInverse);
        const world = new THREE.Matrix4();
        const local = new THREE.Matrix4();
        const position = new THREE.Vector3();
        const quaternion = new THREE.Quaternion();
        const scale = new THREE.Vector3();
        for (const item of this._dragStart.objects) {
            world.multiplyMatrices(delta, item.world);
            local.multiplyMatrices(item.parentWorldInverse, world);
            local.decompose(position, quaternion, scale);
            item.object.position.copy(position);
            item.object.quaternion.copy(quaternion);
            if (this.controls.mode === 'scale') {
                item.object.scale.set(Math.max(MIN_SCALE, Math.abs(scale.x)),
                    Math.max(MIN_SCALE, Math.abs(scale.y)), Math.max(MIN_SCALE, Math.abs(scale.z)));
            } else {
                item.object.scale.copy(scale);
            }
            item.object.updateMatrix();
            item.object.updateMatrixWorld(true);
        }
        if (this.controls.mode === 'scale' && this._scaleAxis && this._scaleStartBounds) {
            const currentBounds = getSelectionWorldBounds(this._dragStart.objects.map(item => item.object));
            const delta = boundsAnchorDelta(this._scaleStartBounds, currentBounds, this._scaleAnchorDirection, this._scaleSide);
            const worldDelta = this._scaleAnchorDirection.clone().multiplyScalar(delta);
            for (const item of this._dragStart.objects) shiftObjectByWorldDelta(item.object, worldDelta);
        }
        for (const item of this._dragStart.objects) {
            const fields = this.engine.sceneManager.syncEntityFromObject3D(item.id);
            if (fields?.length) this.engine.events.emit('entity:transformed', { id: item.id, fields });
        }
    }

    _onObjectChange() {
        const object = this.controls.object;
        if (!object) return;
        if (this.controls.mode === 'scale' && this._scaleStart) {
            let proposedScale = object.scale;
            if (this.space === 'world' && !this.multiSelection && this._scaleAxis && this._scaleApplyAxis) {
                const axis = this._scaleAxis.toLowerCase();
                const factor = object.scale[axis] / this._scaleStart[axis];
                proposedScale = this._scaleStart.clone();
                proposedScale[this._scaleApplyAxis] *= factor;
            }
            const safe = safeScaleFromDrag(this._scaleStart, proposedScale);
            object.scale.set(safe.x, safe.y, safe.z);
            object.updateMatrix();
            object.updateMatrixWorld(true);
            if (!this.multiSelection && this._scaleAxis && this._scaleStartBounds) {
                const currentBounds = getObjectWorldBounds(object);
                anchorObjectBounds(object, this._scaleStartBounds, currentBounds, this._scaleAnchorDirection, this._scaleSide);
            }
        }
        if (this.multiSelection) {
            this._applyMultiDelta();
            return;
        }
        const target = this.targets[0];
        if (target) {
            const fields = this.engine.sceneManager.syncEntityFromObject3D(target.id);
            if (fields?.length) this.engine.events.emit('entity:transformed', { id: target.id, fields });
        }
    }

    _endDrag() {
        this.engine.editorCamera.controls.enabled = this._cameraWasEnabled;
        if (this.multiSelection) this._applyMultiDelta();
        else if (this.targets[0]) {
            const fields = this.engine.sceneManager.syncEntityFromObject3D(this.targets[0].id);
            if (fields?.length) this.engine.events.emit('entity:transformed', { id: this.targets[0].id, fields });
        }
        if (this.selectedId) this.engine.recordUndoSnapshot(this.multiSelection ? 'Transform Selection' : 'Transform Object');
        this._dragStart = null;
        this._clearScaleAnchor();
    }

    setMode(mode) {
        if (!['select', 'translate', 'rotate', 'scale'].includes(mode)) return;
        this.selectionMode = mode === 'select';
        this.controls.enabled = !this.selectionMode;
        if (!this.selectionMode) this.controls.setMode(mode);
        if (mode === 'scale') this._normalizeTargetScales();
        this.attachSelection(this.selectedIds);
    }

    getMode() {
        return this.selectionMode ? 'select' : this.controls.getMode();
    }

    setSpace(space) {
        this.space = space === 'local' ? 'local' : 'world';
        this.controls.setSpace(this.space);
        if (this.multiSelection) {
            this._positionPivot();
            this.controls.attach(this.pivot);
        }
    }

    setVisible(visible) {
        this.controls.enabled = Boolean(visible) && !this.selectionMode;
        if (!visible) this.controls.detach();
        else this.attachSelection(this.selectedIds);
    }

    dispose() {
        this.controls.detach();
        this.engine.scene.remove(this.helper);
        this.engine.scene.remove(this.pivot);
        this.controls.dispose();
    }
}
