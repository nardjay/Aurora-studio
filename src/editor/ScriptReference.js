// In-editor examples for the public script API.
export const scriptReference = [
    { group: 'Lifecycle', name: 'Start', code: 'onStart(api) {\n    api.log("Ready");\n},' },
    { group: 'Lifecycle', name: 'Update', code: 'onUpdate(dt, api) {\n    \n},' },
    { group: 'Lifecycle', name: 'Collision', code: 'onCollision(event, api) {\n    if (event.phase === "enter") api.log(event.b);\n},' },
    { group: 'Character', name: 'Camera-relative direction', code: 'const direction = api.character.getMoveDirection(x, z);' },
    { group: 'Character', name: 'Move with keys or click', code: 'const dir = api.character.getMoveDirection(\\n    api.input.getAxis("moveLeft", "moveRight"),\\n    api.input.getAxis("moveForward", "moveBackward")\\n);\\napi.character.move(dir.x, dir.z, { speed: 5 });' },
    { group: 'Character', name: 'Jump when pressed', code: 'if (api.input.isKeyPressed("Space")) api.character.jump(7);' },
    { group: 'Character', name: 'Check ground', code: 'const grounded = api.character.isGrounded(50);' },
    { group: 'Character', name: 'Follow with camera', code: 'api.camera.follow();' },
    { group: 'Physics', name: 'Read velocity', code: 'const velocity = api.getVelocity();' },
    { group: 'Physics', name: 'Set velocity', code: 'api.setVelocity(0, 5, 0);' },
    { group: 'Physics', name: 'Apply impulse', code: 'api.applyImpulse(0, 5, 0);' },
    { group: 'Physics', name: 'Read contacts', code: 'const contacts = api.getContacts();' },
    { group: 'Scene', name: 'Find object', code: 'const target = api.findObject("Target");' },
    { group: 'Scene', name: 'Set position', code: 'api.setPosition(0, 2, 0);' },
    { group: 'Scene', name: 'Rotate', code: 'api.rotate(0, 90 * dt, 0);' },
    { group: 'UI', name: 'Set text', code: 'api.ui.setText("Score", "Score 0");' },
    { group: 'UI', name: 'Show or hide', code: 'api.ui.setVisible("Panel", true);' },
    { group: 'UI', name: 'Set progress', code: 'api.ui.setValue("Health", 0.75);' },
    { group: 'UI', name: 'Button click', code: 'api.ui.onClick("Play", () => {\\n    api.log("Clicked");\\n});' },
    { group: 'Audio', name: 'Play tone', code: 'api.audio.playTone(440, 0.2);' }
];
