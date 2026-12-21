/**
 * Collider.js - Box, Sphere, and Capsule collider definitions and AABB computation.
 */

export class Collider {
    constructor(options = {}) {
        this.shape = options.shape || 'box'; // 'box' | 'sphere' | 'capsule'
        this.isTrigger = Boolean(options.isTrigger);
        this.offset = {
            x: Number(options.offset?.x ?? 0),
            y: Number(options.offset?.y ?? 0),
            z: Number(options.offset?.z ?? 0)
        };
        this.size = {
            x: Math.max(0.05, Number(options.size?.x ?? 1)),
            y: Math.max(0.05, Number(options.size?.y ?? 1)),
            z: Math.max(0.05, Number(options.size?.z ?? 1))
        };
        this.radius = Math.max(0.05, Number(options.radius ?? 0.5));
        this.height = Math.max(0.1, Number(options.height ?? 1.5));
    }

    getWorldCenter(position, scale = { x: 1, y: 1, z: 1 }, rotation = null) {
        const axes = colliderAxes(rotation);
        const offsetX = this.offset.x * (scale.x ?? 1);
        const offsetY = this.offset.y * (scale.y ?? 1);
        const offsetZ = this.offset.z * (scale.z ?? 1);
        return {
            x: position.x + axes[0].x * offsetX + axes[1].x * offsetY + axes[2].x * offsetZ,
            y: position.y + axes[0].y * offsetX + axes[1].y * offsetY + axes[2].y * offsetZ,
            z: position.z + axes[0].z * offsetX + axes[1].z * offsetY + axes[2].z * offsetZ
        };
    }

    getHalfExtents(scale = { x: 1, y: 1, z: 1 }, rotation = null) {
        const sx = Math.abs(scale.x || 1);
        const sy = Math.abs(scale.y || 1);
        const sz = Math.abs(scale.z || 1);
        if (this.shape === 'sphere') {
            const r = this.radius * Math.max(sx, sy, sz);
            return { x: r, y: r, z: r };
        }
        if (this.shape === 'capsule') {
            const r = this.radius * Math.max(sx, sz);
            const h = (this.height * sy) * 0.5;
            const line = Math.max(0, h - r);
            const axis = colliderAxes(rotation)[1];
            return { x: r + Math.abs(axis.x) * line, y: r + Math.abs(axis.y) * line, z: r + Math.abs(axis.z) * line };
        }
        const half = {
            x: (this.size.x * sx) * 0.5,
            y: (this.size.y * sy) * 0.5,
            z: (this.size.z * sz) * 0.5
        };
        if (!rotation) return half;

        // Project the rotated box onto the world axes (Euler XYZ, radians).
        const cx = Math.cos(rotation.x || 0), sxr = Math.sin(rotation.x || 0);
        const cy = Math.cos(rotation.y || 0), syr = Math.sin(rotation.y || 0);
        const cz = Math.cos(rotation.z || 0), szr = Math.sin(rotation.z || 0);
        return {
            x: Math.abs(cy * cz) * half.x + Math.abs(cy * szr) * half.y + Math.abs(syr) * half.z,
            y: Math.abs(cx * szr + sxr * cz * syr) * half.x + Math.abs(cx * cz - sxr * szr * syr) * half.y + Math.abs(sxr * cy) * half.z,
            z: Math.abs(sxr * szr - cx * cz * syr) * half.x + Math.abs(sxr * cz + cx * szr * syr) * half.y + Math.abs(cx * cy) * half.z
        };
    }

    getAABB(position, scale = { x: 1, y: 1, z: 1 }, rotation = null) {
        const c = this.getWorldCenter(position, scale, rotation);
        const he = this.getHalfExtents(scale, rotation);
        return {
            min: { x: c.x - he.x, y: c.y - he.y, z: c.z - he.z },
            max: { x: c.x + he.x, y: c.y + he.y, z: c.z + he.z }
        };
    }
}


// World-space directions of the local axes for an XYZ Euler rotation.
export function colliderAxes(rotation = null) {
    const x = rotation?.x || 0, y = rotation?.y || 0, z = rotation?.z || 0;
    const cx = Math.cos(x), sx = Math.sin(x);
    const cy = Math.cos(y), sy = Math.sin(y);
    const cz = Math.cos(z), sz = Math.sin(z);
    return [
        { x: cy * cz, y: cx * sz + sx * cz * sy, z: sx * sz - cx * cz * sy },
        { x: -cy * sz, y: cx * cz - sx * sz * sy, z: sx * cz + cx * sz * sy },
        { x: sy, y: -sx * cy, z: cx * cy }
    ];
}
