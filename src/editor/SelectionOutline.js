// Selection shells follow each mesh's world transform without changing its geometry.
import * as THREE from '../../vendor/three/three.module.min.js';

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
            const thickness = 0.025;
            const factors = new THREE.Vector3(
                1 + 2 * thickness / Math.max(size.x, 0.01),
                1 + 2 * thickness / Math.max(size.y, 0.01),
                1 + 2 * thickness / Math.max(size.z, 0.01)
            );
            const expansion = new THREE.Matrix4().makeTranslation(center.x, center.y, center.z)
                .multiply(new THREE.Matrix4().makeScale(factors.x, factors.y, factors.z))
                .multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z));
            const shell = new THREE.Mesh(geometry, this.material);
            shell.matrixAutoUpdate = false;
            shell.raycast = () => {};
            this.add(shell);
            this.shells.push({ object, shell, expansion });
        });
        this.update();
    }

    update() {
        this.target.updateWorldMatrix(true, true);
        for (const { object, shell, expansion } of this.shells) {
            shell.matrix.multiplyMatrices(object.matrixWorld, expansion);
            shell.matrixWorldNeedsUpdate = true;
        }
    }

    dispose() {
        this.material.dispose();
    }
}
