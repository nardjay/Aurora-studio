/**
 * Camera.js - Dual Perspective / Orthographic editor camera controller.
 */

import * as THREE from '../../vendor/three/three.module.min.js';
import { OrbitControls } from '../../vendor/three/addons/controls/OrbitControls.js';

export class EditorCamera {
    constructor(domElement, width = 800, height = 600) {
        this.domElement = domElement;
        this.mode = 'perspective';
        this.aspect = width / Math.max(1, height);
        this.frustumSize = 14;

        this.perspective = new THREE.PerspectiveCamera(55, this.aspect, 0.05, 2000);
        this.perspective.position.set(8, 6, 10);

        this.orthographic = new THREE.OrthographicCamera(
            (-this.frustumSize * this.aspect) / 2,
            (this.frustumSize * this.aspect) / 2,
            this.frustumSize / 2,
            -this.frustumSize / 2,
            0.05,
            2000
        );
        this.orthographic.position.copy(this.perspective.position);

        this.active = this.perspective;
        this.controls = new OrbitControls(this.active, domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.08;
        this.controls.screenSpacePanning = true;
        this.controls.zoomToCursor = true;
        this.controls.minZoom = 0.05;
        this.controls.maxZoom = 100;
        this.controls.rotateSpeed = 0.85;
        this.controls.panSpeed = 0.9;
        this.controls.zoomSpeed = 1;
        this.controls.target.set(0, 0.8, 0);
        this.controls.maxDistance = 500;
        this.controls.minDistance = 0.15;
        // Studio navigation: RMB orbit, MMB pan, wheel zoom; left click stays available for selection/gizmos.
        this.controls.mouseButtons.LEFT = null;
        this.controls.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
        this.controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
        this.flySpeed = 8;
        this.flyKeys = new Set();
        this.flying = false;
        this.flyVector = new THREE.Vector3();
        this.flyRight = new THREE.Vector3();
        this._pointerDown = e => { if (e.button === 2 && this.controls.enabled) this.flying = true; };
        this._pointerUp = e => { if (e.button === 2) { this.flying = false; this.flyKeys.clear(); } };
        this._blur = () => { this.flying = false; this.flyKeys.clear(); };
        this._contextMenu = e => { if (this.controls.enabled) e.preventDefault(); };
        this._keyDown = e => {
            if (!this.flying || !this.controls.enabled) return;
            if (['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight'].includes(e.code)) {
                this.flyKeys.add(e.code);
                e.preventDefault();
            }
        };
        this._keyUp = e => this.flyKeys.delete(e.code);
        domElement.addEventListener('pointerdown', this._pointerDown);
        domElement.addEventListener('contextmenu', this._contextMenu);
        window.addEventListener('pointerup', this._pointerUp);
        window.addEventListener('keydown', this._keyDown);
        window.addEventListener('keyup', this._keyUp);
        window.addEventListener('blur', this._blur);
        this.controls.update();
    }

    setMode(mode) {
        if (mode !== 'perspective' && mode !== 'orthographic') return;
        if (this.mode === mode) return;

        const prevPos = this.active.position.clone();
        const prevTarget = this.controls.target.clone();
        const prevUp = this.active.up.clone();

        this.mode = mode;
        this.active = mode === 'perspective' ? this.perspective : this.orthographic;
        this.active.position.copy(prevPos);
        this.active.up.copy(prevUp);
        this.active.lookAt(prevTarget);

        this.controls.object = this.active;
        this.controls.target.copy(prevTarget);
        this.controls.update();
    }

    resize(width, height) {
        this.aspect = Math.max(1, width) / Math.max(1, height);
        this.perspective.aspect = this.aspect;
        this.perspective.updateProjectionMatrix();

        this.orthographic.left = (-this.frustumSize * this.aspect) / 2;
        this.orthographic.right = (this.frustumSize * this.aspect) / 2;
        this.orthographic.top = this.frustumSize / 2;
        this.orthographic.bottom = -this.frustumSize / 2;
        this.orthographic.updateProjectionMatrix();
    }

    focusOnObject(object3D) {
        if (!object3D) {
            this.controls.target.set(0, 0, 0);
            this.active.up.set(0, 1, 0);
            this.active.position.set(8, 6, 10);
            if (this.active.isOrthographicCamera) this.active.zoom = 1;
            this.active.updateProjectionMatrix();
            this.controls.update();
            return;
        }
        const box = new THREE.Box3().setFromObject(object3D);
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        if (box.isEmpty()) {
            object3D.getWorldPosition(center);
            size.set(2, 2, 2);
        } else {
            box.getCenter(center);
            box.getSize(size);
        }
        const maxDim = Math.max(size.x, size.y, size.z, 1);
        const dir = new THREE.Vector3().subVectors(this.active.position, this.controls.target).normalize();
        if (dir.lengthSq() < 0.001) dir.set(1, 0.7, 1).normalize();
        this.controls.target.copy(center);
        if (this.active.isOrthographicCamera) {
            this.active.zoom = THREE.MathUtils.clamp(this.frustumSize / (maxDim * 1.35), 0.1, 20);
            this.active.updateProjectionMatrix();
        } else {
            const verticalFov = THREE.MathUtils.degToRad(this.active.fov);
            const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * this.active.aspect);
            const fitFov = Math.max(0.15, Math.min(verticalFov, horizontalFov));
            const dist = (maxDim * 0.5 / Math.sin(fitFov / 2)) * 1.2;
            this.active.position.copy(center).addScaledVector(dir, Math.max(dist, 0.5));
        }
        this.controls.update();
    }

    setViewPreset(preset) {
        const target = this.controls.target.clone();
        const dist = Math.max(2, this.active.position.distanceTo(target));
        this.active.up.set(0, 1, 0);
        switch (preset) {
            case 'front':
                this.active.position.copy(target).add(new THREE.Vector3(0, 0, dist));
                break;
            case 'top':
                // Avoid the lookAt singularity when the camera direction is parallel to world-up.
                this.active.up.set(0, 0, -1);
                this.active.position.copy(target).add(new THREE.Vector3(0, dist, 0));
                break;
            case 'right':
                this.active.position.copy(target).add(new THREE.Vector3(dist, 0, 0));
                break;
            case 'iso':
            default:
                this.active.position.copy(target).add(new THREE.Vector3(dist * 0.65, dist * 0.5, dist * 0.75));
                break;
        }
        this.active.lookAt(target);
        this.controls.update();
    }

    update(dt = 1 / 60) {
        if (this.flying && this.controls.enabled) {
            const keys = this.flyKeys;
            const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
            const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
            const up = Number(keys.has('KeyE')) - Number(keys.has('KeyQ'));
            this.active.getWorldDirection(this.flyVector).multiplyScalar(forward);
            this.flyRight.set(1, 0, 0).applyQuaternion(this.active.quaternion);
            this.flyVector.addScaledVector(this.flyRight, right);
            this.flyVector.y += up;
            if (this.flyVector.lengthSq()) {
                const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3 : 1;
                this.flyVector.normalize().multiplyScalar(this.flySpeed * fast * Math.min(dt, 0.05));
                this.active.position.add(this.flyVector);
                this.controls.target.add(this.flyVector);
            }
        }
        this.controls.update();
    }

    dispose() {
        this.domElement.removeEventListener('pointerdown', this._pointerDown);
        this.domElement.removeEventListener('contextmenu', this._contextMenu);
        window.removeEventListener('pointerup', this._pointerUp);
        window.removeEventListener('keydown', this._keyDown);
        window.removeEventListener('keyup', this._keyUp);
        window.removeEventListener('blur', this._blur);
        this.controls.dispose();
    }
}
