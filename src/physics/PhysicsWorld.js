/**
 * PhysicsWorld.js - Pure JavaScript 3D impulse-based rigid-body physics world.
 * Zero WASM / zero external dependencies so it runs identically in browsers,
 * standalone file:// exports, and Node.js unit tests.
 */

import { RigidBody } from './RigidBody.js';
import { Collider, colliderAxes } from './Collider.js?v=studio3';

function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
}

function aabbOverlap(a, b) {
    return (
        a.min.x <= b.max.x && a.max.x >= b.min.x &&
        a.min.y <= b.max.y && a.max.y >= b.min.y &&
        a.min.z <= b.max.z && a.max.z >= b.min.z
    );
}

const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const subtract = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a, b) => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
});
const scaled = (v, n) => ({ x: v.x * n, y: v.y * n, z: v.z * n });

function quaternionAxis(vector, quaternion) {
    if (!quaternion) return vector;
    const { x, y, z, w } = quaternion;
    const tx = 2 * (y * vector.z - z * vector.y);
    const ty = 2 * (z * vector.x - x * vector.z);
    const tz = 2 * (x * vector.y - y * vector.x);
    return {
        x: vector.x + w * tx + y * tz - z * ty,
        y: vector.y + w * ty + z * tx - x * tz,
        z: vector.z + w * tz + x * ty - y * tx
    };
}

function waterFrame(surface) {
    const water = surface.water || {};
    const obj = surface.object3D;
    if (obj) {
        for (let parent = obj; parent; parent = parent.parent) if (parent.visible === false) return null;
        const position = obj.getWorldPosition && obj.position?.clone
            ? obj.getWorldPosition(obj.position.clone())
            : obj.position || { x: 0, y: 0, z: 0 };
        const scale = obj.getWorldScale && obj.scale?.clone
            ? obj.getWorldScale(obj.scale.clone())
            : obj.scale || { x: 1, y: 1, z: 1 };
        let axes;
        if (obj.getWorldQuaternion && obj.quaternion?.clone) {
            const rotation = obj.getWorldQuaternion(obj.quaternion.clone());
            axes = [
                quaternionAxis({ x: 1, y: 0, z: 0 }, rotation),
                quaternionAxis({ x: 0, y: 1, z: 0 }, rotation),
                quaternionAxis({ x: 0, y: 0, z: 1 }, rotation)
            ];
        } else {
            axes = colliderAxes(obj.rotation);
        }
        return {
            id: surface.id,
            water,
            center: { x: position.x, y: position.y, z: position.z },
            axisX: axes[0],
            axisY: axes[1],
            normal: axes[2],
            halfWidth: Math.abs(scale.x ?? 1) * 0.5,
            halfDepth: Math.abs(scale.y ?? 1) * 0.5
        };
    }
    return surface;
}

function sphereVsOrientedBox(sphereCenter, radius, boxCenter, half, axes) {
    const delta = subtract(sphereCenter, boxCenter);
    const local = { x: dot(delta, axes[0]), y: dot(delta, axes[1]), z: dot(delta, axes[2]) };
    const hit = sphereVsBox(local, radius, { x: 0, y: 0, z: 0 }, half);
    if (!hit) return null;
    const n = hit.normal;
    return {
        penetration: hit.penetration,
        normal: {
            x: axes[0].x * n.x + axes[1].x * n.y + axes[2].x * n.z,
            y: axes[0].y * n.x + axes[1].y * n.y + axes[2].y * n.z,
            z: axes[0].z * n.x + axes[1].z * n.y + axes[2].z * n.z
        }
    };
}

