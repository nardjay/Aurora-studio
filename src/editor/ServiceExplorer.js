import { uiLayout } from './UILayout.js?v=ui21';
import { iconColorKind } from './ExplorerColors.js';
import { icon } from './Icons.js';
import { escapeHtml, generateId } from '../utils/Helpers.js';

const services = [
    ['players', 'Players', 'group'],
    ['lighting', 'Lighting', 'light'],
    ['assets', 'ReplicatedStorage', 'folder'],
    ['scripts', 'ServerScriptService', 'code'],
    ['ui', 'StarterGui', 'layers'],
    ['starterPlayer', 'StarterPlayer', 'modelGroup'],
    ['sounds', 'SoundService', 'audio'],
    ['animations', 'Animations', 'rotate']
];

export class ServiceExplorer {
    constructor(hierarchy) {
        this.hierarchy = hierarchy;
        this.editor = hierarchy.editor;
        this.engine = hierarchy.engine;
        this.expanded = new Set();
        this.previewEnabled = true;
        this.overlay = document.createElement('div');
        this.overlay.className = 'game-ui-overlay';
        this.overlay.hidden = true;
        document.getElementById('viewport-container').append(this.overlay);
        this.engine.events.on('runtime:state', () => this.renderOverlay());
        this.engine.events.on('ui:changed', () => this.renderOverlay());
        this.engine.events.on('scene:loaded', () => this.renderOverlay());
        this.renderOverlay();
    }

    isLight(entity) { return ['directionalLight','pointLight','spotLight'].includes(entity.type); }

    lights() {
        return this.engine.sceneManager.getChildren(null).filter(e => this.isLight(e));
    }

    get ui() { return this.engine.sceneManager.settings.uiElements || []; }

    children(key) {
        if (key === 'players') return [['player:local', 'LocalPlayer', 'group']];
        if (key === 'lighting') return this.lights().map(e => ['light:' + e.id, e.name, 'light']);
        if (key === 'scripts') return this.engine.scriptManager.getAllScripts().map(s => ['script:' + s.id, s.name, 'code']);
        if (key === 'assets') return this.engine.projectManager.assets.map(a => ['asset:' + a.id, a.name, a.type === 'audio' ? 'audio' : a.type === 'texture' ? 'image' : 'cube']);
        if (key === 'sounds') return this.engine.projectManager.assets.filter(a => a.type === 'audio').map(a => ['asset:' + a.id, a.name, 'audio']);
        if (key === 'animations') return this.engine.animationManager.clips.map(clip => ['animation:' + clip.id, clip.name, 'rotate']);
        if (key === 'ui' || key.startsWith('ui:')) {
            const parent = key === 'ui' ? null : key.slice(3);
            return this.ui.filter(e => (e.parentId || null) === parent).map(e => ['ui:' + e.id, e.name, e.type === 'Frame' ? 'layers' : e.type === 'Button' ? 'focus' : 'edit']);
        }
        return [];
    }

    matches(key, label, term, seen = new Set()) {
        if (!term || label.toLowerCase().includes(term)) return true;
        if (seen.has(key)) return false;
        seen.add(key);
        return this.children(key).some(([k, n]) => this.matches(k, n, term, seen));
    }

    row(key, label, glyph, depth, builtin = false, expandable = false, add = false) {
        const selected = this.editor.selectedService === key;
        const open = this.expanded.has(key) || !!this.hierarchy.search.trim();
        return `<div class="hier-row service-row ${selected ? 'selected' : ''}" data-service-key="${escapeHtml(key)}" style="padding-left:${4 + depth * 15}px">
            ${expandable ? `<button class="hier-expand service-toggle" aria-label="${open ? 'Collapse' : 'Expand'} ${escapeHtml(label)}" aria-expanded="${open}">${icon(open ? 'chevronDown' : 'chevronRight', 14)}</button>` : '<span class="hier-spacer"></span>'}
            <span class="hier-icon" data-icon-kind="${key === 'ui' || key.startsWith('ui:') ? 'ui' : key === 'assets' || key === 'sounds' || key.startsWith('asset:') ? 'asset' : key === 'scripts' || key.startsWith('script:') ? 'script' : iconColorKind(glyph)}">${icon(glyph, 17)}</span><span class="hier-name">${escapeHtml(label)}</span>
            ${add ? `<button class="icon-btn service-add" title="Add to ${escapeHtml(label)}">${icon('plus', 14)}</button>` : ''}
            ${builtin ? '<span class="service-lock" title="Protected service">' + icon('lock', 12) + '</span>' : ''}
        </div>`;
    }

