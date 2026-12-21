import { SceneTools } from './SceneTools.js?v=scene22';
/**
 * Toolbar.js - Top editor toolbar with project/scene actions, gizmos, camera modes, and runtime controls.
 */

import { escapeHtml, downloadText } from '../utils/Helpers.js';
import { icon } from './Icons.js?v=water-icon1';
import { createBlockCharacter } from '../core/BlockCharacter.js?v=compact-avatar2';
import { ModelTools } from './ModelTools.js?v=scene23';

export class Toolbar {
    constructor(container, engine, editor) {
        this.container = container;
        this.engine = engine;
        this.editor = editor;
        this.activeTab = 'Home';
        this.sceneTools = new SceneTools(editor);
        this.modelTools = new ModelTools(engine, editor);
        this.render();
    }

    render() {
        const proj = this.engine.projectManager.currentProject;
        const scenes = proj?.scenes || [];
        const activeSceneId = this.engine.sceneManager.sceneId;
        const mode = this.editor.viewport?.gizmo.getMode() || 'translate';
        const space = this.editor.viewport?.gizmo.space || 'world';
        const camMode = this.engine.editorCamera.mode;
        const rtState = this.engine.runtime.state;

        const tool = (id, label, glyph, extra = '') =>
            `<button id="tb-${id}" class="ribbon-tool ${extra}" title="${label}">${icon(glyph, 22)}<span>${label}</span></button>`;
        const page = (name, content) => `<div class="ribbon-page" data-page="${name}" ${this.activeTab === name ? '' : 'hidden'}>${content}</div>`;
        const group = (name, content) => `<div class="ribbon-group"><div class="ribbon-tools">${content}</div><span class="ribbon-caption">${name}</span></div>`;
        this.container.innerHTML = `
            <div class="studio-titlebar">
                <button id="tb-menu" class="title-action" title="Main menu">${icon('menu', 17)} <span>Menu</span></button>
                <button id="tb-settings" class="title-action" title="Studio settings">${icon('settings', 18)}</button>
                <button id="tb-workspace-focus" class="title-action" title="Toggle focus workspace">${icon(this.editor.studioMenu?.layout.focus ? 'collapse' : 'expand', 17)}</button>
                <nav class="ribbon-tabs" aria-label="Studio tools">
                    ${['Home','Model','View'].map(t => `<button class="ribbon-tab ${t === this.activeTab ? 'active' : ''}" data-ribbon-tab="${t}" aria-pressed="${t === this.activeTab}">${t}</button>`).join('')}
                </nav>
                <div class="studio-project" title="Current project">${escapeHtml(proj?.name || 'Workspace')}</div>
                <div class="runtime-controls">
                    ${rtState === 'stopped' ? `<button id="tb-play" class="runtime-play">${icon('play', 16)} Play</button>` : ''}
                    ${rtState === 'playing' ? `<button id="tb-pause" class="runtime-button">${icon('pause', 16)} Pause</button>` : ''}
                    ${rtState === 'paused' ? `<button id="tb-resume" class="runtime-play">${icon('play', 16)} Resume</button>` : ''}
                    ${rtState !== 'stopped' ? `<button id="tb-stop" class="runtime-button">${icon('stop', 16)} Stop</button><button id="tb-restart" class="runtime-button" title="Restart">${icon('restart', 16)}</button>` : ''}
                </div>
            </div>
            <div class="studio-ribbon">
                ${page('Home',
                    group('Project', tool('projects','Projects','folder') + tool('save','Save','save') +
                        tool('export-zip','Export ZIP','download') +
                        `<label class="ribbon-tool file-btn" title="Import project ZIP">${icon('upload', 22)}<span>Import ZIP</span><input id="tb-import-zip" type="file" accept=".zip" hidden /></label>` +
                        tool('export-game','Export Game','play')) +
                    group('Scene', `<select id="tb-scene-select" class="ribbon-select" title="Active Scene">
                        ${scenes.map(s => `<option value="${escapeHtml(s.id)}" ${s.id === activeSceneId ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}
                    </select>` + tool('new-scene','+ Scene','plus') + tool('export-scene','JSON','edit')) +
                    group('Transform', tool('select','Select (Q)','focus', mode === 'select' ? 'active' : '') +
                        tool('move','Move (1)','move', mode === 'translate' ? 'active' : '') +
                        tool('rotate','Rotate (2)','rotate', mode === 'rotate' ? 'active' : '') +
                        tool('scale','Scale (3)','scale', mode === 'scale' ? 'active' : '') +
                        `<select id="tb-transform-space" class="ribbon-select" title="Transform orientation">
                            <option value="world" ${space === 'world' ? 'selected' : ''}>Global</option>
                            <option value="local" ${space === 'local' ? 'selected' : ''}>Local</option>
                        </select>` + tool('focus','Focus','focus')) +
                    group('History', tool('undo','Undo','undo') + tool('redo','Redo','redo'))
                )}
                ${page('Model', group('Character', `<button class="ribbon-tool" id="tb-character" title="Insert a compact, articulated player character">${icon('cube', 22)}<span>Character</span></button>`) + group('Insert objects',
                    [['cube','Part','cube'],['sphere','Sphere','sphere'],['cylinder','Cylinder','cylinder'],['plane','Plane','plane'],['cone','Cone','cone'],['torus','Torus','torus'],['capsule','Capsule','capsule'],['water','Water','water'],['modelGroup','Model','modelGroup'],['folder','Folder','group'],['directionalLight','Light','light'],['camera','Camera','camera']].map(([type,label,glyph]) =>
                        `<button class="ribbon-tool insert-tool" data-insert="${type}">${icon(glyph, 22)}<span>${label}</span></button>`).join('')
                ) + group('Organize', `<button class="ribbon-tool" id="tb-group-model">${icon('modelGroup', 22)}<span>Group Model</span></button>
                    <button class="ribbon-tool" id="tb-group-folder">${icon('group', 22)}<span>Group Folder</span></button>
                    <button class="ribbon-tool" id="tb-ungroup">${icon('layers', 22)}<span>Ungroup</span></button>`))}
                ${page('View', group('Camera', ['iso','top','front','right'].map((preset) =>
                    `<button class="ribbon-tool" data-view-preset="${preset}" title="${preset[0].toUpperCase() + preset.slice(1)} view${preset === 'top' ? ' (Numpad 7)' : preset === 'front' ? ' (Numpad 1)' : preset === 'right' ? ' (Numpad 3)' : ' (Numpad 5)'}">${icon('camera', 22)}<span>${preset[0].toUpperCase() + preset.slice(1)}</span></button>`).join('') +
                    `<button class="ribbon-tool" id="tb-view-focus" title="Focus selected object (F)">${icon('focus', 22)}<span>Focus</span></button>`) +
                    group('Viewport', tool('cam-mode', camMode === 'perspective' ? 'Perspective' : 'Orthographic','camera') +
                    tool('grid','Grid','grid', this.editor.viewport?.gridHelper.visible ? 'active' : '') +
                    tool('ui-preview','UI Preview','layers', (this.editor.hierarchy?.services?.previewEnabled ?? true) ? 'active' : '') +
                    tool('wire','Wireframe','cube', this.editor.viewport?.wireframeAll ? 'active' : '') +
                    tool('phy-dbg','Colliders','layers', this.engine.sceneManager.debugColliders.visible ? 'active' : '')) +
                    group('Performance', tool('profiler','Profiler','grid', !this.editor.profiler?.element.hidden ? 'active' : '') +
                    tool('instancing','Instancing','layers', this.engine.batcher.enabled ? 'active' : '')))}
            </div>
        `;
        const q = (sel) => this.container.querySelector(sel);
        const reportRuntimeError = (action, error) => {
            const message = error?.message || `Could not ${action} runtime.`;
            this.engine.logger?.error(`Failed to ${action} runtime: ${message}`, error);
            this.editor.toast(message, 'error');
        };
        q('#tb-menu')?.addEventListener('click', () => this.editor.studioMenu.main());
        q('#tb-settings')?.addEventListener('click', () => this.editor.studioMenu.settings());
        q('#tb-workspace-focus')?.addEventListener('click', () => this.editor.studioMenu.toggleFocus());
        this.container.querySelectorAll('[data-ribbon-tab]').forEach(tab => {
            tab.addEventListener('click', () => {
                this.activeTab = tab.dataset.ribbonTab;
                this.container.querySelectorAll('[data-ribbon-tab]').forEach(t => {
                    const active = t === tab;
                    t.classList.toggle('active', active);
                    t.setAttribute('aria-pressed', String(active));
                });
                this.container.querySelectorAll('[data-page]').forEach(p => { p.hidden = p.dataset.page !== this.activeTab; });
            });
        });
        q('#tb-group-model')?.addEventListener('click', () => this.editor.groupSelected('modelGroup'));
        q('#tb-group-folder')?.addEventListener('click', () => this.editor.groupSelected('folder'));
        q('#tb-ungroup')?.addEventListener('click', () => this.editor.ungroupSelected());
        q('#tb-character')?.addEventListener('click', () => {
            if (this.engine.runtime.state !== 'stopped') return;
            const root = createBlockCharacter(this.engine.sceneManager, this.engine.scriptManager);
            this.editor.selectEntity(root.id);
            this.editor.focusSelected();
            this.engine.recordUndoSnapshot('Add Character');
            this.editor.toast('Character added. WASD to move, Space to jump, Shift to sprint.');
        });
        this.container.querySelectorAll('[data-insert]').forEach(button => {
            button.addEventListener('click', () => {
                if (this.engine.runtime.state !== 'stopped') return;
                const entity = this.engine.sceneManager.createEntity(button.dataset.insert);
                this.editor.selectEntity(entity.id);
                this.engine.recordUndoSnapshot(`Add ${entity.name}`);
            });
        });
        for (const [id, enabled] of [['undo', this.engine.undo.canUndo()], ['redo', this.engine.undo.canRedo()]]) {
            const button = q(`#tb-${id}`);
            if (button) button.disabled = !enabled;
        }


        q('#tb-projects')?.addEventListener('click', () => this.editor.openProjectsModal());
        q('#tb-save')?.addEventListener('click', async () => {
            await this.engine.projectManager.saveCurrentProject();
            this.editor.toast('Project saved to local IndexedDB.');
        });

        q('#tb-export-zip')?.addEventListener('click', async () => {
            try {
                if (this.engine.runtime.state !== 'stopped') throw new Error('Stop Play mode before exporting.');
                await this.engine.projectManager.saveCurrentProject();
                const proj = this.engine.projectManager.currentProject;
                const file = await this.engine.exportManager.exportProjectZip(proj, this.engine.projectManager.assets);
                this.editor.toast('Exported project archive: ' + file);
            } catch (err) { this.editor.toast('Project export failed: ' + err.message, 'error'); }
        });

        q('#tb-import-zip')?.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
                if (this.engine.runtime.state !== 'stopped') throw new Error('Stop Play mode before importing.');
                await this.engine.projectManager.saveCurrentProject();
                const buf = await file.arrayBuffer();
                const { project, assets } = await this.engine.exportManager.importProjectZip(buf);
                await this.engine.projectManager.importProjectData(project, assets);
                this.editor.toast(`Imported project: ${project.name}`);
            } catch (err) {
                this.editor.toast(`ZIP import failed: ${err.message}`, 'error');
            }
            e.target.value = '';
        });

        q('#tb-export-game')?.addEventListener('click', async () => {
            try {
                if (this.engine.runtime.state !== 'stopped') throw new Error('Stop Play mode before exporting.');
                await this.engine.projectManager.saveCurrentProject();
                const proj = this.engine.projectManager.currentProject;
                const activeScene = this.engine.sceneManager.serialize();
                const file = await this.engine.exportManager.exportStandaloneGameZip(proj, activeScene, this.engine.projectManager.assets);
                this.editor.toast('Exported playable game ZIP: ' + file);
            } catch (err) { this.editor.toast('Game export failed: ' + err.message, 'error'); }
        });

        q('#tb-scene-select')?.addEventListener('change', e => this.sceneTools.switch(e.target.value));
        q('#tb-new-scene')?.addEventListener('click', () => this.sceneTools.create());
        q('#tb-export-scene')?.addEventListener('click', () => this.sceneTools.json());

        q('#tb-select')?.addEventListener('click', () => { this.editor.viewport.gizmo.setMode('select'); this.render(); });
        q('#tb-move')?.addEventListener('click', () => { this.editor.viewport.gizmo.setMode('translate'); this.render(); });
        q('#tb-rotate')?.addEventListener('click', () => { this.editor.viewport.gizmo.setMode('rotate'); this.render(); });
        q('#tb-scale')?.addEventListener('click', () => { this.editor.viewport.gizmo.setMode('scale'); this.render(); });
        q('#tb-transform-space')?.addEventListener('change', e => {
            this.editor.viewport.gizmo.setSpace(e.target.value);
            this.render();
        });
        q('#tb-focus')?.addEventListener('click', () => this.editor.focusSelected());
        q('#tb-undo')?.addEventListener('click', () => this.engine.performUndo());
        q('#tb-redo')?.addEventListener('click', () => this.engine.performRedo());

        this.container.querySelectorAll('[data-view-preset]').forEach(button => {
            button.addEventListener('click', () => this.engine.editorCamera.setViewPreset(button.dataset.viewPreset));
        });
        q('#tb-view-focus')?.addEventListener('click', () => this.editor.focusSelected());
        q('#tb-cam-mode')?.addEventListener('click', () => {
            const next = this.engine.editorCamera.mode === 'perspective' ? 'orthographic' : 'perspective';
            this.engine.editorCamera.setMode(next);
            this.editor.viewport.gizmo.syncCamera();
            this.render();
        });
        q('#tb-grid')?.addEventListener('click', () => {
            this.editor.viewport.setGridVisible(!this.editor.viewport.gridHelper.visible);
            this.render();
        });
        q('#tb-wire')?.addEventListener('click', () => {
            this.editor.viewport.setWireframeAll(!this.editor.viewport.wireframeAll);
            this.render();
        });
        q('#tb-ui-preview')?.addEventListener('click', () => {
            this.editor.hierarchy.services.togglePreview();
            this.render();
        });
        q('#tb-profiler')?.addEventListener('click', () => this.editor.profiler.toggle());
        q('#tb-instancing')?.addEventListener('click', () => {
            this.editor.studioMenu.layout.instancing = !this.engine.batcher.enabled;
            this.editor.studioMenu.apply();
            this.render();
        });
        q('#tb-phy-dbg')?.addEventListener('click', () => {
            this.engine.sceneManager.setPhysicsDebugVisible(!this.engine.sceneManager.debugColliders.visible);
            this.render();
        });

        q('#tb-play')?.addEventListener('click', async () => {
            try {
                this.editor.showScene();
                this.editor.viewport.setEditorHelpersVisible(false);
                await this.engine.runtime.play();
            } catch (error) {
                this.editor.viewport.setEditorHelpersVisible(true);
                reportRuntimeError('start', error);
            } finally {
                this.render();
            }
        });
        q('#tb-pause')?.addEventListener('click', () => {
            try {
                this.engine.runtime.pause();
            } catch (error) {
                reportRuntimeError('pause', error);
            } finally {
                this.render();
            }
        });
        q('#tb-resume')?.addEventListener('click', () => {
            try {
                this.engine.runtime.resume();
            } catch (error) {
                reportRuntimeError('resume', error);
            } finally {
                this.render();
            }
        });
        q('#tb-stop')?.addEventListener('click', () => {
            try {
                this.engine.runtime.stop();
            } catch (error) {
                reportRuntimeError('stop', error);
            } finally {
                this.editor.viewport.setEditorHelpersVisible(true);
                try {
                    this.editor.refreshPanels();
                } catch (error) {
                    reportRuntimeError('refresh editor panels', error);
                }
                this.render();
            }
        });
        q('#tb-restart')?.addEventListener('click', async () => {
            try {
                await this.engine.runtime.restart();
            } catch (error) {
                reportRuntimeError('restart', error);
            } finally {
                this.render();
            }
        });
    }
}
