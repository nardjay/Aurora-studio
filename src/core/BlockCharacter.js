// Built-in articulated character controller with smoothed locomotion and traversal states.
export const CHARACTER_SCRIPT = `export default {
    onStart(api) {
        this.parts = Object.fromEntries(api.getChildren().map(part => [part.name, part.id]));
        this.zones = new Set();
        this.pose = {};
        this.phase = 0;
        this.mode = 'idle';
        api.camera.follow();
    },

    onCollision(event, api) {
        const otherId = event.a === api.entityId ? event.b : event.a;
        const otherName = api.getName(otherId);
        if (otherName !== 'Water Swim Zone' && otherName !== 'Chef Climb Zone') return;
        if (event.phase === 'enter' || event.phase === 'stay') this.zones.add(otherName);
        if (event.phase === 'exit') this.zones.delete(otherName);
    },

    onUpdate(dt, api) {
        const rawX = api.input.getAxis('moveLeft', 'moveRight');
        const rawZ = api.input.getAxis('moveForward', 'moveBackward');
        const direction = api.character.getMoveDirection(rawX, rawZ);
        let x = direction.x, z = direction.z;
        const length = Math.hypot(x, z);
        if (length > 1) { x /= length; z /= length; }

        const climbing = this.zones.has('Chef Climb Zone') && !this.zones.has('Water Swim Zone');
        const swimming = this.zones.has('Water Swim Zone') && !climbing;
        const velocity = api.getVelocity();
        const sprinting = api.input.getAction('sprint');
        const walkSpeed = api.starterPlayer.walkSpeed;
        let mode = 'idle';

        if (climbing) {
            const vertical = api.input.getAxis('moveBackward', 'moveForward');
            if (api.input.isKeyPressed('Space')) {
                this.zones.delete('Chef Climb Zone');
                api.setVelocity(x * walkSpeed, api.starterPlayer.jumpPower, z * walkSpeed);
                mode = 'jump';
            } else {
                const gravityCompensation = 9.81 * Math.min(dt, 0.05);
                api.setVelocity(x * walkSpeed * 0.28, vertical * 2.6 + gravityCompensation, z * walkSpeed * 0.28);
                mode = Math.abs(vertical) > 0.08 ? 'climb' : 'climbIdle';
            }
        } else if (swimming) {
            const vertical = (api.input.isKeyDown('Space') ? 1 : 0) -
                (api.input.isKeyDown('ControlLeft') || api.input.isKeyDown('ControlRight') ? 1 : 0);
            const targetY = vertical * 2.25 + (vertical === 0 ? 0.18 : 0);
            const buoyantY = velocity.y + (targetY - velocity.y) * Math.min(1, dt * 5) + 9.81 * Math.min(dt, 0.05);
            api.setVelocity(x * 2.5, buoyantY, z * 2.5);
            if (api.input.isKeyPressed('Space')) api.setVelocity(x * 2.5, 3.8, z * 2.5);
            mode = length > 0.08 || vertical !== 0 ? 'swim' : 'tread';
        } else {
            const speed = sprinting ? api.starterPlayer.sprintSpeed : walkSpeed;
            api.character.move(x, z, { speed: length > 0.08 ? speed : 0, acceleration: 18, dt });
            if (api.input.isKeyPressed('Space')) api.character.jump();
            if (length > 0.08) mode = sprinting ? 'run' : 'walk';
            else if (!api.character.isGrounded()) mode = velocity.y > 0.2 ? 'jump' : 'fall';
        }

        const locomotion = mode === 'walk' ? 1 : mode === 'run' ? 1.75 : mode === 'climb' ? 0.85 : mode === 'swim' ? 0.75 : 0;
        this.phase += dt * (locomotion ? 10 * locomotion : 2.2);
        const wave = Math.sin(this.phase);
        const bob = Math.sin(this.phase * 2) * 2.5;
        let target = {
            'Left Shoulder': 0, 'Right Shoulder': 0,
            'Left Hip': 0, 'Right Hip': 0,
            'Torso': 0, 'Head': 0
        };
        if (mode === 'walk' || mode === 'run') {
            const swing = wave * (mode === 'run' ? 48 : 30);
            target = { ...target, 'Left Shoulder': -swing, 'Right Shoulder': swing, 'Left Hip': swing, 'Right Hip': -swing, 'Torso': bob * (mode === 'run' ? 1.4 : 0.6) };
        } else if (mode === 'jump' || mode === 'fall') {
            target = { ...target, 'Left Shoulder': -48, 'Right Shoulder': -48, 'Left Hip': mode === 'jump' ? -12 : 10, 'Right Hip': mode === 'jump' ? -12 : 10, 'Torso': mode === 'jump' ? -8 : 5 };
        } else if (mode === 'swim' || mode === 'tread') {
            target = { ...target, 'Left Shoulder': -42 + wave * 32, 'Right Shoulder': -42 - wave * 32, 'Left Hip': wave * 16, 'Right Hip': -wave * 16, 'Torso': -8 + Math.sin(this.phase * 0.5) * 4 };
        } else if (mode === 'climb' || mode === 'climbIdle') {
            target = { ...target, 'Left Shoulder': -35 + wave * 28, 'Right Shoulder': -35 - wave * 28, 'Left Hip': 25 + wave * 22, 'Right Hip': 25 - wave * 22, 'Torso': -4 };
        } else {
            target = { ...target, 'Left Shoulder': Math.sin(this.phase) * 4, 'Right Shoulder': -Math.sin(this.phase) * 4, 'Head': Math.sin(this.phase * 0.7) * 2 };
        }

        const blend = 1 - Math.exp(-dt * 13);
        for (const [name, angle] of Object.entries(target)) {
            const id = this.parts[name];
            if (!id) continue;
            this.pose[name] = (this.pose[name] || 0) + (angle - (this.pose[name] || 0)) * blend;
            api.setRotation(this.pose[name], 0, 0, id);
        }

        if (length > 0.08 && !climbing) {
            const desiredYaw = Math.atan2(x, z) * 180 / Math.PI;
            const currentYaw = api.getRotation().y;
            const difference = ((desiredYaw - currentYaw + 540) % 360) - 180;
            api.setRotation(0, currentYaw + difference * (1 - Math.exp(-dt * 10)), 0);
        }
        api.ui.setText('Movement', mode === 'swim' || mode === 'tread'
            ? 'SWIM: WASD  ·  SPACE UP  ·  CTRL DOWN'
            : mode === 'climb' || mode === 'climbIdle'
                ? 'CLIMB: W/S  ·  SPACE TO JUMP OFF'
                : 'WASD MOVE  ·  SPACE JUMP  ·  SHIFT SPRINT');
    },

    onDestroy(api) {
        api.camera.stopFollow();
    }
};`;

