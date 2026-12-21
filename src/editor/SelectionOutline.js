// Selection shells follow mesh world transforms with a fixed world-space border thickness.
import * as THREE from '../../vendor/three/three.module.min.js';

const WORLD_THICKNESS = 0.025;
const MIN_EXTENT = 1e-4;

export class SelectionOutline extends THREE.Group {
    constructor(target) {
        super();
        this.target = target;
        this.material = new THREE.MeshBasicMaterial({
            color: 0x9c91ff, side: THREE.BackSide, depthWrite: false
        });
        this.shells = [];
        target.traverse(object => {
            if (!object.isMesh || !object.visible || !object.geometry) return;
            const geometry = object.geometry;
            if (!geometry.boundingBox) geometry.computeBoundingBox();
            if (!geometry.boundingBox) return;
            const center = geometry.boundingBox.getCenter(new THREE.Vector3());
            const size = geometry.boundingBox.getSize(new THREE.Vector3());
            const shell = new THREE.Mesh(geometry, this.material);
            shell.matrixAutoUpdate = false;
            shell.raycast = () => {};
            this.add(shell);
            this.shells.push({
                object,
                shell,
                center,
                size,
                expansion: new THREE.Matrix4(),
                toCenter: new THREE.Matrix4(),
                fromCenter: new THREE.Matrix4(),
                scaleMatrix: new THREE.Matrix4()
            });
        });
        this.update();
    }

    update() {
        this.target.updateWorldMatrix(true, true);
        for (const item of this.shells) {
            const { object, shell, center, size, expansion, toCenter, fromCenter, scaleMatrix } = item;
            const elements = object.matrixWorld.elements;
            // Matrix columns give the effective world scale of this mesh's local axes,
            // including its parent transforms.
            const worldScaleX = Math.hypot(elements[0], elements[1], elements[2]);
            const worldScaleY = Math.hypot(elements[4], elements[5], elements[6]);
            const worldScaleZ = Math.hypot(elements[8], elements[9], elements[10]);
            const factors = new THREE.Vector3(
                1 + 2 * WORLD_THICKNESS / (Math.max(size.x, MIN_EXTENT) * Math.max(worldScaleX, MIN_EXTENT)),
                1 + 2 * WORLD_THICKNESS / (Math.max(size.y, MIN_EXTENT) * Math.max(worldScaleY, MIN_EXTENT)),
                1 + 2 * WORLD_THICKNESS / (Math.max(size.z, MIN_EXTENT) * Math.max(worldScaleZ, MIN_EXTENT))
            );
            toCenter.makeTranslation(center.x, center.y, center.z);
            scaleMatrix.makeScale(factors.x, factors.y, factors.z);
            fromCenter.makeTranslation(-center.x, -center.y, -center.z);
            expansion.copy(toCenter).multiply(scaleMatrix).multiply(fromCenter);
            shell.matrix.multiplyMatrices(object.matrixWorld, expansion);
            shell.matrixWorldNeedsUpdate = true;
        }
    }

    dispose() {
        this.material.dispose();
    }
}
