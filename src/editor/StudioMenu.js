import { defaultIconColors, iconColorLabels, applyIconColors } from './ExplorerColors.js';
import { icon } from './Icons.js';
import { escapeHtml } from '../utils/Helpers.js';

const defaults = { density: 'Compact', compact: true, explorer: true, inspector: true, drawer: true, ribbon: true, focus: false, autoExpand: true, instancing: true, iconColors: { ...defaultIconColors } };
const storageKey = 'aurora-studio-layout';

export class StudioMenu {
    constructor(editor) {
        this.editor = editor;
        this.shell = document.querySelector('.editor-shell');
        try {
            const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
            this.layout = { ...defaults, ...saved, iconColors: { ...defaultIconColors, ...saved.iconColors } };
            if (!saved.density && saved.compact === false) this.layout.density = 'Standard';
        } catch { this.layout = { ...defaults, iconColors: { ...defaultIconColors } }; }
        this.apply();
    }

    apply() {
        this.layout.compact = this.layout.density === 'Compact';
        this.shell.classList.toggle('roomy-ui', this.layout.density === 'Roomy');
        for (const key of ['compact', 'focus']) this.shell.classList.toggle(key === 'compact' ? 'compact-ui' : 'focus-workspace', !!this.layout[key]);
        for (const key of ['explorer', 'inspector', 'drawer', 'ribbon']) this.shell.classList.toggle('hide-' + key, !this.layout[key]);
        applyIconColors(this.shell, this.layout.iconColors);
        this.editor.engine.batcher.setEnabled(this.layout.instancing !== false);
        try { localStorage.setItem(storageKey, JSON.stringify(this.layout)); } catch {}
        requestAnimationFrame(() => this.editor.engine.resize());
    }

    toggleFocus() {
        this.layout.focus = !this.layout.focus;
        this.apply();
        this.editor.toolbar.render();
    }

    dialog(title, body) {
        document.querySelector('.studio-dialog-backdrop')?.remove();
        const backdrop = document.createElement('div');
        backdrop.className = 'modal-backdrop studio-dialog-backdrop';
        backdrop.innerHTML = '<section class="studio-dialog" role="dialog" aria-modal="true" aria-label="' + escapeHtml(title) + '">' +
            '<header class="studio-dialog-header"><h2>' + escapeHtml(title) + '</h2><button class="icon-btn dialog-close" title="Close">' +
            icon('close', 17) + '</button></header><div class="studio-dialog-body">' + body + '</div></section>';
        document.body.append(backdrop);
        const controller = new AbortController();
        const close = () => { controller.abort(); backdrop.remove(); };
        backdrop.querySelector('.dialog-close').addEventListener('click', close);
        backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
        window.addEventListener('keydown', e => { if (e.key === 'Escape') close(); }, { signal: controller.signal });
        return { backdrop, close };
    }

    async main() {
        const manager = this.editor.engine.projectManager;
        const projects = await manager.listProjects();
        const current = manager.currentProject?.id;
        const { backdrop, close } = this.dialog('Aurora Studio',
            '<div class="menu-intro"><span class="menu-logo">' + icon('studio', 26) + '</span><div><strong>Project workspace</strong><p>Open a saved project or create a new one.</p></div></div>' +
            '<form class="menu-create"><input type="text" placeholder="New project name" aria-label="New project name" required><button class="btn-primary" type="submit">' + icon('plus', 15) + ' Create</button></form>' +
            '<div class="menu-sample-projects"><button class="script-small-btn prism-create">Create Prism Run</button><button class="script-small-btn tycoon-create">▶ Play Workshop Tycoon</button></div><div class="menu-section-title">Projects</div><div class="menu-projects">' +
            (projects.length ? projects.map(p => '<button class="menu-project" data-project="' + escapeHtml(p.id) + '">' + icon('folder', 20) +
                '<span><strong>' + escapeHtml(p.name) + '</strong><small>' + (p.scenes || []).length + ' scene(s)</small></span>' +
                (p.id === current ? '<em>Current</em>' : icon('chevronRight', 15)) + '</button>').join('') : '<p>No saved projects.</p>') +
            '</div><div class="menu-footer"><button class="script-small-btn menu-settings">' + icon('settings', 16) +
            ' Settings</button><button class="script-small-btn menu-manage">Manage projects</button></div>');
        const ready = () => {
            if (this.editor.engine.runtime.state === 'stopped') return true;
            this.editor.toast('Stop play mode before switching projects.', 'warn'); return false;
        };
        const finish = () => { close(); this.editor.clearSelection(); this.editor.showScene(); this.editor.refreshPanels(); };
        backdrop.querySelector('.prism-create').onclick = async e => {
            if (!ready()) return;
            const button = e.currentTarget;
            button.disabled = true;
            try { await manager.saveCurrentProject(); await manager.createPrismRunProject(); finish(); this.editor.toast('Prism Run created.'); }
            catch (err) { this.editor.toast(err.message, 'error'); }
            finally { button.disabled = false; }
        };
        backdrop.querySelector('.tycoon-create').onclick = async e => {
            if (!ready()) return;
            const button = e.currentTarget;
            button.disabled = true;
            try {
                await manager.saveCurrentProject();
                await manager.createWorkshopTycoonProject();
                finish();
                await this.editor.engine.runtime.play();
                this.editor.toast('Workshop Tycoon is running.');
            } catch (err) { this.editor.toast(err.message, 'error'); }
            finally { button.disabled = false; }
        };
        backdrop.querySelector('.menu-create').onsubmit = async e => {
            e.preventDefault();
            const name = e.currentTarget.querySelector('input').value.trim();
            if (!name || !ready()) return;
            try { await manager.saveCurrentProject(); await manager.createProject(name); finish(); }
            catch (err) { this.editor.toast(err.message, 'error'); }
        };
        backdrop.querySelectorAll('[data-project]').forEach(button => button.onclick = async () => {
            if (!ready()) return;
            if (button.dataset.project === current) { close(); return; }
            try { await manager.saveCurrentProject(); await manager.openProject(button.dataset.project); finish(); }
            catch (err) { this.editor.toast(err.message, 'error'); }
        });
        backdrop.querySelector('.menu-settings').onclick = () => { close(); this.settings(); };
        backdrop.querySelector('.menu-manage').onclick = () => { close(); this.editor.openProjectsModal(); };
    }