export function createBlockCharacter(scene, scripts) {
    const script = scripts.getAllScripts().find(s => s.source === CHARACTER_SCRIPT)
        || scripts.createScript('BlockCharacter.js', CHARACTER_SCRIPT);
    const root = scene.createEntity('group', {
        name: 'Character', position: [0, 1.35, 4], scale: [0.26, 0.26, 0.26],
        scripts: [script.id],
        physics: {
            enabled: true, type: 'dynamic', mass: 1, useGravity: true, friction: 0.5, restitution: 0,
            collider: { shape: 'box', size: [3.5, 4.8, 1.8], offset: [0, -0.08, 0], isTrigger: false }
        }
    });
    const skin = '#e7b992', jacket = '#397c91', pants = '#35495d', dark = '#2b282c';
    const part = (type, name, parentId, position, scale, color) => scene.createEntity(type, {
        name, parentId, position, scale,
        material: { color, roughness: 0.68, metalness: 0.02 }, castShadow: true, receiveShadow: true
    });
    const torso = part('sphere', 'Torso', root.id, [0, 0, 0], [1.65, 1.72, 0.9], jacket);
    part('cylinder', 'Collar', root.id, [0, 0.78, 0], [0.58, 0.2, 0.58], '#e6d9bf');
    part('cube', 'Belt', root.id, [0, -0.68, 0.4], [1.15, 0.18, 0.13], '#283742');
    part('cube', 'Belt buckle', root.id, [0, -0.68, 0.49], [0.25, 0.22, 0.06], '#d9b45f');
    const head = part('sphere', 'Head', root.id, [0, 1.53, 0], [1.12, 1.17, 1.02], skin);
    part('sphere', 'Hair', root.id, [0, 2.02, -0.08], [1.12, 0.38, 1.02], '#49352c');
    part('sphere', 'Left Ear', root.id, [-0.58, 1.52, 0], [0.22, 0.28, 0.22], skin);
    part('sphere', 'Right Ear', root.id, [0.58, 1.52, 0], [0.22, 0.28, 0.22], skin);
    part('sphere', 'Left Eye', root.id, [-0.22, 1.57, 0.48], [0.11, 0.15, 0.07], '#fff9ef');
    part('sphere', 'Right Eye', root.id, [0.22, 1.57, 0.48], [0.11, 0.15, 0.07], '#fff9ef');
    part('sphere', 'Left Pupil', root.id, [-0.21, 1.56, 0.54], [0.05, 0.08, 0.04], dark);
    part('sphere', 'Right Pupil', root.id, [0.23, 1.56, 0.54], [0.05, 0.08, 0.04], dark);
    part('sphere', 'Nose', root.id, [0, 1.38, 0.55], [0.13, 0.16, 0.11], '#d99c78');
    part('cube', 'Smile', root.id, [0, 1.18, 0.5], [0.25, 0.045, 0.04], dark);
    part('sphere', 'Chest badge', root.id, [0.42, 0.42, 0.37], [0.18, 0.18, 0.07], '#e6bd68');

    for (const [side, sign] of [['Left', -1], ['Right', 1]]) {
        const shoulder = scene.createEntity('group', {
            name: side + ' Shoulder', parentId: root.id, position: [sign * 1.05, 0.72, 0]
        });
        part('cylinder', side + ' Sleeve', shoulder.id, [0, -0.34, 0], [0.45, 0.82, 0.48], jacket);
        part('cylinder', side + ' Arm', shoulder.id, [0, -0.98, 0], [0.34, 0.92, 0.36], skin);
        part('sphere', side + ' Hand', shoulder.id, [0, -1.48, 0.02], [0.34, 0.31, 0.34], skin);

        const hip = scene.createEntity('group', {
            name: side + ' Hip', parentId: root.id, position: [sign * 0.38, -0.78, 0]
        });
        part('cylinder', side + ' Leg', hip.id, [0, -0.56, 0], [0.5, 1.08, 0.5], pants);
        part('sphere', side + ' Boot', hip.id, [0, -1.14, 0.12], [0.58, 0.3, 0.8], '#282a2d');
        part('cube', side + ' Boot sole', hip.id, [0, -1.29, 0.13], [0.58, 0.08, 0.8], '#d0a75d');
    }
    return root;
}
