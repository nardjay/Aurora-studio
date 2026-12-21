/**
 * main.js - Bootstraps Aurora 3D Engine and connects the editor UI.
 */

import { Engine } from './core/Engine.js?v=scale-no-move2';
import { Editor } from './editor/Editor.js?v=children-menu1';

async function bootstrap() {
    const viewportContainer = document.getElementById('viewport-container');
    const engine = new Engine(viewportContainer);

    const editor = new Editor(engine, {
        toolbarContainer: document.getElementById('toolbar'),
        hierarchyContainer: document.getElementById('hierarchy-panel'),
        inspectorContainer: document.getElementById('inspector-panel'),
        viewportContainer,
        bottomDrawer: document.getElementById('bottom-drawer'),
        bottomTabs: document.getElementById('bottom-tabs'),
        bottomBody: document.getElementById('bottom-body'),
        resizerLeft: document.getElementById('resizer-left'),
        resizerRight: document.getElementById('resizer-right'),
        resizerBottom: document.getElementById('resizer-bottom'),
        statsBar: document.getElementById('stats-bar'),
        toastContainer: document.getElementById('toast-container')
    });

    engine.editor = editor;
    await engine.init();
    editor.refreshPanels();

    window.addEventListener('resize', () => engine.resize());

    // Expose read-only handle for automated testing / debugging
    window.__aurora = { engine, editor };
}

bootstrap().catch((err) => {
    console.error('Fatal Aurora 3D Engine startup error:', err);
    const bar = document.getElementById('status-left');
    if (bar) bar.textContent = `Startup Error: ${err.message}`;
    const message = document.createElement('div');
    message.setAttribute('role', 'alert');
    message.style.cssText = 'position:fixed;top:48px;left:50%;transform:translateX(-50%);z-index:1000;background:#562328;color:#fff;padding:14px 20px;border-radius:6px;max-width:90%;';
    message.textContent = `Aurora could not start: ${err.message}. Check that WebGL is available and local files are served over HTTP.`;
    document.body.appendChild(message);
});