function orientedBoxes(aCenter, aHalf, aAxes, bCenter, bHalf, bAxes) {
    const delta = subtract(bCenter, aCenter);
    const candidates = [...aAxes, ...bAxes];
    for (const a of aAxes) for (const b of bAxes) candidates.push(cross(a, b));
    let best = null;
    const radius = (half, axes, axis) =>
        half.x * Math.abs(dot(axes[0], axis)) +
        half.y * Math.abs(dot(axes[1], axis)) +
        half.z * Math.abs(dot(axes[2], axis));
    for (const candidate of candidates) {
        const length = Math.sqrt(dot(candidate, candidate));
        if (length < 1e-6) continue;
        const axis = scaled(candidate, 1 / length);
        const distance = dot(delta, axis);
        const overlap = radius(aHalf, aAxes, axis) + radius(bHalf, bAxes, axis) - Math.abs(distance);
        if (overlap <= 0) return null;
        if (!best || overlap < best.penetration) {
            best = { normal: scaled(axis, distance < 0 ? -1 : 1), penetration: overlap };
        }
    }
    return best;
}

function capsuleSegment(center, half, axis) {
    const length = Math.max(0, half.y - half.x);
    return { a: subtract(center, scaled(axis, length)), b: subtract(center, scaled(axis, -length)), radius: half.x };
}
function pointOn(segment, t) {
    return subtract(segment.a, scaled(subtract(segment.a, segment.b), t));
}
function closestPoint(segment, point) {
    const d = subtract(segment.b, segment.a);
    const length = dot(d, d);
    return pointOn(segment, length > 1e-12 ? clamp(dot(subtract(point, segment.a), d) / length, 0, 1) : 0);
}
function spherePair(a, ra, b, rb) {
    const d = subtract(b, a);
    const length = Math.sqrt(dot(d, d));
    if (length >= ra + rb) return null;
    return { normal: length > 1e-8 ? scaled(d, 1 / length) : { x: 0, y: 1, z: 0 }, penetration: ra + rb - length };
}
function reverseHit(hit) {
    return hit ? { ...hit, normal: scaled(hit.normal, -1) } : null;
}
function capsuleBox(segment, center, half, axes) {
    // Minimize distance from the capsule's center line to the oriented box.
    const distance = t => {
        const d = subtract(pointOn(segment, t), center);
        const q = axes.map((axis, i) => Math.max(0, Math.abs(dot(d, axis)) - [half.x, half.y, half.z][i]));
        return q.reduce((sum, v) => sum + v * v, 0);
    };
    let lo = 0, hi = 1;
    for (let i = 0; i < 28; i++) {
        const a = (2 * lo + hi) / 3, b = (lo + 2 * hi) / 3;
        if (distance(a) < distance(b)) hi = b;
        else lo = a;
    }
    return sphereVsOrientedBox(pointOn(segment, (lo + hi) / 2), segment.radius, center, half, axes);
}
function capsulePair(a, b) {
    // Alternating projections converge on the closest points of the two segments.
    let pa = a.a, pb = closestPoint(b, pa);
    for (let i = 0; i < 16; i++) {
        pa = closestPoint(a, pb);
        pb = closestPoint(b, pa);
    }
    return spherePair(pa, a.radius, pb, b.radius);
}

