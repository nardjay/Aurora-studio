import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import { PlayCameraController } from '../src/runtime/PlayCameraController.js';
import { uiLayout } from '../src/editor/UILayout.js';
import { createScriptContext } from '../src/scripting/ScriptAPI.js';
import { EventSystem } from '../src/core/EventSystem.js';

const target = new THREE.Group();
target.position.set(1, 2, 3);
const listeners = new Map();
const element = {
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: name => listeners.delete(name),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    setPointerCapture: () => {}
};
const camera = { active: new THREE.PerspectiveCamera(), domElement: element,
    controls: { target: new THREE.Vector3(), enabled: true } };
const manager = { getObject3D: () => target, getPickableObjects: () => [], getEntity: () => null };
const controller = new PlayCameraController(camera, manager, () => 'player');
controller.update(target);
assert.equal(camera.controls.enabled, false);
assert.equal(camera.controls.target.y, 2.5);
controller.yaw = Math.PI / 2;
const dir = controller.moveDirection(0, -1);
assert.ok(Math.abs(dir.x + 1) < 1e-8 && Math.abs(dir.z) < 1e-8);
controller.goal = { x: 4, z: 3 };
assert.equal(controller.moveDirection(0, 0).x, 1);
controller.moveDirection(1, 0);
assert.equal(controller.goal, null);
listeners.get('wheel')({ deltaY: 100, preventDefault() {} });
assert.ok(controller.distance > 9);
controller.stop();
assert.equal(camera.controls.enabled, true);
controller.dispose();
assert.equal(listeners.size, 0);

const layout = uiLayout({ anchor: 'Bottom Right', x: 10, y: 20, width: 100, height: 40 });
assert.equal(layout.style.right, '10px');
assert.equal(layout.style.bottom, '20px');
assert.equal(layout.xSign, -1);
assert.equal(layout.resizeY, -1);
const center = uiLayout({ anchor: 'Center', x: 0, y: 0, width: 100, height: 40 });
assert.equal(center.resizeX, 0.5);

const events = new EventSystem();
const button = { id: 'b', name: 'Play', type: 'Button' };
const progress = { id: 'p', name: 'Health', type: 'ProgressBar' };
const api = createScriptContext({ entityId: 'player', runtime: { elapsedTime: 0 }, physics: {},
    engine: { events, sceneManager: { settings: { uiElements: [button, progress] } } } });
let clicks = 0;
api.ui.onClick('Play', () => clicks++);
events.emit('ui:clicked', 'b');
api.ui.setValue('Health', 2);
assert.equal(progress.value, 1);
api.ui.setVisible('Play', false);
assert.equal(button.visible, false);
api._dispose();
events.emit('ui:clicked', 'b');
assert.equal(clicks, 1);
console.log('PASS camera-ui.test.js');
