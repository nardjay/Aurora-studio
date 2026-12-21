/**
 * Logger.js - Structured ring-buffered logger for editor console & diagnostics.
 */

export class Logger {
    constructor(maxEntries = 300) {
        this.maxEntries = maxEntries;
        this.entries = [];
        this.listeners = new Set();
    }

    _push(level, message, details = null) {
        const entry = {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            time: new Date().toLocaleTimeString(),
            level,
            message: String(message),
            details
        };
        this.entries.push(entry);
        if (this.entries.length > this.maxEntries) {
            this.entries.shift();
        }
        for (const fn of this.listeners) {
            try {
                fn(entry);
            } catch {
                // Avoid recursive logging errors
            }
        }
        if (typeof console !== 'undefined') {
            const consoleFn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
            consoleFn(`[Aurora:${level.toUpperCase()}]`, message, details ?? '');
        }
        return entry;
    }

    info(message, details = null) {
        return this._push('info', message, details);
    }

    warn(message, details = null) {
        return this._push('warn', message, details);
    }

    error(message, details = null) {
        return this._push('error', message, details);
    }

    clear() {
        this.entries = [];
        for (const fn of this.listeners) {
            try {
                fn({ level: 'clear', message: '', time: '' });
            } catch {
                // Ignore
            }
        }
    }

    subscribe(fn) {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    }

    getEntries(filter = 'all') {
        if (filter === 'all') return [...this.entries];
        return this.entries.filter((e) => e.level === filter);
    }
}

export const logger = new Logger();