    render() {
        const term = this.hierarchy.search.trim().toLowerCase();
        const branch = ([key, label, glyph], depth, builtin) => {
            if (!this.matches(key, label, term)) return '';
            const children = this.children(key);
            const add = ['lighting','scripts','assets','sounds','ui','animations'].includes(key) ||
                (key.startsWith('ui:') && this.ui.find(e => e.id === key.slice(3))?.type === 'Frame');
            const expandable = ['players','lighting','scripts','assets','sounds','ui','animations'].includes(key) || children.length > 0;
            const open = this.expanded.has(key) || !!term;
            if (key === 'lighting') {
                return this.row(key, label, glyph, depth, builtin, true, true) +
                    (open ? this.lights().filter(e => this.hierarchy._matches(e)).map(e => this.hierarchy._renderNode(e, depth + 1)).join('') : '');
            }
            return this.row(key, label, glyph, depth, builtin, expandable, add) +
                (open ? children.map(child => branch(child, depth + 1, false)).join('') : '');
        };
        return services.map(service => branch(service, 0, true)).join('');
    }

    cameraRow() {
        if (this.hierarchy.search && !'camera'.includes(this.hierarchy.search.trim().toLowerCase())) return '';
        return this.row('camera', 'Camera', 'camera', 1, true);
    }

    bind() {
        this.hierarchy.container.querySelectorAll('[data-service-key]').forEach(row => {
            const key = row.dataset.serviceKey;
            row.addEventListener('click', e => {
                if (e.target.closest('button')) return;
                this.editor.selectService(key);
                if (key.startsWith('animation:')) this.engine.animationManager.setActiveClip(key.slice(10));
            });
            row.addEventListener('dblclick', () => {
                if (key.startsWith('script:')) this.editor.openScript(key.slice(7));
            });
            row.querySelector('.service-toggle')?.addEventListener('click', () => {
                if (this.expanded.has(key)) this.expanded.delete(key);
                else this.expanded.add(key);
                this.hierarchy.render();
            });
            row.querySelector('.service-add')?.addEventListener('click', e => {
                const r = e.currentTarget.getBoundingClientRect();
                this.addMenu(key, r.left, r.bottom);
            });
            row.addEventListener('contextmenu', e => {
                e.preventDefault();
                this.editor.selectService(key);
                const canAdd = ['lighting','scripts','assets','sounds','ui','animations'].includes(key) || this.ui.find(x => 'ui:' + x.id === key)?.type === 'Frame';
                const actions = [];
                if (canAdd) actions.push(['Add', 'plus', () => this.addMenu(key, e.clientX, e.clientY)]);
                if (key.startsWith('script:')) actions.push(['Open script', 'code', () => this.editor.openScript(key.slice(7))]);
                if (key.startsWith('animation:')) actions.push(['Set active clip', 'play', () => this.engine.animationManager.setActiveClip(key.slice(10))]);
                if (key.startsWith('ui:')) actions.push(['Delete', 'close', () => this.deleteUI(key.slice(3))]);
                else if (key.startsWith('animation:')) actions.push(['Delete', 'close', () => this.deleteAnimation(key.slice(10))]);
                else actions.push(['Delete', 'close', null]);
                this.hierarchy.showActions(e.clientX, e.clientY, actions);
            });
        });
    }

