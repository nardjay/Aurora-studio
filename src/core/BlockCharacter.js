// Built-in articulated block character.
export const CHARACTER_SCRIPT = `export default {
    onStart(api) {
        this.parts = Object.fromEntries(api.getChildren().map(part => [part.name, part.id]));
        this.phase = 0;
        api.camera.follow();
    },

    onUpdate(dt, api) {
        let x = api.input.getAxis('moveLeft', 'moveRight');
        let z = api.input.getAxis('moveForward', 'moveBackward');
        const direction = api.character.getMoveDirection(x, z);
        x = direction.x;
        z = direction.z;
        const length = Math.hypot(x, z);
        if (length > 0) { x /= length; z /= length; }
        const speed = api.input.getAction('sprint') ? api.starterPlayer.sprintSpeed : api.starterPlayer.walkSpeed;
        const velocity = api.getVelocity();
        const jump = api.input.isKeyPressed('Space') && Math.abs(velocity.y) < 0.12;
        api.setVelocity(x * speed, jump ? api.starterPlayer.jumpPower : velocity.y, z * speed);
        if (length > 0) api.setRotation(0, Math.atan2(x, z) * 180 / Math.PI, 0);
        this.phase += dt * (length > 0 ? 9 : 0);
        const swing = length > 0 ? Math.sin(this.phase) * 30 : 0;
        for (const [name, angle] of [
            ['Left Shoulder', swing], ['Right Shoulder', -swing],
            ['Left Hip', -swing], ['Right Hip', swing]
        ]) {
            if (this.parts[name]) api.setRotation(angle, 0, 0, this.parts[name]);
        }
    },

    onDestroy(api) {
        api.camera.stopFollow();
    }
};`;

export function createBlockCharacter(scene, scripts) {
    const script = scripts.getAllScripts().find(s => s.source === CHARACTER_SCRIPT)
        || scripts.createScript('BlockCharacter.js', CHARACTER_SCRIPT);
    const root = scene.createEntity('group', {
        name: 'Block Character', position: [0, 2.85, 4],
        scripts: [script.id],
        physics: {
            enabled: true, type: 'dynamic', mass: 1, useGravity: true, friction: 0.5, restitution: 0,
            collider: { shape: 'box', size: [3.9, 5.2, 1.1], offset: [0, -0.25, 0], isTrigger: false }
        }
    });
    const skin = '#f5c45d', shirt = '#4285df', pants = '#41864b', dark = '#202432';
    const cube = (name, parentId, position, scale, color) => scene.createEntity('cube', {
        name, parentId, position, scale, material: { color, roughness: 0.7 }
    });
    const joint = (name, position) => scene.createEntity('group', { name, parentId: root.id, position });
    cube('Torso', root.id, [0, 0, 0], [2, 1.9, 1], shirt);
    const head = cube('Head', root.id, [0, 1.6, 0], [1.25, 1.2, 1.1], skin);
    // Face details are children of the character root so their sizes stay in scene units.
    cube('Left Eye', root.id, [-0.23, 1.72, 0.57], [0.13, 0.19, 0.06], dark);
    cube('Right Eye', root.id, [0.23, 1.72, 0.57], [0.13, 0.19, 0.06], dark);
    cube('Smile', root.id, [0, 1.39, 0.57], [0.4, 0.07, 0.06], dark);
    for (const [side, sign] of [['Left', -1], ['Right', 1]]) {
        const shoulder = joint(side + ' Shoulder', [sign * 1.45, 0.9, 0]);
        cube(side + ' Arm', shoulder.id, [0, -0.95, 0], [0.9, 1.9, 1], skin);
        const hip = joint(side + ' Hip', [sign * 0.5, -0.95, 0]);
        cube(side + ' Leg', hip.id, [0, -0.95, 0], [0.96, 1.9, 1], pants);
    }
    return root;
}
