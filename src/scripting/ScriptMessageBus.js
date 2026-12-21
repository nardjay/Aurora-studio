/** Runtime-scoped, channel-based messaging between attached game scripts. */
export class ScriptMessageBus {
    constructor(logger = null) {
        this.logger = logger;
        this.channels = new Map();
        this.queue = [];
    }

    _channelName(channel) {
        const name = String(channel ?? '').trim();
        if (!name || name.length > 128) throw new TypeError('Message channel must be 1–128 characters.');
        return name;
    }

    subscribe(channel, callback, listenerName = 'script') {
        const name = this._channelName(channel);
        if (typeof callback !== 'function') throw new TypeError('Message listener must be a function.');
        const listener = { callback, listenerName };
        let listeners = this.channels.get(name);
        if (!listeners) this.channels.set(name, listeners = new Set());
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
            if (!listeners.size) this.channels.delete(name);
        };
    }

    broadcast(channel, payload, senderId = null) {
        const name = this._channelName(channel);
        const recipients = this.channels.get(name)?.size || 0;
        // Queue even with no current listener so scripts can broadcast during onStart
        // before later scripts finish registering their subscriptions.
        this.queue.push({ channel: name, payload: structuredClone(payload), senderId });
        return recipients;
    }

    flush() {
        // Deliver only messages queued before this flush. Messages sent by a handler
        // are deferred until the next tick to prevent recursive broadcast loops.
        const batch = this.queue.splice(0, this.queue.length);
        for (const message of batch) {
            const listeners = [...(this.channels.get(message.channel) || [])];
            for (const listener of listeners) {
                try {
                    listener.callback(structuredClone(message.payload), Object.freeze({
                        channel: message.channel,
                        senderId: message.senderId
                    }));
                } catch (error) {
                    this.logger?.error(`Message listener error (${listener.listenerName}): ${error.message}`, error);
                    this.channels.get(message.channel)?.delete(listener);
                }
            }
            if (!this.channels.get(message.channel)?.size) this.channels.delete(message.channel);
        }
    }

    clear() {
        this.channels.clear();
        this.queue.length = 0;
    }
}
