/**
 * InputManager.js - Keyboard, mouse, scroll wheel, gamepad, and configurable action mapping.
 */

export class InputManager {
    constructor(targetElement = globalThis.window) {
        this.target = targetElement;
        if (!this.target?.addEventListener || !this.target?.removeEventListener) {
            throw new Error('InputManager requires an EventTarget (for example, window or a test event target).');
        }
        this.keysDown = new Set();
        this.keysPressed = new Set();
        this.mouseButtons = new Set();
        this.mousePosition = { x: 0, y: 0 };
        this.mouseDelta = { x: 0, y: 0 };
        this.wheelDelta = 0;
        this.active = false;

        this.actionMap = new Map([
            ['moveForward', ['KeyW', 'ArrowUp']],
            ['moveBackward', ['KeyS', 'ArrowDown']],
            ['moveLeft', ['KeyA', 'ArrowLeft']],
            ['moveRight', ['KeyD', 'ArrowRight']],
            ['jump', ['Space']],
            ['action', ['KeyE', 'Enter']],
            ['sprint', ['ShiftLeft', 'ShiftRight']]
        ]);

        this._onKeyDown = (e) => {
            if (!this.active) return;
            if (!this.keysDown.has(e.code)) {
                this.keysPressed.add(e.code);
            }
            this.keysDown.add(e.code);
        };
        this._onKeyUp = (e) => {
            this.keysDown.delete(e.code);
        };
        this._onMouseDown = (e) => {
            if (!this.active) return;
            this.mouseButtons.add(e.button);
        };
        this._onMouseUp = (e) => {
            this.mouseButtons.delete(e.button);
        };
        this._onMouseMove = (e) => {
            if (!this.active) return;
            this.mouseDelta.x += e.movementX || (e.clientX - this.mousePosition.x);
            this.mouseDelta.y += e.movementY || (e.clientY - this.mousePosition.y);
            this.mousePosition.x = e.clientX;
            this.mousePosition.y = e.clientY;
        };
        this._onWheel = (e) => {
            if (!this.active) return;
            this.wheelDelta += e.deltaY;
        };
        this._onBlur = () => {
            this.keysDown.clear();
            this.keysPressed.clear();
            this.mouseButtons.clear();
        };

        this.target.addEventListener('keydown', this._onKeyDown);
        this.target.addEventListener('keyup', this._onKeyUp);
        this.target.addEventListener('mousedown', this._onMouseDown);
        this.target.addEventListener('mouseup', this._onMouseUp);
        this.target.addEventListener('mousemove', this._onMouseMove);
        this.target.addEventListener('wheel', this._onWheel, { passive: true });
        this.target.addEventListener('blur', this._onBlur);
    }

    setActive(active) {
        this.active = Boolean(active);
        if (!this.active) {
            this._onBlur();
        }
    }

    endFrame() {
        this.keysPressed.clear();
        this.mouseDelta.x = 0;
        this.mouseDelta.y = 0;
        this.wheelDelta = 0;
    }

    isKeyDown(code) {
        return this.keysDown.has(code);
    }

    isKeyPressed(code) {
        return this.keysPressed.has(code);
    }

    isMouseButtonDown(button = 0) {
        return this.mouseButtons.has(button);
    }

    getMousePosition() {
        return { ...this.mousePosition };
    }

    getMouseDelta() {
        return { ...this.mouseDelta };
    }

    setActionBinding(actionName, keyCodes) {
        this.actionMap.set(actionName, Array.isArray(keyCodes) ? keyCodes : [keyCodes]);
    }

    isActionActive(actionName) {
        const codes = this.actionMap.get(actionName);
        if (!codes) return false;
        return codes.some((c) => this.keysDown.has(c));
    }

    getAxis(negativeActionOrKey, positiveActionOrKey) {
        const neg = this.isActionActive(negativeActionOrKey) || this.isKeyDown(negativeActionOrKey) ? 1 : 0;
        const pos = this.isActionActive(positiveActionOrKey) || this.isKeyDown(positiveActionOrKey) ? 1 : 0;
        return pos - neg;
    }

    getGamepadAxis(gamepadIndex = 0, axisIndex = 0) {
        if (typeof navigator === 'undefined' || !navigator.getGamepads) return 0;
        const pads = navigator.getGamepads();
        const pad = pads && pads[gamepadIndex];
        if (!pad || !pad.axes || axisIndex >= pad.axes.length) return 0;
        const v = pad.axes[axisIndex];
        return Math.abs(v) < 0.1 ? 0 : v;
    }

    getBindings() {
        const out = {};
        for (const [k, v] of this.actionMap.entries()) {
            out[k] = [...v];
        }
        return out;
    }

    dispose() {
        this.target.removeEventListener('keydown', this._onKeyDown);
        this.target.removeEventListener('keyup', this._onKeyUp);
        this.target.removeEventListener('mousedown', this._onMouseDown);
        this.target.removeEventListener('mouseup', this._onMouseUp);
        this.target.removeEventListener('mousemove', this._onMouseMove);
        this.target.removeEventListener('wheel', this._onWheel);
        this.target.removeEventListener('blur', this._onBlur);
    }
}
