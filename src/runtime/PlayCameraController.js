import * as THREE from '../../vendor/three/three.module.min.js';

// Third-person camera and direct click-to-move input for a followed character.
export class PlayCameraController {
    constructor(camera, sceneManager, getTarget) {
        this.camera = camera;
        this.manager = sceneManager;
        this.getTarget = getTarget;
        this.element = camera.domElement;
        this.active = false;
        this.clickToMove = true;
        this.goal = null;
        this.yaw = 0;
        this.pitch = 0.32;
        this.distance = 9;
        this.drag = null;
        this.down = null;
        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2();
        this.normalMatrix = new THREE.Matrix3();
        this.normal = new THREE.Vector3();
        this.point = new THREE.Vector3();
        this._down = e => {
            if (!this.active) return;
            this.down = { x: e.clientX, y: e.clientY, button: e.button };
            if (e.button === 2) {
                e.preventDefault();
                this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
                this.element.setPointerCapture?.(e.pointerId);
            }
        };
        this._move = e => {
            if (!this.active || !this.drag) return;
            this.yaw -= (e.clientX - this.drag.x) * 0.006;
            this.pitch = Math.max(-0.35, Math.min(1.35, this.pitch + (e.clientY - this.drag.y) * 0.006));
            this.drag.x = e.clientX;
            this.drag.y = e.clientY;
        };
        this._up = e => {
            if (!this.active) return;
            if (e.button === 2) this.drag = null;
            if (e.button === 0 && this.down?.button === 0 && this.clickToMove &&
                Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 6) {
                this.pickDestination(e.clientX, e.clientY);
            }
            this.down = null;
        };
        this._cancel = () => { this.drag = null; this.down = null; };
        this._wheel = e => {
            if (!this.active) return;
            e.preventDefault();
            this.distance = Math.max(2, Math.min(35, this.distance * Math.exp(e.deltaY * 0.0015)));
        };
        this._context = e => { if (this.active) e.preventDefault(); };
        this.element?.addEventListener('pointerdown', this._down);
        this.element?.addEventListener('pointermove', this._move);
        this.element?.addEventListener('pointerup', this._up);
        this.element?.addEventListener('pointercancel', this._cancel);
        this.element?.addEventListener('lostpointercapture', this._cancel);
        this.element?.addEventListener('wheel', this._wheel, { passive: false });
        this.element?.addEventListener('contextmenu', this._context);
    }

    update(target) {
        if (!target) { this.stop(); return; }
        if (!this.active) {
            this.active = true;
            this.camera.controls.enabled = false;
            this.goal = null;
        }
        const p = target.getWorldPosition(this.point);
        const look = this.camera.controls.target;
        look.set(p.x, p.y + 0.5, p.z);
        const horizontal = Math.cos(this.pitch) * this.distance;
        this.camera.active.position.set(
            look.x + Math.sin(this.yaw) * horizontal,
            look.y + Math.sin(this.pitch) * this.distance,
            look.z + Math.cos(this.yaw) * horizontal
        );
        this.camera.active.lookAt(look);
    }

    pickDestination(x, y) {
        const target = this.manager.getObject3D(this.getTarget());
        if (!target || !this.element) return false;
        const rect = this.element.getBoundingClientRect();
        if (!rect.width || !rect.height) return false;
        this.pointer.set((x - rect.left) / rect.width * 2 - 1, -(y - rect.top) / rect.height * 2 + 1);
        this.camera.active.updateMatrixWorld();
        this.raycaster.setFromCamera(this.pointer, this.camera.active);
        const targetPos = target.getWorldPosition(this.point).clone();
        const hits = [];
        for (const obj of this.manager.getPickableObjects()) {
            let skip = false;
            for (let p = obj; p; p = p.parent) {
                if (p === target || !p.visible) { skip = true; break; }
            }
            const entity = this.manager.getEntity(obj.userData.entityId);
            if (skip || entity?.physics?.collider?.isTrigger) continue;
            obj.updateWorldMatrix(true, false);
            // Direct raycasting also includes originals hidden by runtime batching.
            obj.raycast(this.raycaster, hits);
        }
        hits.sort((a, b) => a.distance - b.distance);
        for (const hit of hits) {
            if (!hit.face || Math.abs(hit.point.y - targetPos.y) > 4) continue;
            this.normalMatrix.getNormalMatrix(hit.object.matrixWorld);
            this.normal.copy(hit.face.normal).applyNormalMatrix(this.normalMatrix);
            if (this.normal.y < 0.65) continue;
            this.goal = { x: hit.point.x, z: hit.point.z };
            return true;
        }
        return false;
    }

    moveDirection(x, z, targetId = this.getTarget()) {
        if (Math.hypot(x, z) > 0.001) {
            this.goal = null;
            const length = Math.max(1, Math.hypot(x, z));
            return {
                x: (x * Math.cos(this.yaw) + z * Math.sin(this.yaw)) / length,
                z: (-x * Math.sin(this.yaw) + z * Math.cos(this.yaw)) / length
            };
        }
        if (this.goal && this.clickToMove) {
            const target = this.manager.getObject3D(targetId);
            if (target) {
                const p = target.getWorldPosition(this.point);
                const dx = this.goal.x - p.x, dz = this.goal.z - p.z;
                const length = Math.hypot(dx, dz);
                if (length > 0.3) return { x: dx / length, z: dz / length };
            }
            this.goal = null;
        }
        return { x: 0, z: 0 };
    }

    setClickToMove(enabled) {
        this.clickToMove = Boolean(enabled);
        if (!this.clickToMove) this.goal = null;
    }

    stop() {
        if (this.active) this.camera.controls.enabled = true;
        this.active = false;
        this.goal = null;
        this._cancel();
    }

    dispose() {
        this.stop();
        for (const [name, handler] of [
            ['pointerdown', this._down], ['pointermove', this._move], ['pointerup', this._up],
            ['pointercancel', this._cancel], ['lostpointercapture', this._cancel],
            ['wheel', this._wheel], ['contextmenu', this._context]
        ]) this.element?.removeEventListener(name, handler);
    }
}