function detectCollision(entryA, entryB) {
    const a = entryA.collider;
    const b = entryB.collider;
    const posA = entryA.body.position;
    const posB = entryB.body.position;
    const scaleA = entryA.scale;
    const scaleB = entryB.scale;

    const cA = a.getWorldCenter(posA, scaleA, (entryA.rotation || entryA.object3D?.rotation));
    const cB = b.getWorldCenter(posB, scaleB, (entryB.rotation || entryB.object3D?.rotation));
    const heA = a.getHalfExtents(scaleA, (entryA.rotation || entryA.object3D?.rotation));
    const heB = b.getHalfExtents(scaleB, (entryB.rotation || entryB.object3D?.rotation));
    const axesA = colliderAxes((entryA.rotation || entryA.object3D?.rotation));
    const axesB = colliderAxes((entryB.rotation || entryB.object3D?.rotation));
    const localA = a.getHalfExtents(scaleA);
    const localB = b.getHalfExtents(scaleB);

    // Sphere vs Sphere
    if (a.shape === 'sphere' && b.shape === 'sphere') {
        const dx = cB.x - cA.x;
        const dy = cB.y - cA.y;
        const dz = cB.z - cA.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        const rSum = heA.x + heB.x;
        if (distSq >= rSum * rSum) return null;
        const dist = Math.sqrt(distSq) || 0.0001;
        return {
            normal: distSq > 1e-12 ? { x: dx / dist, y: dy / dist, z: dz / dist } : { x: 0, y: 1, z: 0 },
            penetration: rSum - dist
        };
    }

    // Sphere vs Box
    if (a.shape === 'sphere' && b.shape === 'box') {
        const res = sphereVsOrientedBox(cA, heA.x, cB, localB, axesB);
        return res;
    }
    if (a.shape === 'box' && b.shape === 'sphere') {
        const res = sphereVsOrientedBox(cB, heB.x, cA, localA, axesA);
        if (!res) return null;
        return {
            normal: { x: -res.normal.x, y: -res.normal.y, z: -res.normal.z },
            penetration: res.penetration
        };
    }

    if (a.shape === 'box' && b.shape === 'box') {
        return orientedBoxes(cA, localA, axesA, cB, localB, axesB);
    }

    if (a.shape === 'capsule' || b.shape === 'capsule') {
        const capA = a.shape === 'capsule' ? capsuleSegment(cA, localA, axesA[1]) : null;
        const capB = b.shape === 'capsule' ? capsuleSegment(cB, localB, axesB[1]) : null;
        if (capA && capB) return capsulePair(capA, capB);
        if (capA && b.shape === 'sphere') return spherePair(closestPoint(capA, cB), capA.radius, cB, localB.x);
        if (a.shape === 'sphere' && capB) return spherePair(cA, localA.x, closestPoint(capB, cA), capB.radius);
        if (capA && b.shape === 'box') return capsuleBox(capA, cB, localB, axesB);
        if (a.shape === 'box' && capB) return reverseHit(capsuleBox(capB, cA, localA, axesA));
    }

    // General Box vs Box (and Capsule vs Box / Capsule vs Capsule) AABB MTV
    const ox = (heA.x + heB.x) - Math.abs(cB.x - cA.x);
    if (ox <= 0) return null;
    const oy = (heA.y + heB.y) - Math.abs(cB.y - cA.y);
    if (oy <= 0) return null;
    const oz = (heA.z + heB.z) - Math.abs(cB.z - cA.z);
    if (oz <= 0) return null;

    if (ox <= oy && ox <= oz) {
        return {
            normal: { x: cB.x < cA.x ? -1 : 1, y: 0, z: 0 },
            penetration: ox
        };
    }
    if (oy <= ox && oy <= oz) {
        return {
            normal: { x: 0, y: cB.y < cA.y ? -1 : 1, z: 0 },
            penetration: oy
        };
    }
    return {
        normal: { x: 0, y: 0, z: cB.z < cA.z ? -1 : 1 },
        penetration: oz
    };
}

function sphereVsBox(sCenter, radius, bCenter, bHalf) {
    const closestX = clamp(sCenter.x, bCenter.x - bHalf.x, bCenter.x + bHalf.x);
    const closestY = clamp(sCenter.y, bCenter.y - bHalf.y, bCenter.y + bHalf.y);
    const closestZ = clamp(sCenter.z, bCenter.z - bHalf.z, bCenter.z + bHalf.z);

    const dx = closestX - sCenter.x;
    const dy = closestY - sCenter.y;
    const dz = closestZ - sCenter.z;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (distSq > radius * radius) return null;

    if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        return {
            normal: { x: dx / dist, y: dy / dist, z: dz / dist },
            penetration: radius - dist
        };
    }

    // Center inside box: push out along nearest face
    const px = bHalf.x - Math.abs(sCenter.x - bCenter.x);
    const py = bHalf.y - Math.abs(sCenter.y - bCenter.y);
    const pz = bHalf.z - Math.abs(sCenter.z - bCenter.z);
    if (py <= px && py <= pz) {
        return { normal: { x: 0, y: sCenter.y < bCenter.y ? 1 : -1, z: 0 }, penetration: py + radius };
    }
    if (px <= py && px <= pz) {
        return { normal: { x: sCenter.x < bCenter.x ? 1 : -1, y: 0, z: 0 }, penetration: px + radius };
    }
    return { normal: { x: 0, y: 0, z: sCenter.z < bCenter.z ? 1 : -1 }, penetration: pz + radius };
}

