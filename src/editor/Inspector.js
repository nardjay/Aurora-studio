import { renderServiceInspector } from './ServiceInspector.js?v=ui23';
import { icon } from './Icons.js';
/**
 * Inspector.js - Live property editor for transforms, materials, lights, cameras, physics, audio, and scripts.
 */

import { escapeHtml } from '../utils/Helpers.js';
import * as THREE from '../../vendor/three/three.module.min.js';
import { buildThreeMaterial, updateThreeMaterial } from '../rendering/Materials.js';
import { MATERIAL_PRESETS, COLOR_PALETTE } from '../rendering/MaterialPresets.js';

export class InspectorPanel {
    constructor(container, engine, editor) {
        this.container = container;
        this.engine = engine;
        this.editor = editor;
        this.search = '';
        this.render();
    }

    render() {
        // Detach the cached material-preview observer; the host node is rebuilt below.
        this._previewResizeObserver?.disconnect();
        if (this.editor.selectedService && !['lighting', 'workspace'].includes(this.editor.selectedService)) {
            renderServiceInspector(this);
            this._mountSearch();
            return;
        }
        const selectedId = this.editor.selectedIds[this.editor.selectedIds.length - 1] || null;
        if (!selectedId) {
            this._renderSceneSettings();
            this._mountSearch();
            return;
        }
        const entity = this.engine.sceneManager.getEntity(selectedId);
        if (!entity) {
            this._renderSceneSettings();
            this._mountSearch();
            return;
        }

        const textures = this.engine.projectManager.assets.filter((a) => a.type === 'texture');
        const audioAssets = this.engine.projectManager.assets.filter((a) => a.type === 'audio');
        const allScripts = this.engine.scriptManager.getAllScripts();

        this.container.innerHTML = `
            <div class="panel-header">
                <span class="panel-title">Inspector</span>
                <span class="badge">${escapeHtml(entity.type)}</span>
            </div>
            <div class="panel-body inspector-body">
                <section class="insp-section">
                    <div class="insp-row">
                        <label>Name</label>
                        <input id="insp-name" type="text" value="${escapeHtml(entity.name)}" />
                    </div>
                    <div class="insp-checks">
                        <label><input id="insp-visible" type="checkbox" ${entity.visible ? 'checked' : ''} /> Visible</label>
                        <label><input id="insp-locked" type="checkbox" ${entity.locked ? 'checked' : ''} /> Locked</label>
                    </div>
                    ${['cube','box','sphere','cylinder','plane','cone','torus','capsule','water','model'].includes(entity.type) ? `
                    <div class="insp-checks">
                        <label><input id="insp-cast" type="checkbox" ${entity.castShadow ? 'checked' : ''} /> Cast Shadow</label>
                        <label><input id="insp-recv" type="checkbox" ${entity.receiveShadow ? 'checked' : ''} /> Receive Shadow</label>
                    </div>` : ''}
                    <div class="insp-row component-add-row">
                        <label for="insp-add-component">Components</label>
                        <select id="insp-add-component">
                            <option value="">+ Add Component</option>
                            <option value="physics" ${entity.physics ? 'disabled' : ''}>Physics</option>
                            <option value="audio" ${entity.audio ? 'disabled' : ''}>Audio Source</option>
                        </select>
                    </div>
                </section>

                <section class="insp-section">
                    <div class="insp-heading">Transform</div>
                    ${this._vec3Row('Position', 'pos', entity.position)}
                    ${this._vec3Row('Rotation', 'rot', entity.rotation)}
                    ${this._vec3Row('Scale', 'scl', entity.scale)}
                </section>

                ${entity.material ? this._renderMaterialSection(entity.material, textures) : ''}
                ${entity.light ? this._renderLightSection(entity.light) : ''}
                ${entity.camera ? this._renderCameraSection(entity.camera) : ''}
                    ${entity.water ? this._renderWaterSection(entity.water) : ''}
                    ${entity.physics ? this._renderPhysicsSection(entity.physics) : ''}
                    ${entity.audio ? this._renderAudioSection(entity.audio, audioAssets) : ''}
                ${this._renderScriptsSection(entity.scripts || [], allScripts)}

                <section class="insp-section insp-actions">
                    <button id="insp-duplicate" class="btn-secondary">Duplicate</button>
                    <button id="insp-delete" class="btn-danger">Delete</button>
                </section>
            </div>
        `;

        this._bindEntityEvents(entity);
        this._mountSearch();
        this._mountMaterialPreview(entity);
    }

    syncTransformFields(entityId, fields = []) {
        const selectedId = this.editor.selectedIds.at(-1);
        if (selectedId !== entityId || !this.container.isConnected) return;
        const entity = this.engine.sceneManager.getEntity(entityId);
        if (!entity) return;
        const prefixes = { position: 'pos', rotation: 'rot', scale: 'scl' };
        for (const field of fields) {
            const prefix = prefixes[field];
            const value = entity[field];
            if (!prefix || !Array.isArray(value)) continue;
            ['x', 'y', 'z'].forEach((axis, index) => {
                const input = this.container.querySelector(`#insp-${prefix}-${axis}`);
                if (!input || document.activeElement === input) return;
                const next = String(value[index]);
                if (input.value !== next) input.value = next;
            });
        }
    }