    addMenu(key, x, y) {
        if (this.engine.runtime.state !== 'stopped') return;
        if (key === 'lighting') {
            this.hierarchy.showActions(x, y, [
                ['Directional Light', 'light', () => this.addLight('directionalLight')],
                ['Point Light', 'light', () => this.addLight('pointLight')],
                ['Spot Light', 'light', () => this.addLight('spotLight')]
            ]);
            return;
        }
        if (key === 'scripts') {
            this.editor.requestCreateScript({ storage: true });
            return;
        }
        if (key === 'animations') {
            this.hierarchy.showActions(x, y, [['New animation clip', 'plus', async () => {
                const clips = this.engine.animationManager.clips;
                let index = 1;
                while (clips.some(clip => clip.name.toLowerCase() === `animation ${index}`)) index++;
                const clip = this.engine.animationManager.createClip(`Animation ${index}`);
                this.expanded.add('animations');
                this.editor.selectService('animation:' + clip.id);
                this.engine.recordUndoSnapshot('Create Animation Clip');
                this.hierarchy.render();
                try { await this.engine.projectManager.saveCurrentProject(); }
                catch (err) { this.engine.logger?.error(`Could not save animation: ${err.message}`, err); }
            }]]);
            return;
        }
        if (key === 'assets' || key === 'sounds') {
            const input = document.createElement('input');
            input.type = 'file';
            input.multiple = true;
            input.accept = key === 'sounds' ? '.mp3,.wav,.ogg,.m4a' : '.glb,.gltf,.obj,.png,.jpg,.jpeg,.webp,.mp3,.wav,.ogg,.m4a';
            input.addEventListener('change', async () => {
                for (const file of input.files || []) await this.editor.assetBrowser._importFile(file);
                this.expanded.add(key);
                this.hierarchy.render();
            });
            input.click();
            return;
        }
        this.hierarchy.showActions(x, y, ['Frame','Label','Button','TextBox','ProgressBar'].map(type => [type, 'layers', () => this.addUI(type, key.startsWith('ui:') ? key.slice(3) : null)]));
    }

    addLight(type) {
        if (this.engine.runtime.state !== 'stopped') return;
        const entity = this.engine.sceneManager.createEntity(type);
        this.expanded.add('lighting');
        this.editor.selectEntity(entity.id);
        this.engine.recordUndoSnapshot('Add ' + entity.name);
    }

    addUI(type, parentId, overrides = {}) {
        const s = this.engine.sceneManager.settings;
        s.uiElements ||= [];
        const element = {
            parentId, type, name: type,
            text: type === 'Button' ? 'Button' : type === 'Label' ? 'Label' : '',
            x: 20, y: 20, width: 160, height: 42, color: '#39445b', textColor: '#ffffff', visible: true,
            anchor: 'Top Left', fontSize: 14, radius: 6, align: 'Center', opacity: 1,
            value: type === 'ProgressBar' ? 0.65 : 0,
            ...overrides,
            id: generateId('ui'), parentId, type
        };
        s.uiElements.push(element);
        this.expanded.add(parentId ? 'ui:' + parentId : 'ui');
        this.editor.selectService('ui:' + element.id);
        this.renderOverlay();
        this.engine.recordUndoSnapshot('Add UI ' + element.name);
        return element;
    }

    async deleteAnimation(id) {
        if (this.engine.runtime.state !== 'stopped') return;
        this.engine.animationManager.deleteClip(id);
        this.editor.selectService('animations');
        this.hierarchy.render();
        this.engine.recordUndoSnapshot('Delete Animation Clip');
        try { await this.engine.projectManager.saveCurrentProject(); }
        catch (err) { this.engine.logger?.error(`Could not save animation: ${err.message}`, err); }
    }

    deleteUI(id) {
        if (this.engine.runtime.state !== 'stopped') return;
        const ids = new Set([id]);
        let changed = true;
        while (changed) {
            changed = false;
            for (const e of this.ui) if (ids.has(e.parentId) && !ids.has(e.id)) { ids.add(e.id); changed = true; }
        }
        this.engine.sceneManager.settings.uiElements = this.ui.filter(e => !ids.has(e.id));
        this.editor.selectService('ui');
        this.engine.recordUndoSnapshot('Delete UI');
    }

    togglePreview() {
        this.previewEnabled = !this.previewEnabled;
        this.renderOverlay();
    }