function capsuleVsSphere(capCenter, capR, capHalfLine, sphCenter, sphR) {
    const closestY = clamp(sphCenter.y, capCenter.y - capHalfLine, capCenter.y + capHalfLine);
    const dx = sphCenter.x - capCenter.x;
    const dy = sphCenter.y - closestY;
    const dz = sphCenter.z - capCenter.z;
    const distSq = dx * dx + dy * dy + dz * dz;
    const rSum = capR + sphR;
    if (distSq >= rSum * rSum) return null;
    const dist = Math.sqrt(distSq) || 0.0001;
    return {
        normal: { x: dx / dist, y: dy / dist, z: dz / dist },
        penetration: rSum - dist
    };
}

export class PhysicsWorld {
    constructor(options = {}) {
        this.gravity = options.gravity || { x: 0, y: -9.81, z: 0 };
        this.bodies = new Map(); // id -> { id, body, collider, scale, object3D }
        this.activePairs = new Set();
        this.contacts = new Map();
        this.waterSurfaces = [];
        this.waterContacts = new Map();
        this.collisionListeners = new Set();
        this.fixedTimeStep = 1 / 60;
        this.maxSubSteps = 4;
        this._accumulator = 0;
        this.solverIterations = 4;
        this.lastBroadphaseChecks = 0;
    }

    addBody(id, bodyOptions = {}, colliderOptions = {}, object3D = null, scale = { x: 1, y: 1, z: 1 }) {
        const pos = object3D?.getWorldPosition
            ? object3D.getWorldPosition(object3D.position.clone())
            : object3D ? object3D.position : (bodyOptions.position || { x: 0, y: 0, z: 0 });
        const body = bodyOptions instanceof RigidBody
            ? bodyOptions
            : new RigidBody({ ...bodyOptions, position: pos });
        const collider = colliderOptions instanceof Collider
            ? colliderOptions
            : new Collider(colliderOptions);
        const entry = {
            id,
            body,
            collider,
            collisionEnabled: true,
            scale: { x: scale.x ?? 1, y: scale.y ?? 1, z: scale.z ?? 1 },
            object3D
        };
        this.bodies.set(id, entry);
        return entry;
    }

    removeBody(id) {
        this.bodies.delete(id);
        this.contacts.delete(id);
        this.waterContacts.delete(id);
        for (const pair of Array.from(this.activePairs)) {
            if (pair.startsWith(`${id}|`) || pair.endsWith(`|${id}`)) {
                this.activePairs.delete(pair);
            }
        }
    }

    getBody(id) {
        return this.bodies.get(id) || null;
    }

    setCollisionEnabled(id, enabled) {
        const entry = this.bodies.get(id);
        if (!entry) return false;
        entry.collisionEnabled = Boolean(enabled);
        return true;
    }

    isCollisionEnabled(id) {
        return this.bodies.get(id)?.collisionEnabled ?? false;
    }

    clear() {
        this.bodies.clear();
        this.activePairs.clear();
        this.contacts.clear();
        this.waterSurfaces = [];
        this.waterContacts.clear();
        this._accumulator = 0;
    }

    setWaterSurfaces(surfaces = []) {
        this.waterSurfaces = Array.isArray(surfaces) ? surfaces.filter(surface => surface && surface.id) : [];
        this.waterContacts.clear();
    }

    addWaterSurface(surface) {
        if (!surface?.id) return false;
        this.waterSurfaces = this.waterSurfaces.filter(existing => existing.id !== surface.id);
        this.waterSurfaces.push(surface);
        return true;
    }

    removeWaterSurface(id) {
        const length = this.waterSurfaces.length;
        this.waterSurfaces = this.waterSurfaces.filter(surface => surface.id !== id);
        for (const [bodyId, contacts] of this.waterContacts) {
            const remaining = contacts.filter(contact => contact.waterId !== id);
            if (remaining.length) this.waterContacts.set(bodyId, remaining);
            else this.waterContacts.delete(bodyId);
        }
        return this.waterSurfaces.length !== length;
    }

