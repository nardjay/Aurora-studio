// JavaScript script workspace for Aurora Studio.
import { icon } from './Icons.js';
import { scriptReference } from './ScriptReference.js?v=broadcast1';
import { escapeHtml } from '../utils/Helpers.js';

function highlight(source) {
    const tokens = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\x60(?:\\.|[^\x60\\])*\x60|\b(?:export|default|const|let|var|return|if|else|for|while|new|class|this|async|await|true|false|null|function|throw|try|catch|import|from|of)\b|\b\d+(?:\.\d+)?\b/g;
    let result = '', last = 0;
    for (const match of source.matchAll(tokens)) {
        result += escapeHtml(source.slice(last, match.index));
        const token = match[0];
        const kind = token.startsWith('/') ? 'comment' : /^["'\x60]/.test(token) ? 'string' : /^\d/.test(token) ? 'number' : 'keyword';
        result += `<span class="syntax-${kind}">${escapeHtml(token)}</span>`;
        last = match.index + token.length;
    }
    return result + escapeHtml(source.slice(last));
}

export class ScriptEditorPanel {
    constructor(container, engine, editor) {
        this.container = container;
        this.engine = engine;
        this.editor = editor;
        this.render();
    }

    render() {
        const manager = this.engine.scriptManager;
        const scripts = manager.getAllScripts();
        if (!scripts.some(s => s.id === this.editor.activeScriptId)) this.editor.activeScriptId = scripts[0]?.id || null;
        const active = manager.getScript(this.editor.activeScriptId);
        const selectedId = this.editor.selectedIds.at(-1);
        const selected = selectedId ? this.engine.sceneManager.getEntity(selectedId) : null;
        const attached = selected?.scripts?.includes(active?.id);
        const expanded = this.editor.scriptExpanded;
        this.container.innerHTML = `
            <div class="script-workspace">
                <aside class="script-library">
                    <div class="script-library-head"><strong>Scripts</strong><div class="script-library-actions">
                        <button id="scr-import-btn" class="script-icon-action" title="Import JavaScript file">${icon('upload', 16)}</button>
                        <button id="scr-new-btn" class="script-icon-action" title="New script">${icon('plus', 17)}</button>
                        <input id="scr-import-file" type="file" accept=".js,text/javascript" hidden>
                    </div></div>
                    <div class="script-library-list">
                        ${scripts.length ? scripts.map(s => `
                            <button class="script-file ${s.id === active?.id ? 'active' : ''}" data-script-id="${escapeHtml(s.id)}">
                                ${icon('code', 16)}<span>${escapeHtml(s.name)}</span>
                            </button>`).join('') : '<div class="muted-note">No scripts yet.</div>'}
                    </div>
                </aside>
                <section class="script-workbench">
                    ${active ? `
                        <div class="script-workbench-bar">
                            <span class="script-file-icon">${icon('code', 17)}</span>
                            <input id="scr-name-input" aria-label="Script name" type="text" value="${escapeHtml(active.name)}" />
                            <span class="script-dirty" title="Unsaved changes" ${this.editor.dirtyScripts.has(active.id) ? '' : 'hidden'}>Modified</span>
                            <div class="script-bar-spacer"></div>
                            <button id="scr-reference-btn" class="script-small-btn" aria-expanded="false">API reference</button>
                            <button id="scr-attach-btn" class="script-small-btn" ${!selected || attached ? 'disabled' : ''} title="Attach to selected object">${icon('link', 15)} ${attached ? 'Attached' : 'Attach'}</button>
                            <button id="scr-export-btn" class="script-small-btn">${icon('download', 15)} Export .js</button>
                            <button id="scr-save-btn" class="script-small-btn primary">${icon('save', 15)} Save</button>
                            <button id="scr-delete-btn" class="script-icon-action" title="Delete script">${icon('close', 16)}</button>
                            <button id="scr-expand-btn" class="script-icon-action" title="${expanded ? 'Collapse' : 'Expand'} script editor">${icon(expanded ? 'collapse' : 'expand', 16)}</button>
                        </div>
                        <div class="code-surface">
                            <div class="code-gutter" aria-hidden="true"><div id="code-lines"></div></div>
                            <div class="code-editor">
                                <pre class="code-highlight" aria-hidden="true"></pre>
                                <textarea id="scr-code-area" aria-label="JavaScript source" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea>
                            </div>
                        </div>
                        <div class="script-reference" hidden>
                            <div class="script-reference-head"><strong>API reference</strong><button class="script-icon-action" id="scr-reference-close" aria-label="Close reference">×</button></div>
                            <input id="scr-reference-search" type="search" placeholder="Find a helper" aria-label="Find a helper" />
                            <div class="script-reference-list"></div>
                            <div class="script-reference-note">Select a helper to insert its example at the cursor.</div>
                        </div>
                        <div class="code-status"><span>JavaScript</span><span id="code-cursor">Ln 1, Col 1</span><span>UTF-8</span></div>
                    ` : `<div class="script-empty"><strong>Script editor</strong><span>Create a script to add behavior to a scene object.</span><button id="scr-new-empty" class="script-small-btn primary">New Script</button></div>`}
                </section>
            </div>`;
        const q = selector => this.container.querySelector(selector);
        const create = () => this.editor.requestCreateScript();
        q('#scr-new-btn')?.addEventListener('click', create);
        q('#scr-new-empty')?.addEventListener('click', create);
        const importButton = q('#scr-import-btn');
        const importInput = q('#scr-import-file');
        importButton?.addEventListener('click', () => importInput?.click());
        importInput?.addEventListener('change', async () => {
            const file = importInput.files?.[0];
            if (!file) return;
            try {
                if (!/\.js$/i.test(file.name)) throw new Error('Choose a .js file.');
                const source = await file.text();
                const rawBase = file.name.replace(/\.js$/i, '').trim() || 'ImportedScript';
                let name = rawBase + '.js';
                let suffix = 2;
                while (manager.getAllScripts().some(script => script.name.toLowerCase() === name.toLowerCase())) {
                    name = `${rawBase} (${suffix++}).js`;
                }
                const script = manager.createScript(name, source);
                try {
                    await this.engine.projectManager.saveCurrentProject();
                } catch (err) {
                    manager.deleteScript(script.id);
                    throw err;
                }
                this.editor.engine.recordUndoSnapshot('Import Script');
                this.editor.hierarchy.render();
                this.editor.openScript(script.id);
                this.editor.toast(`Imported script: ${name}`);
            } catch (err) {
                this.editor.toast(`Script import failed: ${err.message}`, 'error');
            } finally {
                importInput.value = '';
            }
        });
        this.container.querySelectorAll('[data-script-id]').forEach(button => {
            button.addEventListener('click', () => {
                this.editor.activeScriptId = button.dataset.scriptId;
                this.render();
            });
        });
        if (!active) return;
        const code = q('#scr-code-area');
        const name = q('#scr-name-input');
        const preview = q('.code-highlight');
        const lines = q('#code-lines');
        const dirty = q('.script-dirty');
        code.value = active.source;
        const updateView = () => {
            preview.innerHTML = highlight(code.value) + '\n';
            lines.textContent = Array.from({ length: code.value.split('\n').length }, (_, i) => i + 1).join('\n');
        };
        const cursor = () => {
            const before = code.value.slice(0, code.selectionStart).split('\n');
            q('#code-cursor').textContent = `Ln ${before.length}, Col ${before.at(-1).length + 1}`;
        };
        const mark = () => {
            manager.updateScript(active.id, code.value, name.value.trim() || active.name);
            this.editor.dirtyScripts.add(active.id);
            dirty.hidden = false;
        };
        const save = async () => {
            mark();
            try {
                await this.engine.projectManager.saveCurrentProject();
                this.editor.dirtyScripts.delete(active.id);
                dirty.hidden = true;
                name.value = manager.getScript(active.id).name;
                this.editor.renderDocumentTabs();
                this.editor.toast('Script saved.');
            } catch (err) {
                this.editor.toast(`Could not save script: ${err.message}`, 'error');
            }
        };
        const reference = q('.script-reference');
        const referenceButton = q('#scr-reference-btn');
        const search = q('#scr-reference-search');
        const referenceList = q('.script-reference-list');
        const showReference = open => {
            reference.hidden = !open;
            referenceButton.setAttribute('aria-expanded', String(open));
            if (open) search.focus();
        };
        const renderReference = () => {
            const term = search.value.trim().toLowerCase();
            const items = scriptReference.filter(item => (item.group + ' ' + item.name + ' ' + item.code).toLowerCase().includes(term));
            referenceList.replaceChildren();
            for (const item of items) {
                const button = document.createElement('button');
                button.className = 'script-reference-item';
                const label = document.createElement('strong');
                label.textContent = item.group + ' · ' + item.name;
                const example = document.createElement('code');
                example.textContent = item.code;
                button.append(label, example);
                button.addEventListener('click', () => {
                    code.setRangeText(item.code, code.selectionStart, code.selectionEnd, 'end');
                    code.dispatchEvent(new Event('input'));
                    showReference(false);
                    code.focus();
                });
                referenceList.append(button);
            }
            if (!items.length) referenceList.textContent = 'No matching helpers.';
        };
        referenceButton.addEventListener('click', () => showReference(reference.hidden));
        q('#scr-reference-close').addEventListener('click', () => showReference(false));
        search.addEventListener('input', renderReference);
        reference.addEventListener('keydown', event => {
            event.stopPropagation();
            if (event.key === 'Escape') showReference(false);
        });
        renderReference();
        updateView();
        code.addEventListener('input', () => { mark(); updateView(); cursor(); });
        name.addEventListener('change', mark);
        code.addEventListener('scroll', () => {
            preview.scrollTop = code.scrollTop;
            preview.scrollLeft = code.scrollLeft;
            lines.style.transform = `translateY(-${code.scrollTop}px)`;
        });
        ['click','keyup','select'].forEach(event => code.addEventListener(event, cursor));
        const keyboard = event => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
                event.preventDefault(); event.stopPropagation(); save(); return;
            }
            if (event.target !== code) return;
            event.stopPropagation();
            if (event.key === 'Tab' && !event.shiftKey) {
                event.preventDefault();
                code.setRangeText('    ', code.selectionStart, code.selectionEnd, 'end');
                code.dispatchEvent(new Event('input'));
            } else if (event.key === 'Enter') {
                const line = code.value.slice(0, code.selectionStart).split('\n').at(-1);
                const indent = line.match(/^\s*/)?.[0] || '';
                event.preventDefault();
                code.setRangeText('\n' + indent + (line.trimEnd().endsWith('{') ? '    ' : ''), code.selectionStart, code.selectionEnd, 'end');
                code.dispatchEvent(new Event('input'));
            }
        };
        code.addEventListener('keydown', keyboard);
        name.addEventListener('keydown', keyboard);
        q('#scr-export-btn').addEventListener('click', () => {
            const blob = new Blob([code.value], { type: 'text/javascript;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = manager.getScript(active.id)?.name || 'Script.js';
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
        q('#scr-save-btn').addEventListener('click', save);
        q('#scr-expand-btn').addEventListener('click', () => {
            const shell = document.querySelector('.editor-shell');
            const focused = shell.classList.toggle('focus-document');
            q('#scr-expand-btn').title = focused ? 'Exit focused editor' : 'Focus editor';
            q('#scr-expand-btn').innerHTML = icon(focused ? 'collapse' : 'expand', 16);
            requestAnimationFrame(() => this.engine.resize());
        });
        q('#scr-attach-btn').addEventListener('click', () => {
            if (!selected || attached) return;
            this.engine.sceneManager.updateEntity(selected.id, { scripts: [...(selected.scripts || []), active.id] });
            this.editor.inspector.render();
            this.render();
            this.editor.toast(`Attached to ${selected.name}.`);
        });
        q('#scr-delete-btn').addEventListener('click', async () => {
            if (!confirm(`Delete ${active.name} and detach it from scene objects?`)) return;
            for (const entity of this.engine.sceneManager.getAllEntities()) {
                if (entity.scripts?.includes(active.id)) {
                    this.engine.sceneManager.updateEntity(entity.id, { scripts: entity.scripts.filter(id => id !== active.id) });
                }
            }
            for (const scene of this.engine.projectManager.currentProject?.scenes || []) {
                for (const entity of scene.entities || []) {
                    if (entity.scripts) entity.scripts = entity.scripts.filter(id => id !== active.id);
                }
            }
            manager.deleteScript(active.id);
            this.editor.dirtyScripts.delete(active.id);
            await this.engine.projectManager.saveCurrentProject();
            this.editor.inspector.render();
            this.editor.showScene();
            this.editor.renderScriptLibrary();
        });
    }
}
