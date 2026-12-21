import { anchors } from './UILayout.js?v=ui21';
import { escapeHtml } from '../utils/Helpers.js';
import { icon } from './Icons.js';

export function renderServiceInspector(panel) {
    const { editor, engine, container } = panel;
    const key = editor.selectedService;
    const services = editor.hierarchy.services;
    const names = {
        camera: 'Editor Camera', players: 'Players', 'player:local': 'LocalPlayer', lighting: 'Lighting',
        scripts: 'ServerScriptService', assets: 'ReplicatedStorage', sounds: 'SoundService',
        ui: 'StarterGui', starterPlayer: 'StarterPlayer', animations: 'Animations'
    };
    const player = key === 'player:local';
    const script = key.startsWith('script:') ? engine.scriptManager.getScript(key.slice(7)) : null;
    const asset = key.startsWith('asset:') ? engine.projectManager.getAsset(key.slice(6)) : null;
    const ui = key.startsWith('ui:') ? services.ui.find(e => e.id === key.slice(3)) : null;
    const animation = key.startsWith('animation:') ? engine.animationManager.clips.find(c => c.id === key.slice(10)) : null;
    const title = script?.name || asset?.name || animation?.name || ui?.type || names[key] || 'Properties';
    const field = (label, id, value, type = 'text', extra = '') => `<div class="insp-row"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${escapeHtml(String(value ?? ''))}" ${extra}></div>`;
    let body = '';
    if (player) {
        body = '<div class="muted-note">Local offline player. Aurora does not connect to Roblox or any network player service.</div>' +
            `<div class="insp-row"><label>Player</label><span>LocalPlayer</span></div>` +
            `<div class="insp-row"><label>Network</label><span>Offline</span></div>`;
    } else if (key === 'players') {
        body = '<div class="muted-note">Local-only player service for testing. No online sessions or accounts are used.</div>';
    } else if (key === 'starterPlayer') {
        const settings = engine.sceneManager.settings.starterPlayer ||= { walkSpeed: 4, sprintSpeed: 7, jumpPower: 6 };
        body = '<div class="muted-note">Offline player defaults used by Aurora character scripts.</div>' +
            field('Walk speed', 'starter-walk', settings.walkSpeed, 'number', 'min="0" step="0.5"') +
            field('Sprint speed', 'starter-sprint', settings.sprintSpeed, 'number', 'min="0" step="0.5"') +
            field('Jump power', 'starter-jump', settings.jumpPower, 'number', 'min="0" step="0.5"');
    } else if (script) {
        body = field('Name', 'service-name', script.name) + `<button class="script-small-btn" id="service-open">${icon('code', 15)} Open script</button>`;
    } else if (animation) {
        body = field('Name', 'animation-name', animation.name) +
            field('Duration', 'animation-duration', animation.duration, 'number', 'min="0.1" step="0.1"') +
            `<label class="insp-checks"><input id="animation-loop" type="checkbox" ${animation.loop ? 'checked' : ''}> Loop</label>` +
            `<button class="script-small-btn" id="animation-active">${icon('play', 15)} Set active clip</button>` +
            `<button class="script-small-btn" id="animation-delete">${icon('close', 15)} Delete clip</button>`;
    } else if (asset) {
        body = field('Name', 'service-name', asset.name) + `<div class="insp-row"><label>Type</label><span>${escapeHtml(asset.type)}</span></div>`;
        if (asset.type === 'audio') body += `<button class="script-small-btn" id="service-preview">${icon('play', 15)} Preview</button>`;
        if (asset.type === 'model') body += `<button class="script-small-btn" id="service-spawn">${icon('plus', 15)} Add to Workspace</button>`;
    } else if (ui) {
        body = field('Name', 'ui-name', ui.name);
        if (!['Frame','ProgressBar'].includes(ui.type)) body += field('Text', 'ui-text', ui.text);
        const select = (label, prop, options, value) => '<div class="insp-row"><label for="ui-' + prop + '">' + label +
            '</label><select id="ui-' + prop + '">' + options.map(v => '<option ' + (v === value ? 'selected' : '') + '>' + v + '</option>').join('') + '</select></div>';
        body += select('Anchor', 'anchor', anchors, ui.anchor || 'Top Left');
        for (const [label, prop] of [['X','x'],['Y','y'],['Width','width'],['Height','height'],['Font size','fontSize'],['Corner radius','radius'],['Opacity','opacity']]) {
            body += field(label, 'ui-' + prop, ui[prop] ?? ({ fontSize: 14, radius: 0, opacity: 1 }[prop] ?? 0), 'number', prop === 'opacity' ? 'min="0" max="1" step="0.1"' : 'step="1"');
        }
        if (!['Frame','ProgressBar'].includes(ui.type)) body += select('Text alignment', 'align', ['Left','Center','Right'], ui.align || 'Center');
        body += field('Background', 'ui-color', ui.color || '#39445b', 'color') + field('Text color', 'ui-textColor', ui.textColor || '#ffffff', 'color');
        if (ui.type === 'Label') body += '<label class="insp-checks"><input type="checkbox" id="ui-backgroundEnabled" ' + (ui.backgroundEnabled ? 'checked' : '') + '> Show background</label>';
        if (ui.type === 'ProgressBar') {
            body += field('Fill color', 'ui-fillColor', ui.fillColor || '#69a8ff', 'color') +
                field('Progress', 'ui-value', ui.value ?? 0.65, 'number', 'min="0" max="1" step="0.01"');
        }
        body += '<label class="insp-checks"><input type="checkbox" id="ui-visible" ' + (ui.visible !== false ? 'checked' : '') + '> Visible in game</label>';
        if (ui.type === 'Button') body += '<label class="insp-checks"><input type="checkbox" id="ui-enabled" ' + (ui.enabled !== false ? 'checked' : '') + '> Enabled</label>';
    } else if (key === 'camera') {
        const camera = engine.editorCamera;
        body = `<div class="insp-row"><label for="service-mode">Projection</label><select id="service-mode">
            <option value="perspective" ${camera.mode === 'perspective' ? 'selected' : ''}>Perspective</option>
            <option value="orthographic" ${camera.mode === 'orthographic' ? 'selected' : ''}>Orthographic</option></select></div>` +
            field('Field of view', 'service-fov', camera.perspective.fov, 'number', 'min="10" max="120" step="1"') +
            field('Fly speed', 'service-fly-speed', camera.flySpeed, 'number', 'min="1" max="100" step="1"') +
            `<button class="script-small-btn" id="service-camera-reset">Reset view</button>`;
    } else if (['scripts','assets','sounds','ui','animations'].includes(key)) {
        const label = key === 'scripts' ? 'New script' : key === 'ui' ? 'Add UI' :
            key === 'animations' ? 'New animation clip' : 'Import';
        const note = key === 'scripts' ? 'Scripts run in this offline Aurora project; there is no Roblox server.' :
            key === 'assets' ? 'Project assets are stored locally; ReplicatedStorage does not sync online.' :
            key === 'ui' ? 'StarterGui is the local game UI tree.' : '';
        body = `<button class="script-small-btn" id="service-add">${icon('plus', 15)} ${label}</button>` +
            (note ? `<div class="muted-note">${note}</div>` : '');
    }
    container.innerHTML = `<div class="panel-header"><span class="panel-title">${escapeHtml(title)}</span></div>
        <div class="panel-body inspector-body"><section class="insp-section">${body}</section></div>`;
    const q = selector => container.querySelector(selector);
    const on = (selector, event, fn) => q(selector)?.addEventListener(event, fn);
    on('#service-name', 'change', async e => {
        const name = e.target.value.trim();
        if (!name) { panel.render(); return; }
        if (script) engine.scriptManager.updateScript(script.id, script.source, name);
        if (asset) await engine.projectManager.renameAsset(asset.id, name);
        editor.hierarchy.render();
        panel.render();
    });
    on('#service-open', 'click', () => editor.openScript(script.id));
    on('#service-preview', 'click', async () => {
        if (!engine.audio.hasBuffer(asset.id)) await engine.audio.decodeAssetBuffer(asset.id, asset.data);
        engine.audio.playAsset(asset.id);
    });
    on('#service-spawn', 'click', () => editor.spawnAssetIntoScene(asset.id));
    on('#service-add', 'click', e => {
        const r = e.currentTarget.getBoundingClientRect();
        services.addMenu(key, r.left, r.bottom);
    });
    const persistAnimationEdit = async label => {
        engine.recordUndoSnapshot(label);
        editor.hierarchy.render();
        try { await engine.projectManager.saveCurrentProject(); }
        catch (err) { engine.logger?.error(`Could not save animation: ${err.message}`, err); }
        panel.render();
    };
    for (const [id, prop] of [['starter-walk','walkSpeed'],['starter-sprint','sprintSpeed'],['starter-jump','jumpPower']]) {
        on('#' + id, 'change', async e => {
            const value = Number(e.target.value);
            if (!Number.isFinite(value)) { panel.render(); return; }
            engine.sceneManager.settings.starterPlayer[prop] = Math.max(0, value);
            engine.recordUndoSnapshot('Change StarterPlayer ' + prop);
            try { await engine.projectManager.saveCurrentProject(); }
            catch (err) { engine.logger?.error(`Could not save StarterPlayer settings: ${err.message}`, err); }
            panel.render();
        });
    }
    on('#animation-name', 'change', e => {
        const name = e.target.value.trim();
        if (!name) { panel.render(); return; }
        animation.name = name;
        persistAnimationEdit('Rename Animation Clip');
    });
    on('#animation-duration', 'change', e => {
        animation.duration = Math.max(0.1, Number(e.target.value) || 0.1);
        persistAnimationEdit('Change Animation Duration');
    });
    on('#animation-loop', 'change', e => {
        animation.loop = e.target.checked;
        persistAnimationEdit('Change Animation Loop');
    });
    on('#animation-active', 'click', () => {
        engine.animationManager.setActiveClip(animation.id);
        editor.selectService('animation:' + animation.id);
    });
    on('#animation-delete', 'click', () => services.deleteAnimation(animation.id));
    on('#service-mode', 'change', e => {
        engine.editorCamera.setMode(e.target.value);
        editor.viewport.gizmo.syncCamera();
    });
    on('#service-fov', 'change', e => {
        engine.editorCamera.perspective.fov = Math.max(10, Math.min(120, Number(e.target.value) || 55));
        engine.editorCamera.perspective.updateProjectionMatrix();
        panel.render();
    });
    on('#service-camera-reset', 'click', () => engine.editorCamera.focusOnObject(null));
    if (ui) {
        for (const prop of ['name','text','x','y','width','height','color','textColor','visible','enabled',
            'anchor','fontSize','radius','opacity','align','fillColor','value','backgroundEnabled']) {
            on('#ui-' + prop, 'change', e => {
                const input = e.target;
                if (['visible','enabled','backgroundEnabled'].includes(prop)) ui[prop] = input.checked;
                else if (['x','y','width','height','fontSize','radius','opacity','value'].includes(prop)) {
                    const n = Number(input.value);
                    if (!Number.isFinite(n)) return;
                    ui[prop] = ['opacity','value'].includes(prop) ? Math.max(0, Math.min(1, n)) :
                        ['width','height'].includes(prop) ? Math.max(1, n) : n;
                } else ui[prop] = input.value.trim() || (prop === 'name' ? ui.type : '');
                editor.hierarchy.render();
                engine.events.emit('ui:changed');
                engine.recordUndoSnapshot('Edit UI');
            });
        }
    }
}