    isInWater(id) {
        return (this.waterContacts.get(id) || []).length > 0;
    }

    getWaterContacts(id) {
        return (this.waterContacts.get(id) || []).map(contact => ({ ...contact }));
    }

    onCollision(callback) {
        this.collisionListeners.add(callback);
        return () => this.collisionListeners.delete(callback);
    }

    _emitCollision(phase, idA, idB, normal, penetration) {
        const event = { phase, a: idA, b: idB, normal, penetration };
        for (const fn of this.collisionListeners) {
            try {
                fn(event);
            } catch {
                // Keep physics stepping even if listener throws
            }
        }
    }

    getContacts(id) {
        return (this.contacts.get(id) || []).map(contact => ({
            ...contact, normal: { ...contact.normal }
        }));
    }

    isGrounded(id, maxSlopeDegrees = 50) {
        const limit = Math.cos(clamp(Number(maxSlopeDegrees) || 0, 0, 89) * Math.PI / 180);
        return (this.contacts.get(id) || []).some(contact => contact.normal.y <= -limit);
    }

    step(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
        const clampedDt = Math.min(deltaTime, 0.1);
        this._accumulator += clampedDt;
        let steps = 0;
        while (this._accumulator >= this.fixedTimeStep && steps < this.maxSubSteps) {
            this._fixedStep(this.fixedTimeStep);
            this._accumulator -= this.fixedTimeStep;
            steps++;
        }
        // Drop excess time after a stall so the simulation can recover.
        if (steps === this.maxSubSteps && this._accumulator >= this.fixedTimeStep) {
            this._accumulator %= this.fixedTimeStep;
        }
    }