    settings() {
        const options = (items) => '<div class="settings-options">' + items.map(([key,label]) =>
            '<label><span>' + label + '</span><input type="checkbox" data-layout="' + key + '" ' + (this.layout[key] ? 'checked' : '') + '></label>').join('') + '</div>';
        const groups = [
            ['Layout', '<label class="settings-select"><span>Interface density</span><select data-density>' +
                ['Compact','Standard','Roomy'].map(v => '<option ' + (this.layout.density === v ? 'selected' : '') + '>' + v + '</option>').join('') +
                '</select></label>' + options([['explorer','Explorer'],['inspector','Inspector'],['drawer','Bottom panel'],
                    ['ribbon','Tool ribbon'],['focus','Focus workspace'],['autoExpand','Expand Explorer on selection']])],
            ['Appearance', '<div class="settings-options">' + Object.entries(defaultIconColors).map(([key,fallback]) =>
                '<label><span>' + iconColorLabels[key] + '</span><input type="color" data-icon-color="' + key + '" value="' +
                (this.layout.iconColors?.[key] || fallback) + '"></label>').join('') + '</div>'],
            ['Tools', options([['instancing','Runtime mesh instancing']]) +
                '<div class="settings-actions"><button class="script-small-btn" data-action="profiler">Open profiler</button>' +
                '<button class="script-small-btn" data-action="camera">Reset editor camera</button>' +
                '<button class="script-small-btn" data-action="preview">Toggle UI preview</button></div>'],
            ['Help', '<div class="settings-help">' + [
                ['Move / rotate / scale','1 / 2 / 3'],['Focus selection','F'],['Save project','Ctrl + S'],
                ['Undo / redo','Ctrl + Z / Y'],['Orbit camera','Right mouse + drag'],['Pan / zoom','Middle mouse / wheel'],
                ['Fly camera','Right mouse + WASD'],['Faster fly','Hold Shift'],['Camera views','Numpad 1 / 3 / 7']
            ].map(([label,key]) => '<div><span>' + label + '</span><kbd>' + key + '</kbd></div>').join('') +
                '<p>Home → JSON edits or loads scenes. Export ZIP backs up a project. Export Game creates a web package.</p></div>']
        ];
        const body = '<div class="settings-tabs" role="tablist">' + groups.map(([name],i) =>
            '<button role="tab" data-settings-tab="' + i + '" aria-selected="' + (i === 0) + '">' + name + '</button>').join('') + '</div>' +
            groups.map(([,content],i) => '<section class="settings-page" data-settings-page="' + i + '" ' + (i ? 'hidden' : '') + '>' + content + '</section>').join('') +
            '<div class="menu-footer"><button class="script-small-btn reset-layout">Reset all</button><button class="btn-primary settings-done">Done</button></div>';
        const { backdrop, close } = this.dialog('Studio settings', body);
        backdrop.querySelector('.studio-dialog').classList.add('settings-dialog');
        backdrop.querySelectorAll('[data-settings-tab]').forEach(button => button.onclick = () => {
            backdrop.querySelectorAll('[data-settings-tab]').forEach(b => b.setAttribute('aria-selected', String(b === button)));
            backdrop.querySelectorAll('[data-settings-page]').forEach(p => { p.hidden = p.dataset.settingsPage !== button.dataset.settingsTab; });
        });
        const apply = () => { this.apply(); this.editor.toolbar.render(); };
        backdrop.querySelector('[data-density]').onchange = e => { this.layout.density = e.target.value; apply(); };
        backdrop.querySelectorAll('[data-icon-color]').forEach(input => input.oninput = () => {
            this.layout.iconColors[input.dataset.iconColor] = input.value; this.apply();
        });
        backdrop.querySelectorAll('[data-layout]').forEach(input => input.onchange = () => {
            this.layout[input.dataset.layout] = input.checked; apply();
        });
        backdrop.querySelectorAll('[data-action]').forEach(button => button.onclick = () => {
            const action = button.dataset.action;
            close();
            if (action === 'profiler') this.editor.profiler.toggle();
            if (action === 'camera') this.editor.engine.editorCamera.focusOnObject(null);
            if (action === 'preview') this.editor.hierarchy.services.togglePreview();
            this.editor.toolbar.render();
        });
        backdrop.querySelector('.reset-layout').onclick = () => {
            this.layout = { ...defaults, iconColors: { ...defaultIconColors } };
            apply(); close(); this.settings();
        };
        backdrop.querySelector('.settings-done').onclick = close;
    }
}