    startUITransform(event, element, resize = false) {
        if (event.button !== 0 || this.engine.runtime.state !== 'stopped') return;
        event.preventDefault();
        event.stopPropagation();
        this.editor.selectService('ui:' + element.id);
        const start = { x: event.clientX, y: event.clientY, left: element.x, top: element.y,
            width: element.width, height: element.height };
        const layout = uiLayout(element);
        const move = e => {
            const dx = e.clientX - start.x, dy = e.clientY - start.y;
            if (resize) {
                element.width = Math.max(12, Math.round(start.width + dx));
                element.height = Math.max(12, Math.round(start.height + dy));
                element.x = Math.round(start.left + (element.width - start.width) * layout.resizeX);
                element.y = Math.round(start.top + (element.height - start.height) * layout.resizeY);
            } else {
                element.x = Math.round(start.left + dx * layout.xSign);
                element.y = Math.round(start.top + dy * layout.ySign);
            }
            const node = [...this.overlay.querySelectorAll('[data-ui-id]')].find(n => n.dataset.uiId === element.id);
            if (node) Object.assign(node.style, uiLayout(element).style);
        };
        const end = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', end);
            window.removeEventListener('pointercancel', end);
            this.renderOverlay();
            this.editor.inspector.render();
            if (element.x !== start.left || element.y !== start.top ||
                element.width !== start.width || element.height !== start.height) {
                this.engine.recordUndoSnapshot(resize ? 'Resize UI' : 'Move UI');
            }
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', end, { once: true });
        window.addEventListener('pointercancel', end, { once: true });
    }

    renderOverlay() {
        const focused = this.overlay.contains(document.activeElement) ? document.activeElement : null;
        const focusId = focused?.dataset.uiId;
        const selection = focused?.tagName === 'INPUT' ? [focused.selectionStart, focused.selectionEnd] : null;
        this.overlay.replaceChildren();
        const editing = this.engine.runtime.state === 'stopped';
        this.overlay.hidden = editing && !this.previewEnabled;
        this.overlay.classList.toggle('ui-design-mode', editing);
        if (this.overlay.hidden) return;
        const render = (parent, parentId, seen = new Set()) => {
            for (const e of this.ui.filter(x => (x.parentId || null) === parentId)) {
                if (seen.has(e.id) || (!editing && e.visible === false)) continue;
                const nextSeen = new Set(seen);
                nextSeen.add(e.id);
                const el = document.createElement(!editing && e.type === 'Button' ? 'button' :
                    !editing && e.type === 'TextBox' ? 'input' : 'div');
                el.className = 'game-ui-element';
                el.dataset.uiId = e.id;
                Object.assign(el.style, uiLayout(e).style);
                if (editing) {
                    el.classList.toggle('ui-selected', this.editor.selectedService === 'ui:' + e.id);
                    el.classList.toggle('ui-hidden-element', e.visible === false);
                    el.title = e.name;
                    el.addEventListener('pointerdown', event => this.startUITransform(event, e));
                }
                if (e.type === 'ProgressBar') {
                    const fill = document.createElement('div');
                    fill.className = 'game-ui-progress-fill';
                    fill.style.width = Math.max(0, Math.min(1, Number(e.value) || 0)) * 100 + '%';
                    fill.style.background = e.fillColor || '#69a8ff';
                    el.append(fill);
                } else if (e.type === 'TextBox' && !editing) {
                    el.value = e.text || '';
                    el.placeholder = e.name;
                    el.addEventListener('input', () => { e.text = el.value; });
                } else if (e.type !== 'Frame') {
                    el.textContent = e.text || '';
                }
                if (!editing && e.type === 'Button') {
                    el.disabled = e.enabled === false;
                    el.addEventListener('click', () => this.engine.events.emit('ui:clicked', e.id));
                }
                parent.append(el);
                if (e.type === 'Frame') render(el, e.id, nextSeen);
                if (editing && this.editor.selectedService === 'ui:' + e.id) {
                    const handle = document.createElement('span');
                    handle.className = 'ui-resize-handle';
                    handle.addEventListener('pointerdown', event => this.startUITransform(event, e, true));
                    el.append(handle);
                }
            }
        };
        render(this.overlay, null);
        if (focusId && selection) {
            const input = [...this.overlay.querySelectorAll('input')].find(n => n.dataset.uiId === focusId);
            if (input) { input.focus(); input.setSelectionRange(...selection); }
        }
    }
}