    _fixedStep(dt) {
        const list = Array.from(this.bodies.values());

        // Sync kinematic / scripted transforms before applying water forces or integrating.
        for (const entry of list) {
            if (!entry.object3D) continue;
            const obj = entry.object3D;
            const position = obj.getWorldPosition ? obj.getWorldPosition(obj.position.clone()) : obj.position;
            if (entry.body.type !== 'dynamic') {
                entry.body.position.x = position.x;
                entry.body.position.y = position.y;
                entry.body.position.z = position.z;
            }
            const scale = obj.getWorldScale ? obj.getWorldScale(obj.scale.clone()) : obj.scale;
            entry.scale.x = scale.x;
            entry.scale.y = scale.y;
            entry.scale.z = scale.z;
            if (obj.getWorldQuaternion) {
                entry.rotation = obj.rotation.clone().setFromQuaternion(obj.getWorldQuaternion(obj.quaternion.clone()));
            }
        }

        this._applyWaterForces(list, dt);
        for (const entry of list) entry.body.integrate(dt, this.gravity);

        // Compute AABBs once per step
        const aabbs = list.map((e) => e.collider.getAABB(e.body.position, e.scale, (e.rotation || e.object3D?.rotation)));
        const newPairs = new Set();
        this.contacts.clear();
        const addContact = (id, otherId, normal) => {
            if (!this.contacts.has(id)) this.contacts.set(id, []);
            this.contacts.get(id).push({ otherId, normal });
        };

        this.lastBroadphaseChecks = 0;
        for (let iter = 0; iter < this.solverIterations; iter++) {
            // Sweep and prune forward from each body's minimum X instead of rescanning
            // every earlier body. Sparse, spread-out scenes stay close to O(N log N).
            const order = list.map((_, i) => i).sort((a, b) =>
                aabbs[a].min.x - aabbs[b].min.x || a - b);
            for (let left = 0; left < order.length; left++) {
                const i = order[left];
                for (let right = left + 1; right < order.length; right++) {
                    const j = order[right];
                    this.lastBroadphaseChecks++;
                    if (aabbs[j].min.x > aabbs[i].max.x) break;
                    if (list[i].body.invMass === 0 && list[j].body.invMass === 0) continue;

                    // Keep collider orientation and event IDs stable by insertion order.
                    const ai = Math.min(i, j), bi = Math.max(i, j);
                    const entryA = list[ai], entryB = list[bi];
                    if (entryA.collisionEnabled === false || entryB.collisionEnabled === false) continue;
                    if (!aabbOverlap(aabbs[ai], aabbs[bi])) continue;
                    const hit = detectCollision(entryA, entryB);
                    if (!hit) continue;

                    const pairKey = entryA.id < entryB.id ? `${entryA.id}|${entryB.id}` : `${entryB.id}|${entryA.id}`;
                    if (iter === 0) {
                        newPairs.add(pairKey);
                        const phase = this.activePairs.has(pairKey) ? 'stay' : 'enter';
                        if (!entryA.collider.isTrigger && !entryB.collider.isTrigger) {
                            addContact(entryA.id, entryB.id, hit.normal);
                            addContact(entryB.id, entryA.id, scaled(hit.normal, -1));
                        }
                        this._emitCollision(phase, entryA.id, entryB.id, hit.normal, hit.penetration);
                    }
                    if (entryA.collider.isTrigger || entryB.collider.isTrigger) continue;
                    this._resolveCollision(entryA.body, entryB.body, hit.normal, hit.penetration);
                    aabbs[ai] = entryA.collider.getAABB(entryA.body.position, entryA.scale, (entryA.rotation || entryA.object3D?.rotation));
                    aabbs[bi] = entryB.collider.getAABB(entryB.body.position, entryB.scale, (entryB.rotation || entryB.object3D?.rotation));
                }
            }
        }

        // Emit exit events
        for (const pairKey of this.activePairs) {
            if (!newPairs.has(pairKey)) {
                const [idA, idB] = pairKey.split('|');
                this._emitCollision('exit', idA, idB, null, 0);
            }
        }
        this.activePairs = newPairs;

        // Push updated dynamic positions back to Three.js objects
        for (const entry of list) {
            if (entry.object3D && entry.body.type === 'dynamic') {
                const obj = entry.object3D;
                const position = obj.position.clone ? obj.position.clone() : null;
                if (position) {
                    position.set(entry.body.position.x, entry.body.position.y, entry.body.position.z);
                    if (obj.parent) obj.parent.worldToLocal(position);
                    obj.position.copy(position);
                } else {
                    Object.assign(obj.position, entry.body.position);
                }
            }
        }
    }

    _applyWaterForces(list, dt) {
        this.waterContacts.clear();
        if (this.waterSurfaces.length === 0) return;
        const surfaces = this.waterSurfaces.map(waterFrame);

        for (const entry of list) {
            const rotation = entry.rotation || entry.object3D?.rotation;
            const center = entry.collider.getWorldCenter(entry.body.position, entry.scale, rotation);
            const localHalf = entry.collider.getHalfExtents(entry.scale);
            const bodyAxes = colliderAxes(rotation);
            const projectedRadius = axis =>
                localHalf.x * Math.abs(dot(bodyAxes[0], axis)) +
                localHalf.y * Math.abs(dot(bodyAxes[1], axis)) +
                localHalf.z * Math.abs(dot(bodyAxes[2], axis));
            const contacts = [];

            for (const surface of surfaces) {
                if (!surface?.center || !surface.normal || !surface.axisX || !surface.axisY) continue;
                const relative = subtract(center, surface.center);
                const normalDistance = dot(relative, surface.normal);
                const normalRadius = projectedRadius(surface.normal);
                if (normalRadius <= 1e-8) continue;
                const localX = dot(relative, surface.axisX);
                const localY = dot(relative, surface.axisY);
                const radiusX = projectedRadius(surface.axisX);
                const radiusY = projectedRadius(surface.axisY);
                if (Math.abs(localX) > surface.halfWidth + radiusX || Math.abs(localY) > surface.halfDepth + radiusY) continue;

                const submersion = clamp((normalRadius - normalDistance) / (2 * normalRadius), 0, 1);
                if (submersion <= 0) continue;
                contacts.push({ waterId: surface.id, submersion });

                if (entry.body.invMass <= 0) continue;
                const water = surface.water || {};
                const nonNegative = (value, fallback) => {
                    const number = Number(value);
                    return Number.isFinite(number) ? Math.max(0, number) : fallback;
                };
                const density = nonNegative(water.density ?? 1, 1);
                const buoyancy = nonNegative(water.buoyancy ?? 1.35, 1.35);
                const drag = nonNegative(water.drag ?? 1.6, 1.6);
                const gravityAlongNormal = dot(this.gravity, surface.normal);
                if (entry.body.useGravity && gravityAlongNormal < 0) {
                    const lift = entry.body.mass * -gravityAlongNormal * density * buoyancy * submersion;
                    entry.body.applyForce(surface.normal.x * lift, surface.normal.y * lift, surface.normal.z * lift);
                }
                const dragFactor = Math.max(0, 1 - drag * submersion * dt);
                entry.body.velocity.x *= dragFactor;
                entry.body.velocity.y *= dragFactor;
                entry.body.velocity.z *= dragFactor;
            }
            if (contacts.length) this.waterContacts.set(entry.id, contacts);
        }
    }

