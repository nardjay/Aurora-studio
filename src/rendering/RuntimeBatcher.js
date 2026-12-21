import * as THREE from '../../vendor/three/three.module.min.js';

const primitiveTypes = new Set(['cube', 'box', 'sphere', 'cylinder', 'plane', 'cone', 'torus', 'capsule']);

export class RuntimeBatcher {
    constructor(scene, sceneManager, events, animationManager = null) {
        this.scene = scene;
        this.manager = sceneManager;
        this.animationManager = animationManager;
        this.enabled = true;
        this.batches = [];
        this.dirty = true;
        this.lastBuild = -Infinity;
        this.frustum = new THREE.Frustum();
        this.viewProjection = new THREE.Matrix4();
        this.worldSphere = new THREE.Sphere();
        events.on('scene:changed', () => { this.dirty = true; });
        events.on('runtime:state', state => {
            if (state === 'stopped') this.clear();
            else this.dirty = true;
        });
    }

    setEnabled(value) {
        const enabled = Boolean(value);
        if (enabled === this.enabled) return;
        this.enabled = enabled;
        this.dirty = true;
        if (!this.enabled) this.clear();
    }

    clear() {
        for (const batch of this.batches) {
            for (const entry of batch.entries) entry.object.layers.mask = entry.mask;
            this.scene.remove(batch.mesh);
            batch.mesh.dispose();
        }
        this.batches = [];
        this.dirty = true;
        this.lastBuild = -Infinity;
    }

    rebuild(now) {
        this.clear();
        const groups = new Map();
        this.scene.updateMatrixWorld(true);
        const animatedIds = new Set((this.animationManager?.clips || [])
            .flatMap(clip => (clip.tracks || []).map(track => track.entityId)));
        for (const entity of this.manager.entities.values()) {
            const obj = this.manager.getObject3D(entity.id);
            const mat = obj?.material;
            // Only batch standalone, script-free static primitives. Script, physics, animation,
            // model-parented, transparent, and texture-mapped objects retain normal draw paths.
            if (!primitiveTypes.has(entity.type) || entity.parentId || entity.scripts?.length ||
                entity.physics?.enabled || animatedIds.has(entity.id) || !obj?.isMesh || !mat || Array.isArray(mat) ||
                mat.transparent || mat.map || mat.normalMap || mat.roughnessMap || mat.metalnessMap ||
                mat.emissiveMap || obj.morphTargetInfluences) continue;
            const world = obj.matrixWorld.elements;
            const cell = [Math.floor(world[12] / 32), Math.floor(world[14] / 32)].join(',');
            const key = [obj.geometry.uuid, mat.uuid, obj.castShadow, obj.receiveShadow, mat.side, cell].join('|');
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push({ id: entity.id, object: obj, mask: obj.layers.mask, visible: null });
        }
        for (const entries of groups.values()) {
            if (entries.length < 3) continue;
            const first = entries[0].object;
            const mesh = new THREE.InstancedMesh(first.geometry, first.material, entries.length);
            mesh.name = '__AuroraRuntimeBatch';
            mesh.castShadow = first.castShadow;
            mesh.receiveShadow = first.receiveShadow;
            mesh.frustumCulled = true;
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            for (const entry of entries) entry.object.layers.mask = 0;
            this.scene.add(mesh);
            if (!first.geometry.boundingSphere) first.geometry.computeBoundingSphere();
            this.batches.push({ mesh, entries, sphere: first.geometry.boundingSphere });
        }
        this.lastBuild = now;
        this.dirty = false;
    }

    update(now, state, camera = null) {
        if (!this.enabled || state === 'stopped') {
            if (this.batches.length) this.clear();
            return;
        }
        if (this.dirty && now - this.lastBuild >= 350) this.rebuild(now);
        if (!this.batches.length) return;
        this.scene.updateMatrixWorld(true);
        if (camera) {
            camera.updateMatrixWorld();
            this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            this.frustum.setFromProjectionMatrix(this.viewProjection);
        }
        for (const batch of this.batches) {
            let changed = false;
            let count = 0;
            const attr = batch.mesh.instanceMatrix;
            const data = attr.array;
            for (const entry of batch.entries) {
                let visible = this.manager.getObject3D(entry.id) === entry.object;
                for (let p = entry.object; visible && p && p !== this.scene; p = p.parent) visible = p.visible;
                if (!visible) continue;
                const matrix = entry.object.matrixWorld;
                // Off-screen shadow casters may still cast shadows into the view.
                if (camera && !batch.mesh.castShadow && batch.sphere) {
                    this.worldSphere.copy(batch.sphere).applyMatrix4(matrix);
                    if (!this.frustum.intersectsSphere(this.worldSphere)) continue;
                }
                const elements = matrix.elements;
                const offset = count * 16;
                for (let j = 0; j < 16; j++) {
                    if (data[offset + j] !== Math.fround(elements[j])) {
                        batch.mesh.setMatrixAt(count, matrix);
                        changed = true;
                        break;
                    }
                }
                count++;
            }
            if (batch.mesh.count !== count) {
                batch.mesh.count = count;
                changed = true;
            }
            if (changed) {
                attr.needsUpdate = true;
                batch.mesh.computeBoundingSphere();
            }
        }
    }

    getStats() {
        return { batches: this.batches.length, instances: this.batches.reduce((n, b) => n + b.entries.length, 0) };
    }
}

