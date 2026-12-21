/**
 * RigidBody.js - Pure JavaScript rigid body state and force integration.
 */

export class RigidBody {
    constructor(options = {}) {
        this.type = options.type || 'dynamic'; // 'static' | 'dynamic' | 'kinematic'
        this.mass = Math.max(0.001, Number(options.mass ?? 1.0));
        this.invMass = this.type === 'dynamic' ? 1 / this.mass : 0;
        this.useGravity = options.useGravity !== false;
        this.friction = Math.min(1, Math.max(0, Number(options.friction ?? 0.5)));
        this.restitution = Math.min(1, Math.max(0, Number(options.restitution ?? 0.35)));
        this.linearDamping = Math.min(1, Math.max(0, Number(options.linearDamping ?? 0.02)));
        this.angularDamping = Math.min(1, Math.max(0, Number(options.angularDamping ?? 0.05)));

        this.position = {
            x: Number(options.position?.x ?? 0),
            y: Number(options.position?.y ?? 0),
            z: Number(options.position?.z ?? 0)
        };
        this.velocity = {
            x: Number(options.velocity?.x ?? 0),
            y: Number(options.velocity?.y ?? 0),
            z: Number(options.velocity?.z ?? 0)
        };
        this.force = { x: 0, y: 0, z: 0 };
        this.isSleeping = false;
    }

    setType(type) {
        this.type = type;
        this.invMass = type === 'dynamic' ? 1 / Math.max(0.001, this.mass) : 0;
        if (type !== 'dynamic') {
            this.velocity.x = 0;
            this.velocity.y = 0;
            this.velocity.z = 0;
            this.force.x = 0;
            this.force.y = 0;
            this.force.z = 0;
        }
    }

    setMass(mass) {
        this.mass = Math.max(0.001, Number(mass) || 1);
        this.invMass = this.type === 'dynamic' ? 1 / this.mass : 0;
    }

    applyForce(fx, fy, fz) {
        if (this.type !== 'dynamic') return;
        this.force.x += fx;
        this.force.y += fy;
        this.force.z += fz;
        this.isSleeping = false;
    }

    applyImpulse(ix, iy, iz) {
        if (this.type !== 'dynamic') return;
        this.velocity.x += ix * this.invMass;
        this.velocity.y += iy * this.invMass;
        this.velocity.z += iz * this.invMass;
        this.isSleeping = false;
    }

    integrate(dt, gravity) {
        if (this.type !== 'dynamic' || this.isSleeping) return;
        if (this.useGravity) {
            this.velocity.x += gravity.x * dt;
            this.velocity.y += gravity.y * dt;
            this.velocity.z += gravity.z * dt;
        }
        this.velocity.x += this.force.x * this.invMass * dt;
        this.velocity.y += this.force.y * this.invMass * dt;
        this.velocity.z += this.force.z * this.invMass * dt;

        const damp = Math.max(0, 1 - this.linearDamping * dt * 60);
        this.velocity.x *= damp;
        this.velocity.y *= damp;
        this.velocity.z *= damp;

        this.position.x += this.velocity.x * dt;
        this.position.y += this.velocity.y * dt;
        this.position.z += this.velocity.z * dt;

        this.force.x = 0;
        this.force.y = 0;
        this.force.z = 0;
    }
}