    _resolveCollision(bodyA, bodyB, normal, penetration) {
        const invMassSum = bodyA.invMass + bodyB.invMass;
        if (invMassSum <= 0) return;

        // Positional correction to prevent sinking
        const slop = 0.002;
        const percent = 0.8;
        const corrMag = Math.max(penetration - slop, 0) / invMassSum * percent;
        const cx = corrMag * normal.x;
        const cy = corrMag * normal.y;
        const cz = corrMag * normal.z;

        bodyA.position.x -= cx * bodyA.invMass;
        bodyA.position.y -= cy * bodyA.invMass;
        bodyA.position.z -= cz * bodyA.invMass;

        bodyB.position.x += cx * bodyB.invMass;
        bodyB.position.y += cy * bodyB.invMass;
        bodyB.position.z += cz * bodyB.invMass;

        // Relative velocity along normal
        const rvx = bodyB.velocity.x - bodyA.velocity.x;
        const rvy = bodyB.velocity.y - bodyA.velocity.y;
        const rvz = bodyB.velocity.z - bodyA.velocity.z;
        const velAlongNormal = rvx * normal.x + rvy * normal.y + rvz * normal.z;

        if (velAlongNormal > 0) return;

        const restitution = Math.min(bodyA.restitution, bodyB.restitution);
        const j = -(1 + restitution) * velAlongNormal / invMassSum;

        const ix = j * normal.x;
        const iy = j * normal.y;
        const iz = j * normal.z;

        bodyA.velocity.x -= ix * bodyA.invMass;
        bodyA.velocity.y -= iy * bodyA.invMass;
        bodyA.velocity.z -= iz * bodyA.invMass;

        bodyB.velocity.x += ix * bodyB.invMass;
        bodyB.velocity.y += iy * bodyB.invMass;
        bodyB.velocity.z += iz * bodyB.invMass;

        // Friction impulse along tangent
        const tx = rvx - velAlongNormal * normal.x;
        const ty = rvy - velAlongNormal * normal.y;
        const tz = rvz - velAlongNormal * normal.z;
        const tLen = Math.sqrt(tx * tx + ty * ty + tz * tz);
        if (tLen > 1e-5) {
            const utx = tx / tLen;
            const uty = ty / tLen;
            const utz = tz / tLen;
            const jt = -(rvx * utx + rvy * uty + rvz * utz) / invMassSum;
            const mu = Math.sqrt(bodyA.friction * bodyB.friction);
            const frictionMag = clamp(jt, -j * mu, j * mu);
            bodyA.velocity.x -= utx * frictionMag * bodyA.invMass;
            bodyA.velocity.y -= uty * frictionMag * bodyA.invMass;
            bodyA.velocity.z -= utz * frictionMag * bodyA.invMass;
            bodyB.velocity.x += utx * frictionMag * bodyB.invMass;
            bodyB.velocity.y += uty * frictionMag * bodyB.invMass;
            bodyB.velocity.z += utz * frictionMag * bodyB.invMass;
        }
    }
}
