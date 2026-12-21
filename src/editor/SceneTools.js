import { downloadText } from '../utils/Helpers.js';

export function parseSceneJson(text) {
    const scene = JSON.parse(text);
    if (!scene || typeof scene !== 'object' || Array.isArray(scene) || !Array.isArray(scene.entities)) {
        throw new Error('A scene must contain an entities array.');
    }
    const ids = new Set();
    for (const entity of scene.entities) {
        if (!entity || typeof entity.id !== 'string' || !entity.id || typeof entity.type !== 'string') {
            throw new Error('Every entity needs an id and type.');
        }
        if (ids.has(entity.id)) throw new Error('Duplicate entity id: ' + entity.id);
        ids.add(entity.id);
    }
    const parents = new Map(scene.entities.map(e => [e.id, e.parentId || null]));
    for (const entity of scene.entities) {
        const seen = new Set([entity.id]);
        let parent = entity.parentId;
        while (parent) {
            if (!ids.has(parent)) throw new Error('Missing parent: ' + parent);
            if (seen.has(parent)) throw new Error('Circular parent in scene.');
            seen.add(parent);
            parent = parents.get(parent);
        }
    }
    return scene;
}

export class SceneTools {
    constructor(editor) { this.editor = editor; }
    get engine() { return this.editor.engine; }
    ready() {
        if (this.engine.runtime.state === 'stopped') return true;
        this.editor.toast('Stop Play mode to edit scenes.', 'warn');
        return false;
    }
    resetHistory() {
        this.engine.undo.clear();
        this.engine.recordUndoSnapshot('Scene loaded');
    }
    async save() {
        try { await this.engine.projectManager.saveCurrentProject(); }
        catch (err) { this.editor.toast('Could not save scene: ' + err.message, 'error'); }
    }
    create() {
        if (!this.ready()) return;
        const manager = this.engine.projectManager;
        const { backdrop, close } = this.editor.studioMenu.dialog('New scene', '<form class="scene-name-form"><label for="scene-name">Scene name</label><input id="scene-name" required maxlength="100" /><div class="menu-footer"><button type="button" class="script-small-btn scene-cancel">Cancel</button><button class="btn-primary" type="submit">Create scene</button></div></form>');
        const input = backdrop.querySelector('#scene-name');
        input.value = 'Scene ' + (manager.currentProject.scenes.length + 1);
        backdrop.querySelector('.scene-cancel').onclick = close;
        backdrop.querySelector('form').onsubmit = async e => {
            e.preventDefault();
            if (!input.value.trim()) return;
            manager.createScene(input.value.trim());
            this.resetHistory();
            this.editor.clearSelection();
            this.editor.refreshPanels();
            close();
            await this.save();
        };
        input.focus(); input.select();
    }
    async switch(id) {
        if (!this.ready()) { this.editor.toolbar.render(); return; }
        if (!this.engine.projectManager.switchScene(id)) return;
        this.resetHistory();
        this.editor.clearSelection();
        this.editor.refreshPanels();
        await this.save();
    }
    json() {
        if (!this.ready()) return;
        const { backdrop, close } = this.editor.studioMenu.dialog('Scene JSON', '<div class="scene-json-tools"><label class="script-small-btn">Open JSON<input type="file" accept=".json,application/json" class="scene-json-file" hidden /></label><button class="script-small-btn scene-json-download">Download</button></div><textarea class="scene-json-editor" aria-label="Scene JSON" spellcheck="false"></textarea><p class="scene-json-message" role="status"></p><div class="menu-footer"><button class="script-small-btn scene-json-cancel">Close</button><button class="btn-primary scene-json-apply">Apply to scene</button></div>');
        backdrop.querySelector('.studio-dialog').classList.add('scene-json-dialog');
        const area = backdrop.querySelector('textarea');
        const message = backdrop.querySelector('.scene-json-message');
        const scene = this.engine.sceneManager.serialize();
        area.value = JSON.stringify(scene, null, 2);
        const report = text => { message.textContent = text; };
        backdrop.querySelector('.scene-json-cancel').onclick = close;
        backdrop.querySelector('.scene-json-file').onchange = async e => {
            const file = e.target.files?.[0];
            if (!file) return;
            try { const text = await file.text(); parseSceneJson(text); area.value = text; report('File loaded. Apply to update the scene.'); }
            catch (err) { report(err.message); }
            e.target.value = '';
        };
        backdrop.querySelector('.scene-json-download').onclick = () => {
            try {
                const parsed = parseSceneJson(area.value);
                downloadText(JSON.stringify(parsed, null, 2), (parsed.name || 'Scene') + '.scene.json');
                report('JSON downloaded.');
            } catch (err) { report(err.message); }
        };
        backdrop.querySelector('.scene-json-apply').onclick = async () => {
            try {
                const parsed = parseSceneJson(area.value);
                parsed.id = scene.id;
                parsed.name = String(parsed.name || scene.name).trim() || scene.name;
                this.engine.recordUndoSnapshot('Before scene JSON');
                this.engine.sceneManager.loadSceneData(parsed);
                this.editor.clearSelection();
                this.editor.refreshPanels();
                this.engine.recordUndoSnapshot('Apply scene JSON');
                close();
                await this.save();
                this.editor.toast('Scene JSON applied.');
            } catch (err) { report(err.message); }
        };
    }
}