    _mountSearch() {
        const header = this.container.querySelector('.panel-header');
        const body = this.container.querySelector('.inspector-body');
        if (!header || !body) return;
        const bar = document.createElement('div');
        bar.className = 'hier-search inspector-search';
        bar.innerHTML = `${icon('search', 15)}<input class="hier-search-input" type="search" placeholder="Filter properties" aria-label="Filter properties">`;
        header.after(bar);
        const input = bar.querySelector('input');
        input.value = this.search;
        const filter = () => {
            const term = this.search.trim().toLowerCase();
            body.querySelectorAll('.insp-section').forEach(section => {
                const heading = section.querySelector('.insp-heading')?.textContent.toLowerCase() || '';
                const whole = !term || heading.includes(term);
                const rows = [...section.querySelectorAll('.insp-row, .vec3-row, .insp-checks, .script-attach-row')];
                let found = false;
                rows.forEach(row => {
                    const text = (row.textContent + ' ' + [...row.querySelectorAll('input,select,button')].map(el => el.id || '').join(' ')).toLowerCase();
                    const match = whole || text.includes(term);
                    row.hidden = !match;
                    found ||= match;
                });
                section.hidden = !(whole || found);
            });
            body.querySelectorAll('.muted-note').forEach(el => { el.hidden = !!term; });
        };
        input.addEventListener('input', () => { this.search = input.value; filter(); });
        filter();
    }

    _vec3Row(label, prefix, vals) {
        return `
            <div class="vec3-row">
                <span class="vec3-label">${label}</span>
                <label class="axis-x">X <input id="insp-${prefix}-x" type="number" step="0.1" value="${vals[0]}" /></label>
                <label class="axis-y">Y <input id="insp-${prefix}-y" type="number" step="0.1" value="${vals[1]}" /></label>
                <label class="axis-z">Z <input id="insp-${prefix}-z" type="number" step="0.1" value="${vals[2]}" /></label>
            </div>
        `;
    }

