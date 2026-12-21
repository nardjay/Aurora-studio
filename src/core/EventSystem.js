/**
 * EventSystem.js - Lightweight synchronous event emitter.
 */

export class EventSystem {
    constructor() {
        this._listeners = new Map();
    }

    on(event, handler) {
        if (!this._listeners.has(event)) {
            this._listeners.set(event, new Set());
        }
        this._listeners.get(event).add(handler);
        return () => this.off(event, handler);
    }

    once(event, handler) {
        const wrapper = (payload) => {
            this.off(event, wrapper);
            handler(payload);
        };
        return this.on(event, wrapper);
    }

    off(event, handler) {
        const set = this._listeners.get(event);
        if (!set) return;
        set.delete(handler);
        if (set.size === 0) {
            this._listeners.delete(event);
        }
    }

    emit(event, payload = undefined) {
        const set = this._listeners.get(event);
        if (!set) return;
        for (const handler of Array.from(set)) {
            handler(payload);
        }
    }

    clear(event = null) {
        if (event) {
            this._listeners.delete(event);
        } else {
            this._listeners.clear();
        }
    }
}
