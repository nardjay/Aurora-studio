import * as THREE from '../../vendor/three/three.module.min.js';

/** Local-space geometry bounds for legacy callers and non-world-space tools. */
export function getObjectLocalBounds(object) {
    const bounds = new THREE.Box3().makeEmpty();
    if (!object) return bounds;
    object.updateWorldMatrix(true, true);
    const inverse = object.matrixWorld.clone().invert();
    const relative = new THREE.Matrix4();
    object.traverse(child => {
        if (!child.isMesh || !child.geometry) return;
        if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
        if (!child.geometry.boundingBox) return;
        relative.multiplyMatrices(inverse, child.matrixWorld);
        bounds.union(child.geometry.boundingBox.clone().applyMatrix4(relative));
    });
    return bounds;
}

/** Legacy local-Y bottom anchor retained for compatibility with existing callers. */
export function bottomAnchoredPosition(position, quaternion, localMinY, oldScaleY, newScaleY) {
    const delta = localMinY * (oldScaleY - newScaleY);
    return position.clone().add(new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).multiplyScalar(delta));
}

/** Take an exact world-space AABB snapshot of an object and its descendants. */
export function getObjectWorldBounds(object) {
    if (!object) return new THREE.Box3().makeEmpty();
    object.updateWorldMatrix(true, true);
    return new THREE.Box3().setFromObject(object);
}

/** Translate an object by a world-space delta while storing position in parent space. */
export function shiftObjectByWorldDelta(object, worldDelta) {
    if (!object || worldDelta.lengthSq() === 0) return;
    const parent = object.parent;
    if (!parent) {
        object.position.add(worldDelta);
    } else {
        parent.updateWorldMatrix(true, false);
        const worldStart = object.getWorldPosition(new THREE.Vector3());
        const localStart = parent.worldToLocal(worldStart.clone());
        const localEnd = parent.worldToLocal(worldStart.clone().add(worldDelta));
        object.position.add(localEnd.sub(localStart));
    }
    object.updateMatrix();
    object.updateMatrixWorld(true);
}

/**
 * Move an object so the requested world-space AABB face stays at its starting edge.
 * Positive direction pins the min face; negative direction pins the max face.
 */
export function boundsAnchorDelta(oldBounds, newBounds, axis, side = 1) {
    if (oldBounds.isEmpty() || newBounds.isEmpty()) return 0;
    const edge = side >= 0 ? 'min' : 'max';
    return oldBounds[edge][axis] - newBounds[edge][axis];
}

export function anchorObjectBounds(object, oldBounds, newBounds, axis, side = 1) {
    const delta = boundsAnchorDelta(oldBounds, newBounds, axis, side);
    const worldDelta = new THREE.Vector3();
    worldDelta[axis] = delta;
    shiftObjectByWorldDelta(object, worldDelta);
    return delta;
}

/** Bounds for a selection, including nested meshes. */
export function getSelectionWorldBounds(objects = []) {
    const bounds = new THREE.Box3().makeEmpty();
    for (const object of objects) {
        object?.updateWorldMatrix(true, true);
        if (object) bounds.expandByObject(object);
    }
    return bounds;
}