    _renderMaterialSection(mat, textures) {
        const texOptions = (selectedId) => `
            <option value="">None</option>
            ${textures.map((t) => `<option value="${escapeHtml(t.id)}" ${t.id === selectedId ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}
        `;
        const { activePreset, activeSwatch } = this._materialActiveIndices(mat);
        return `
            <section class="insp-section">
                <div class="insp-heading">Material (PBR)</div>
                <div id="mat-preview" class="mat-preview" title="Live material preview"></div>
                <div class="mat-subhead">Presets</div>
                <div class="mat-presets">
                    ${MATERIAL_PRESETS.map((p, i) => `<button type="button" class="mat-preset${i === activePreset ? ' active' : ''}" data-preset="${i}" title="${escapeHtml(p.name)} preset">${escapeHtml(p.name)}</button>`).join('')}
                </div>
                <div class="insp-row"><label>Color</label><input id="mat-color" type="color" value="${escapeHtml(mat.color || '#6e8efb')}" /></div>
                <div class="mat-subhead">Palette</div>
                <div class="mat-palette">
                    ${COLOR_PALETTE.map((hex, i) => `<button type="button" class="mat-swatch${i === activeSwatch ? ' active' : ''}" data-color="${hex}" style="background:${hex}" title="${hex}"></button>`).join('')}
                </div>
                <div class="insp-row"><label>Metalness</label><input id="mat-metal" type="range" min="0" max="1" step="0.01" value="${mat.metalness ?? 0.15}" /></div>
                <div class="insp-row"><label>Roughness</label><input id="mat-rough" type="range" min="0" max="1" step="0.01" value="${mat.roughness ?? 0.5}" /></div>
                <div class="insp-row"><label>Opacity</label><input id="mat-opacity" type="range" min="0" max="1" step="0.01" value="${mat.opacity ?? 1}" /></div>
                <div class="insp-row"><label>Emissive</label><input id="mat-emissive" type="color" value="${escapeHtml(mat.emissive || '#000000')}" /></div>
                <div class="insp-row"><label>Emissive Str</label><input id="mat-emi-int" type="range" min="0" max="5" step="0.05" value="${mat.emissiveIntensity ?? 0}" /></div>
                <div class="insp-row"><label>Albedo Map</label><select id="mat-map">${texOptions(mat.mapAssetId)}</select></div>
                <div class="insp-row"><label>Normal Map</label><select id="mat-normal">${texOptions(mat.normalMapAssetId)}</select></div>
                <div class="insp-checks">
                    <label><input id="mat-trans" type="checkbox" ${mat.transparent ? 'checked' : ''} /> Transparent</label>
                    <label><input id="mat-wire" type="checkbox" ${mat.wireframe ? 'checked' : ''} /> Wireframe</label>
                </div>
            </section>
        `;
    }

    /**
     * Indices of the preset/swatch (if any) that exactly match the given material.
     * Colors compare case-insensitively; all other fields must be strictly equal.
     */
    _materialActiveIndices(mat) {
        const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
        const sameHex = (a, b) => isHex(a) && isHex(b) && a.toLowerCase() === b.toLowerCase();
        const activePreset = MATERIAL_PRESETS.findIndex((p) => {
            const q = p.params;
            return sameHex(mat.color, q.color)
                && Number(mat.metalness ?? 0.15) === q.metalness
                && Number(mat.roughness ?? 0.5) === q.roughness
                && Number(mat.opacity ?? 1) === q.opacity
                && Boolean(mat.transparent) === Boolean(q.transparent)
                && sameHex(mat.emissive || '#000000', q.emissive)
                && Number(mat.emissiveIntensity ?? 0) === q.emissiveIntensity;
        });
        const activeSwatch = COLOR_PALETTE.findIndex((hex) => sameHex(mat.color, hex));
        return { activePreset, activeSwatch };
    }

    /**
     * After a preset/swatch click the controls are visually stale (buttons fire
     * neither 'input' nor 'change'), so sync their values and active rings here.
     */
    _syncMaterialControls(entityId) {
        const mat = this.engine.sceneManager.getEntity(entityId)?.material;
        if (!mat) return;
        const q = (sel) => this.container.querySelector(sel);
        const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
        const setColor = (sel, val) => { const el = q(sel); if (el && isHex(val)) el.value = val; };
        setColor('#mat-color', mat.color);
        setColor('#mat-emissive', mat.emissive);
        const setNum = (sel, val) => { const el = q(sel); if (el && val !== undefined && val !== null) el.value = String(val); };
        setNum('#mat-metal', mat.metalness);
        setNum('#mat-rough', mat.roughness);
        setNum('#mat-opacity', mat.opacity);
        setNum('#mat-emi-int', mat.emissiveIntensity);
        const trans = q('#mat-trans');
        if (trans) trans.checked = Boolean(mat.transparent);

        const { activePreset, activeSwatch } = this._materialActiveIndices(mat);
        this.container.querySelectorAll('.mat-preset').forEach((btn) => {
            btn.classList.toggle('active', Number(btn.dataset.preset) === activePreset);
        });
        this.container.querySelectorAll('.mat-swatch').forEach((btn) => {
            btn.classList.toggle('active', COLOR_PALETTE.findIndex((hex) => hex === btn.dataset.color) === activeSwatch);
        });
    }

    _renderLightSection(light) {
        return `
            <section class="insp-section">
                <div class="insp-heading">Light</div>
                <div class="insp-row"><label>Color</label><input id="lgt-color" type="color" value="${escapeHtml(light.color || '#ffffff')}" /></div>
                <div class="insp-row"><label>Intensity</label><input id="lgt-int" type="number" step="0.1" min="0" value="${light.intensity ?? 1.5}" /></div>
                <div class="insp-row"><label>Distance</label><input id="lgt-dist" type="number" step="1" min="0" value="${light.distance ?? 25}" /></div>
                <div class="insp-checks">
                    <label><input id="lgt-shadow" type="checkbox" ${light.castShadow ? 'checked' : ''} /> Cast Shadow</label>
                </div>
            </section>
        `;
    }

    _renderCameraSection(cam) {
        return `
            <section class="insp-section">
                <div class="insp-heading">Camera</div>
                <div class="insp-row"><label>FOV</label><input id="cam-fov" type="number" min="15" max="120" step="1" value="${cam.fov ?? 60}" /></div>
                <div class="insp-row"><label>Near</label><input id="cam-near" type="number" min="0.01" step="0.05" value="${cam.near ?? 0.1}" /></div>
                <div class="insp-row"><label>Far</label><input id="cam-far" type="number" min="10" step="10" value="${cam.far ?? 1000}" /></div>
            </section>
        `;
    }

    _renderWaterSection(water) {
        const w = water || {};
        return `
            <section class="insp-section">
                <div class="insp-heading">Water Surface</div>
                <div class="insp-row"><label>Color</label><input id="water-color" type="color" value="${escapeHtml(w.color || '#2589a8')}" /></div>
                <div class="insp-row"><label>Opacity</label><input id="water-opacity" type="range" min="0.05" max="1" step="0.01" value="${w.opacity ?? 0.76}" /></div>
                <div class="insp-row"><label>Wave Height</label><input id="water-wave-height" type="range" min="0" max="0.25" step="0.005" value="${w.waveHeight ?? 0.035}" /></div>
                <div class="insp-row"><label>Wave Scale</label><input id="water-wave-scale" type="range" min="0.1" max="30" step="0.1" value="${w.waveScale ?? 4}" /></div>
                <div class="insp-row"><label>Wave Speed</label><input id="water-wave-speed" type="range" min="0" max="8" step="0.1" value="${w.waveSpeed ?? 0.8}" /></div>
                <div class="insp-heading">Water Physics</div>
                <div class="insp-row"><label>Density</label><input id="water-density" type="number" min="0" max="5" step="0.05" value="${w.density ?? 1}" /></div>
                <div class="insp-row"><label>Buoyancy</label><input id="water-buoyancy" type="number" min="0" max="5" step="0.05" value="${w.buoyancy ?? 1.35}" /></div>
                <div class="insp-row"><label>Drag</label><input id="water-drag" type="number" min="0" max="20" step="0.1" value="${w.drag ?? 1.6}" /></div>
            </section>
        `;
    }

    _renderPhysicsSection(phy) {
        const p = phy || {};
        const col = p.collider || {};
        const shape = col.shape || 'box';
        const size = col.size || [1, 1, 1];
        const offset = col.offset || [0, 0, 0];
        const vectorRow = (label, prefix, values) => `
            <div class="insp-row collider-vector-row" data-collider-vector="${prefix}" ${prefix === 'size' && shape !== 'box' ? 'hidden' : ''}>
                <label>${label}</label>
                <div class="collider-vector-inputs">
                    <input aria-label="${label} X" title="X" placeholder="X" id="phy-${prefix}-x" type="number" step="0.1" value="${values[0] ?? 0}" />
                    <input aria-label="${label} Y" title="Y" placeholder="Y" id="phy-${prefix}-y" type="number" step="0.1" value="${values[1] ?? 0}" />
                    <input aria-label="${label} Z" title="Z" placeholder="Z" id="phy-${prefix}-z" type="number" step="0.1" value="${values[2] ?? 0}" />
                </div>
            </div>`;
        return `
            <section class="insp-section">
                <div class="insp-heading component-heading">
                    <span>Physics</span>
                    <label><input id="phy-enabled" type="checkbox" ${p.enabled ? 'checked' : ''} /> Enabled</label>
                    <button class="component-remove" type="button" data-remove-component="physics" title="Remove Physics component" aria-label="Remove Physics component">${icon('close', 15)}</button>
                </div>
                <div class="insp-row">
                    <label>Body Type</label>
                    <select id="phy-type">
                        <option value="dynamic" ${p.type === 'dynamic' ? 'selected' : ''}>Dynamic</option>
                        <option value="static" ${p.type === 'static' ? 'selected' : ''}>Static</option>
                        <option value="kinematic" ${p.type === 'kinematic' ? 'selected' : ''}>Kinematic</option>
                    </select>
                </div>
                <div class="insp-row">
                    <label>Collider</label>
                    <select id="phy-shape">
                        <option value="box" ${shape === 'box' ? 'selected' : ''}>Box</option>
                        <option value="sphere" ${shape === 'sphere' ? 'selected' : ''}>Sphere</option>
                        <option value="capsule" ${shape === 'capsule' ? 'selected' : ''}>Capsule</option>
                    </select>
                </div>
                ${vectorRow('Collider Size', 'size', size)}
                ${vectorRow('Collider Offset', 'offset', offset)}
                <div class="insp-row collider-shape-field" data-shape-field="radius" ${shape === 'box' ? 'hidden' : ''}>
                    <label>Radius</label><input id="phy-radius" type="number" min="0.01" step="0.05" value="${col.radius ?? 0.5}" />
                </div>
                <div class="insp-row collider-shape-field" data-shape-field="height" ${shape !== 'capsule' ? 'hidden' : ''}>
                    <label>Height</label><input id="phy-height" type="number" min="0.01" step="0.1" value="${col.height ?? 1.5}" />
                </div>
                <div class="insp-row"><label>Mass</label><input id="phy-mass" type="number" min="0.1" step="0.1" value="${p.mass ?? 1.0}" /></div>
                <div class="insp-row"><label>Friction</label><input id="phy-friction" type="number" min="0" max="1" step="0.05" value="${p.friction ?? 0.5}" /></div>
                <div class="insp-row"><label>Restitution</label><input id="phy-rest" type="number" min="0" max="1" step="0.05" value="${p.restitution ?? 0.35}" /></div>
                <div class="insp-checks">
                    <label><input id="phy-gravity" type="checkbox" ${p.useGravity !== false ? 'checked' : ''} /> Gravity</label>
                    <label><input id="phy-trigger" type="checkbox" ${col.isTrigger ? 'checked' : ''} /> Trigger</label>
                </div>
            </section>
        `;
    }

    _renderAudioSection(audio, audioAssets) {
        const a = audio || {};
        return `
            <section class="insp-section">
                <div class="insp-heading component-heading">
                    <span>Audio Source</span>
                    <label><input id="aud-enabled" type="checkbox" ${a.enabled ? 'checked' : ''} /> Enabled</label>
                    <button class="component-remove" type="button" data-remove-component="audio" title="Remove Audio Source component" aria-label="Remove Audio Source component">${icon('close', 15)}</button>
                </div>
                <div class="insp-row">
                    <label>Clip</label>
                    <select id="aud-asset">
                        <option value="">None</option>
                        ${audioAssets.map((ast) => `<option value="${escapeHtml(ast.id)}" ${ast.id === a.assetId ? 'selected' : ''}>${escapeHtml(ast.name)}</option>`).join('')}
                    </select>
                </div>
                <div class="insp-row"><label>Volume</label><input id="aud-vol" type="range" min="0" max="1" step="0.05" value="${a.volume ?? 0.8}" /></div>
                <div class="insp-checks">
                    <label><input id="aud-loop" type="checkbox" ${a.loop ? 'checked' : ''} /> Loop</label>
                    <label><input id="aud-start" type="checkbox" ${a.playOnStart ? 'checked' : ''} /> Play on Start</label>
                    <label><input id="aud-spatial" type="checkbox" ${a.spatial ? 'checked' : ''} /> Spatial</label>
                </div>
            </section>
        `;
    }

    _renderScriptsSection(attachedIds, allScripts) {
        return `
            <section class="insp-section">
                <div class="insp-heading">Scripts</div>
                <div class="script-attach-list">
                    ${attachedIds.length === 0 ? '<div class="muted-note">No scripts attached.</div>' : attachedIds.map((sid) => {
                        const s = allScripts.find((x) => x.id === sid);
                        return `<div class="script-chip">
                            <button class="script-open" data-sid="${escapeHtml(sid)}">${escapeHtml(s ? s.name : sid)}</button>
                            <button class="icon-btn btn-detach-scr" data-sid="${escapeHtml(sid)}" title="Detach">${icon('close', 14)}</button>
                        </div>`;
                    }).join('')}
                </div>
                <div class="insp-row">
                    <select id="scr-attach-select">
                        <option value="">+ Attach Script</option>
                        ${allScripts.filter((s) => !attachedIds.includes(s.id)).map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('')}
                    </select>
                </div>
            </section>
        `;
    }

    _renderSceneSettings() {
        const s = this.engine.sceneManager.settings;
        this.container.innerHTML = `
            <div class="panel-header">
                <span class="panel-title">${this.editor.selectedService === 'lighting' ? 'Lighting' : 'Scene Settings'}</span>
            </div>
            <div class="panel-body inspector-body">
                <section class="insp-section">
                    <div class="insp-heading">Environment & Lighting</div>
                    <div class="insp-row"><label>Sky Color</label><input id="scn-sky" type="color" value="${escapeHtml(s.skyColor || '#1a202c')}" /></div>
                    <div class="insp-row"><label>Ambient</label><input id="scn-amb" type="range" min="0" max="2" step="0.05" value="${s.ambientIntensity ?? 0.35}" /></div>
                    ${this.editor.selectedService === 'lighting' ? '' : `<div class="insp-row"><label>Gravity Y</label><input id="scn-grav" type="number" step="0.1" value="${s.gravity ?? -9.81}" /></div>`}
                    <div class="insp-row"><label>Ambient Color</label><input id="scn-amb-color" type="color" value="${escapeHtml(s.ambientColor || '#dce6ff')}" /></div>
                    <div class="insp-row"><label>Sky Fill</label><input id="scn-fill" type="number" min="0" max="5" step="0.05" value="${s.skyFill ?? 0.4}" /></div>
                    <div class="insp-checks">
                        <label><input id="scn-env" type="checkbox" ${s.environmentEnabled !== false ? 'checked' : ''} /> Environment IBL</label>
                        <label><input id="scn-shd" type="checkbox" ${s.shadowsEnabled !== false ? 'checked' : ''} /> Shadows</label>
                    </div>
                    <div class="insp-row"><label>Graphics Quality</label>
                        <select id="scn-quality">
                            <option value="performance" ${s.graphicsQuality === 'performance' ? 'selected' : ''}>Performance</option>
                            <option value="balanced" ${s.graphicsQuality === 'balanced' ? 'selected' : ''}>Balanced</option>
                            <option value="high" ${(s.graphicsQuality || 'high') === 'high' ? 'selected' : ''}>High</option>
                            <option value="ultra" ${s.graphicsQuality === 'ultra' ? 'selected' : ''}>Ultra</option>
                        </select>
                    </div>
                </section>
            </div>
        `;
        this.container.querySelector('#scn-amb-color')?.addEventListener('input', e => {
            s.ambientColor = e.target.value;
            this.engine.lighting.setAmbientColor(s.ambientColor);
        });
        this.container.querySelector('#scn-fill')?.addEventListener('change', e => {
            s.skyFill = Math.max(0, Math.min(5, Number(e.target.value) || 0));
            this.engine.lighting.setSkyFill(s.skyFill);
        });
        this.container.querySelector('#scn-sky')?.addEventListener('input', (e) => {
            s.skyColor = e.target.value;
            this.engine.lighting.setSkyColor(s.skyColor);
        });
        this.container.querySelector('#scn-amb')?.addEventListener('input', (e) => {
            s.ambientIntensity = parseFloat(e.target.value);
            this.engine.lighting.setAmbientIntensity(s.ambientIntensity);
        });
        this.container.querySelector('#scn-grav')?.addEventListener('change', (e) => {
            s.gravity = parseFloat(e.target.value);
        });
        this.container.querySelector('#scn-env')?.addEventListener('change', (e) => {
            s.environmentEnabled = e.target.checked;
            this.engine.lighting.setEnvironmentEnabled(s.environmentEnabled);
        });
        this.container.querySelector('#scn-shd')?.addEventListener('change', (e) => {
            s.shadowsEnabled = e.target.checked;
            this.engine.renderer.setShadowsEnabled(s.shadowsEnabled);
        });
        this.container.querySelector('#scn-quality')?.addEventListener('change', (e) => {
            s.graphicsQuality = this.engine.renderer.setGraphicsQuality(e.target.value, this.engine.scene);
            this.engine.recordUndoSnapshot('Change Graphics Quality');
        });
        this.container.querySelectorAll('.inspector-body input').forEach(input => input.addEventListener('change', () => this.engine.recordUndoSnapshot('Edit Scene Settings')));
    }

    _bindEntityEvents(entity) {
        const sm = this.engine.sceneManager;
        const id = entity.id;
        const q = (sel) => this.container.querySelector(sel);

        q('#insp-name')?.addEventListener('change', (e) => {
            sm.updateEntity(id, { name: e.target.value });
            this.editor.hierarchy.render();
            this.engine.recordUndoSnapshot('Rename Object');
        });
        q('#insp-visible')?.addEventListener('change', (e) => {
            sm.updateEntity(id, { visible: e.target.checked });
            this.editor.hierarchy.render();
        });
        q('#insp-locked')?.addEventListener('change', (e) => {
            sm.updateEntity(id, { locked: e.target.checked });
            this.editor.viewport.updateSelectionVisuals(this.editor.selectedIds);
            this.editor.hierarchy.render();
        });
        q('#insp-cast')?.addEventListener('change', (e) => sm.updateEntity(id, { castShadow: e.target.checked }));
        q('#insp-recv')?.addEventListener('change', (e) => sm.updateEntity(id, { receiveShadow: e.target.checked }));
        q('#insp-add-component')?.addEventListener('change', (e) => {
            const component = e.target.value;
            if (component === 'physics') {
                const shape = entity.type === 'sphere' ? 'sphere' : entity.type === 'capsule' ? 'capsule' : 'box';
                sm.updateEntity(id, { physics: {
                    enabled: true, type: 'dynamic', mass: 1, useGravity: true, friction: 0.5, restitution: 0.35,
                    collider: { shape, isTrigger: false, offset: [0, 0, 0], size: [1, 1, 1], radius: 0.5, height: 1.5 }
                } });
                this.engine.recordUndoSnapshot('Add Physics Component');
                this.render();
            } else if (component === 'audio') {
                sm.updateEntity(id, { audio: { enabled: false, assetId: null, volume: 0.8, loop: false, spatial: false, playOnStart: false } });
                this.engine.recordUndoSnapshot('Add Audio Source Component');
                this.render();
            }
        });
        this.container.querySelectorAll('[data-remove-component]').forEach(button => {
            button.addEventListener('click', () => {
                const component = button.dataset.removeComponent;
                sm.updateEntity(id, { [component]: null });
                this.engine.recordUndoSnapshot(`Remove ${component === 'physics' ? 'Physics' : 'Audio Source'} Component`);
                this.render();
            });
        });

        const bindVec3 = (prefix, field) => {
            ['x', 'y', 'z'].forEach((axis, idx) => {
                q(`#insp-${prefix}-${axis}`)?.addEventListener('input', () => {
                    const next = [
                        parseFloat(q(`#insp-${prefix}-x`).value) || 0,
                        parseFloat(q(`#insp-${prefix}-y`).value) || 0,
                        parseFloat(q(`#insp-${prefix}-z`).value) || 0
                    ];
                    if (field === 'scale') {
                        for (let i = 0; i < next.length; i++) next[i] = Math.max(0.001, next[i]);
                    }
                    sm.updateEntity(id, { [field]: next });
                    this.editor.viewport.updateSelectionVisuals(this.editor.selectedIds);
                });
                q(`#insp-${prefix}-${axis}`)?.addEventListener('change', () => {
                    if (field === 'scale') {
                        const input = q(`#insp-${prefix}-${axis}`);
                        input.value = Math.max(0.001, Number(input.value) || 0);
                    }
                    this.engine.recordUndoSnapshot(`Change ${field}`);
                });
            });
        };
        bindVec3('pos', 'position');
        bindVec3('rot', 'rotation');
        bindVec3('scl', 'scale');

        // Material
        q('#mat-color')?.addEventListener('input', (e) => sm.updateEntity(id, { material: { color: e.target.value } }));
        q('#mat-metal')?.addEventListener('input', (e) => sm.updateEntity(id, { material: { metalness: parseFloat(e.target.value) } }));
        q('#mat-rough')?.addEventListener('input', (e) => sm.updateEntity(id, { material: { roughness: parseFloat(e.target.value) } }));
        q('#mat-opacity')?.addEventListener('input', (e) => sm.updateEntity(id, { material: { opacity: parseFloat(e.target.value) } }));
        q('#mat-emissive')?.addEventListener('input', (e) => sm.updateEntity(id, { material: { emissive: e.target.value } }));
        q('#mat-emi-int')?.addEventListener('input', (e) => sm.updateEntity(id, { material: { emissiveIntensity: parseFloat(e.target.value) } }));
        q('#mat-map')?.addEventListener('change', (e) => sm.updateEntity(id, { material: { mapAssetId: e.target.value || null } }));
        q('#mat-normal')?.addEventListener('change', (e) => sm.updateEntity(id, { material: { normalMapAssetId: e.target.value || null } }));
        q('#mat-trans')?.addEventListener('change', (e) => sm.updateEntity(id, { material: { transparent: e.target.checked } }));
        q('#mat-wire')?.addEventListener('change', (e) => sm.updateEntity(id, { material: { wireframe: e.target.checked } }));
        // Refresh the live material preview for any edit inside the material section
        // (delegated so inputs, sliders, selects, and checkboxes are all covered).
        const matSection = q('#mat-preview')?.closest('.insp-section');
        const refreshPreview = () => this._updateMaterialPreview(id);
        matSection?.addEventListener('input', refreshPreview);
        matSection?.addEventListener('change', refreshPreview);
        // Preset chips & palette swatches are plain buttons: they fire neither
        // 'input' nor 'change', so apply the patch, sync the controls/active
        // rings, and refresh the preview explicitly.
        const applyMaterialPatch = (patch) => {
            sm.updateEntity(id, { material: patch });
            this._syncMaterialControls(id);
            this._updateMaterialPreview(id);
        };
        matSection?.querySelectorAll('.mat-preset').forEach((btn) => {
            btn.addEventListener('click', () => {
                const preset = MATERIAL_PRESETS[Number(btn.dataset.preset)];
                if (preset) applyMaterialPatch({ ...preset.params });
            });
        });
        matSection?.querySelectorAll('.mat-swatch').forEach((btn) => {
            btn.addEventListener('click', () => applyMaterialPatch({ color: btn.dataset.color }));
        });

        // Water surface appearance and buoyancy settings
        const updateWater = () => {
            const water = sm.getEntity(id)?.water;
            if (!water) return;
            const value = (selector, fallback) => {
                const number = Number(q(selector)?.value);
                return Number.isFinite(number) ? number : fallback;
            };
            sm.updateEntity(id, { water: {
                color: q('#water-color')?.value || water.color,
                opacity: value('#water-opacity', water.opacity),
                waveHeight: value('#water-wave-height', water.waveHeight),
                waveScale: value('#water-wave-scale', water.waveScale),
                waveSpeed: value('#water-wave-speed', water.waveSpeed),
                density: value('#water-density', water.density),
                buoyancy: value('#water-buoyancy', water.buoyancy),
                drag: value('#water-drag', water.drag)
            } });
        };
        ['#water-color','#water-opacity','#water-wave-height','#water-wave-scale','#water-wave-speed',
            '#water-density','#water-buoyancy','#water-drag'].forEach(selector => {
            q(selector)?.addEventListener('input', updateWater);
            q(selector)?.addEventListener('change', () => {
                updateWater();
                this.engine.recordUndoSnapshot('Edit Water');
            });
        });

        // Light
        q('#lgt-color')?.addEventListener('input', (e) => sm.updateEntity(id, { light: { color: e.target.value } }));
        q('#lgt-int')?.addEventListener('input', (e) => sm.updateEntity(id, { light: { intensity: parseFloat(e.target.value) } }));
        q('#lgt-dist')?.addEventListener('input', (e) => sm.updateEntity(id, { light: { distance: parseFloat(e.target.value) } }));
        q('#lgt-shadow')?.addEventListener('change', (e) => sm.updateEntity(id, { light: { castShadow: e.target.checked } }));

        // Camera
        q('#cam-fov')?.addEventListener('input', (e) => sm.updateEntity(id, { camera: { fov: parseFloat(e.target.value) } }));
        q('#cam-near')?.addEventListener('input', (e) => sm.updateEntity(id, { camera: { near: parseFloat(e.target.value) } }));
        q('#cam-far')?.addEventListener('input', (e) => sm.updateEntity(id, { camera: { far: parseFloat(e.target.value) } }));

        // Physics
        const readNumber = (selector, fallback) => {
            const value = Number(q(selector)?.value);
            return Number.isFinite(value) ? value : fallback;
        };
        const readVector = (prefix, fallback) => ['x', 'y', 'z'].map((axis, index) =>
            readNumber(`#phy-${prefix}-${axis}`, fallback[index]));
        const updatePhy = () => {
            const previous = sm.getEntity(id)?.physics;
            if (!previous) return;
            const shape = q('#phy-shape').value;
            sm.updateEntity(id, {
                physics: {
                    enabled: q('#phy-enabled').checked,
                    type: q('#phy-type').value,
                    mass: Math.max(0.1, readNumber('#phy-mass', previous.mass ?? 1)),
                    friction: Math.max(0, Math.min(1, readNumber('#phy-friction', previous.friction ?? 0.5))),
                    restitution: Math.max(0, Math.min(1, readNumber('#phy-rest', previous.restitution ?? 0.35))),
                    useGravity: q('#phy-gravity').checked,
                    collider: {
                        shape,
                        isTrigger: q('#phy-trigger').checked,
                        size: readVector('size', previous.collider?.size || [1, 1, 1]).map(value => Math.max(0.001, value)),
                        offset: readVector('offset', previous.collider?.offset || [0, 0, 0]),
                        radius: Math.max(0.001, readNumber('#phy-radius', previous.collider?.radius ?? 0.5)),
                        height: Math.max(0.001, readNumber('#phy-height', previous.collider?.height ?? 1.5))
                    }
                }
            });
        };
        ['#phy-enabled','#phy-type','#phy-shape','#phy-mass','#phy-friction','#phy-rest','#phy-gravity','#phy-trigger',
            '#phy-size-x','#phy-size-y','#phy-size-z','#phy-offset-x','#phy-offset-y','#phy-offset-z','#phy-radius','#phy-height'].forEach((selector) => {
            q(selector)?.addEventListener('change', updatePhy);
        });
        q('#phy-shape')?.addEventListener('change', () => {
            const shape = q('#phy-shape').value;
            const size = q('[data-collider-vector="size"]');
            const radius = q('[data-shape-field="radius"]');
            const height = q('[data-shape-field="height"]');
            if (size) size.hidden = shape !== 'box';
            if (radius) radius.hidden = shape === 'box';
            if (height) height.hidden = shape !== 'capsule';
        });

        // Audio
        const updateAud = () => sm.updateEntity(id, {
            audio: {
                enabled: q('#aud-enabled').checked,
                assetId: q('#aud-asset').value || null,
                volume: parseFloat(q('#aud-vol').value),
                loop: q('#aud-loop').checked,
                playOnStart: q('#aud-start').checked,
                spatial: q('#aud-spatial').checked
            }
        });
        ['#aud-enabled','#aud-asset','#aud-vol','#aud-loop','#aud-start','#aud-spatial'].forEach((s) => {
            q(s)?.addEventListener('change', updateAud);
        });

        // Scripts
        this.container.querySelectorAll('.script-open').forEach(button => {
            button.addEventListener('click', () => this.editor.openScript(button.dataset.sid));
        });
        q('#scr-attach-select')?.addEventListener('change', (e) => {
            const sid = e.target.value;
            if (!sid) return;
            const next = [...(entity.scripts || []), sid];
            sm.updateEntity(id, { scripts: next });
            this.render();
        });
        this.container.querySelectorAll('.btn-detach-scr').forEach((btn) => {
            btn.addEventListener('click', () => {
                const sid = btn.dataset.sid;
                const next = (entity.scripts || []).filter((x) => x !== sid);
                sm.updateEntity(id, { scripts: next });
                this.render();
            });
        });

        // Actions
        q('#insp-duplicate')?.addEventListener('click', () => this.editor.duplicateSelected());
        q('#insp-delete')?.addEventListener('click', () => this.editor.deleteSelected());
    }

    /**
     * Live Material Preview Sphere.
     * A single cached WebGLRenderer/scene/mesh is reparented into the current material
     * section on every re-render (reparenting a canvas preserves its GL context), then
     * rendered on demand — no extra animation loop. Never disposed per selection change.
     */
    _mountMaterialPreview(entity) {
        const host = this.container.querySelector('#mat-preview');
        if (!host || !entity?.material) return;
        if (!this._preview) this._createMaterialPreview(entity.material);
        const p = this._preview;
        updateThreeMaterial(p.mesh.material, entity.material, this.engine.sceneManager.textureResolver);
        host.appendChild(p.renderer.domElement);
        p.renderer.domElement.style.width = '100%';
        p.renderer.domElement.style.height = '100%';
        this._previewResizeObserver?.disconnect();
        this._previewResizeObserver = new ResizeObserver(() => this._renderPreview());
        this._previewResizeObserver.observe(host);
        this._renderPreview();
    }

    _createMaterialPreview(matData) {
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.setClearColor(0x000000, 0);

        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a241c, 1.0));
        const key = new THREE.DirectionalLight(0xffffff, 2.4);
        key.position.set(2.5, 3.2, 2.2);
        const fill = new THREE.DirectionalLight(0x9db8ff, 0.7);
        fill.position.set(-3, 0.8, -1.5);
        scene.add(key, fill);

        const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20);
        camera.position.set(0, 0.55, 3.0);
        camera.lookAt(0, 0, 0);

        const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.9, 48, 32),
            buildThreeMaterial(matData, this.engine.sceneManager.textureResolver)
        );
        scene.add(mesh);

        this._preview = { renderer, scene, camera, mesh, width: 0, height: 0 };
    }

    _renderPreview() {
        const p = this._preview;
        if (!p) return;
        const canvas = p.renderer.domElement;
        const host = canvas.parentElement;
        if (!host) return; // Parked (not currently mounted in the DOM).
        const width = Math.max(1, Math.floor(host.clientWidth));
        const height = Math.max(1, Math.floor(host.clientHeight));
        if (width !== p.width || height !== p.height) {
            p.width = width;
            p.height = height;
            p.renderer.setSize(width, height, false);
            p.camera.aspect = width / height;
            p.camera.updateProjectionMatrix();
        }
        p.renderer.render(p.scene, p.camera);
    }

    _updateMaterialPreview(entityId) {
        const p = this._preview;
        if (!p) return;
        const entity = this.engine.sceneManager.getEntity(entityId);
        if (!entity?.material) return;
        updateThreeMaterial(p.mesh.material, entity.material, this.engine.sceneManager.textureResolver);
        this._renderPreview();
    }

    dispose() {
        this._previewResizeObserver?.disconnect();
        this._previewResizeObserver = null;
        const p = this._preview;
        if (!p) return;
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        p.renderer.dispose();
        if (p.renderer.domElement.parentNode) {
            p.renderer.domElement.parentNode.removeChild(p.renderer.domElement);
        }
        this._preview = null;
    }
}
