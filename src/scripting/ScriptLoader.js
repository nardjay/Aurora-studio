/**
 * ScriptLoader.js - Loads user ES module scripts via Blob URLs (no eval()).
 */

// Tokens user scripts may not use. This static scan is a guardrail (obfuscation
// can bypass it) — the CSP meta tag in index.html is the real network/eval boundary.
const BANNED_PATTERNS = [
    [/\bfetch\s*\(/, 'fetch()'],
    [/\bXMLHttpRequest\b/, 'XMLHttpRequest'],
    [/\bWebSocket\b/, 'WebSocket'],
    [/\bnew\s+Worker\b/, 'Worker'],
    [/\beval\s*\(/, 'eval()'],
    [/\bnew\s+Function\s*\(/, 'new Function()'],
    [/\bimport\s*\(/, 'dynamic import()'],
    [/\bdocument\s*\./, 'document'],
    [/\bwindow\s*\./, 'window'],
    [/\bglobalThis\b/, 'globalThis'],
    [/\blocalStorage\b/, 'localStorage'],
    [/\bsessionStorage\b/, 'sessionStorage'],
    [/\bindexedDB\b/, 'indexedDB'],
    [/\bnavigator\s*\./, 'navigator']
];

function stripComments(source) {
    return source
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/\/\/[^\n]*/g, ' ');
}

/** Throw if a script source uses a banned capability. Called before import(). */
export function assertScriptSourceAllowed(sourceCode, scriptName = 'script') {
    const code = stripComments(String(sourceCode || ''));
    for (const [pattern, label] of BANNED_PATTERNS) {
        if (pattern.test(code)) {
            throw new Error(
                `Script "${scriptName}" blocked: "${label}" is not allowed. ` +
                'Aurora scripts run in a restricted scope — use the api object (input, ui, audio, physics) instead.'
            );
        }
    }
}

export class ScriptLoader {
    constructor() {
        this._urls = new Set();
    }

    async loadModuleFromSource(sourceCode, scriptName = 'script.js') {
        assertScriptSourceAllowed(sourceCode, scriptName);
        const header = `/* Aurora Runtime Script: ${scriptName} */\n`;
        const blob = new Blob([header + sourceCode], { type: 'text/javascript' });
        const url = URL.createObjectURL(blob);
        this._urls.add(url);
        try {
            const mod = await import(/* @vite-ignore */ url);
            return this._normalizeModule(mod);
        } finally {
            // Keep revoked cleanly during cleanup rather than immediately in case browser caches lazily
            setTimeout(() => {
                URL.revokeObjectURL(url);
                this._urls.delete(url);
            }, 5000);
        }
    }

    _normalizeModule(mod) {
        if (!mod) return { onStart: null, onUpdate: null, onDestroy: null, onCollision: null };

        // Support: export default class MyScript { onStart() {} onUpdate(dt) {} onDestroy() {} }
        if (typeof mod.default === 'function') {
            const instance = new mod.default();
            return {
                instance,
                onStart: typeof instance.onStart === 'function' ? instance.onStart.bind(instance) : null,
                onUpdate: typeof instance.onUpdate === 'function' ? instance.onUpdate.bind(instance) : null,
                onDestroy: typeof instance.onDestroy === 'function' ? instance.onDestroy.bind(instance) : null,
                onCollision: typeof instance.onCollision === 'function' ? instance.onCollision.bind(instance) : null
            };
        }

        // Support: export default { onStart(api) {}, onUpdate(dt, api) {}, onDestroy(api) {} }
        if (mod.default && typeof mod.default === 'object') {
            return {
                instance: mod.default,
                onStart: typeof mod.default.onStart === 'function' ? mod.default.onStart.bind(mod.default) : null,
                onUpdate: typeof mod.default.onUpdate === 'function' ? mod.default.onUpdate.bind(mod.default) : null,
                onDestroy: typeof mod.default.onDestroy === 'function' ? mod.default.onDestroy.bind(mod.default) : null,
                onCollision: typeof mod.default.onCollision === 'function' ? mod.default.onCollision.bind(mod.default) : null
            };
        }

        // Support named exports: export function onStart(api) {}
        return {
            instance: mod,
            onStart: typeof mod.onStart === 'function' ? mod.onStart : null,
            onUpdate: typeof mod.onUpdate === 'function' ? mod.onUpdate : null,
            onDestroy: typeof mod.onDestroy === 'function' ? mod.onDestroy : null,
            onCollision: typeof mod.onCollision === 'function' ? mod.onCollision : null
        };
    }

    cleanup() {
        for (const url of this._urls) {
            URL.revokeObjectURL(url);
        }
        this._urls.clear();
    }
}
