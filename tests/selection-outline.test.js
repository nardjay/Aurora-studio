import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { SelectionOutline } from '../src/editor/SelectionOutline.js';

const target = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
const outline = new SelectionOutline(target);
const shell = outline.shells[0].shell;
const originalWidth = target.geometry.boundingBox.max.x - target.geometry.boundingBox.min.x;

for (const scale of [1, 4, 25]) {
    target.scale.set(scale, scale, scale);
    target.updateMatrixWorld(true);
    outline.update();
    const shellWidth = originalWidth * shell.matrix.elements[0];
    const targetWidth = originalWidth * target.matrixWorld.elements[0];
    assert.ok(Math.abs((shellWidth - targetWidth) - 0.05) < 1e-8,
        `outline adds the same 0.05 world units of width at scale ${scale}`);
}

outline.dispose();
console.log('PASS selection-outline.test.js');
