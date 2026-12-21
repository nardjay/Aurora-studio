/**
 * Toolbox.js - Bottom drawer tab with insertable built-in procedural models.
 * Every model is an assembly of primitive entities parented under one Group entity.
 */

import * as THREE from '../../vendor/three/three.module.min.js';
import { escapeHtml } from '../utils/Helpers.js';
import { icon } from './Icons.js';

/** Compact part descriptor: primitive type, name, transform, color, and material extras. */
function part(type, name, position, scale, color, extra = {}) {
    return { type, name, position, scale, color, ...extra };
}

const CATEGORY_LABELS = {
    all: 'All',
    favorites: 'Favorites',
    nature: 'Nature',
    structures: 'Structures',
    props: 'Props',
    gameplay: 'Gameplay'
};

const MODELS = [
    // --- Nature ---
    {
        id: 'tree', name: 'Tree', category: 'nature', icon: 'cone',
        parts: [
            part('cylinder', 'Trunk', [0, 1, 0], [0.5, 2, 0.5], '#6b4a2f', { roughness: 0.9 }),
            part('sphere', 'Canopy', [0, 2.6, 0], [2.4, 2, 2.4], '#3f9b4f'),
            part('sphere', 'Canopy Top', [0, 3.7, 0], [1.5, 1.3, 1.5], '#4bb35f')
        ]
    },
    {
        id: 'pine-tree', name: 'Pine Tree', category: 'nature', icon: 'cone',
        parts: [
            part('cylinder', 'Trunk', [0, 0.75, 0], [0.4, 1.5, 0.4], '#6b4a2f', { roughness: 0.9 }),
            part('cone', 'Lower Branches', [0, 1.9, 0], [2.2, 1.8, 2.2], '#2f7d43'),
            part('cone', 'Middle Branches', [0, 2.9, 0], [1.6, 1.5, 1.6], '#38904d'),
            part('cone', 'Top', [0, 3.8, 0], [1, 1.3, 1], '#41a358')
        ]
    },
    {
        id: 'rock', name: 'Rock', category: 'nature', icon: 'sphere',
        parts: [
            part('sphere', 'Boulder', [0, 0.55, 0], [2, 1.1, 1.7], '#7d838c', { roughness: 0.95, metalness: 0.05 }),
            part('sphere', 'Small Rock', [1.1, 0.3, 0.6], [1, 0.6, 0.9], '#8b919a', { roughness: 0.95 }),
            part('sphere', 'Pebble', [-1, 0.25, -0.5], [0.8, 0.5, 0.7], '#6f757d', { roughness: 0.95 })
        ]
    },
    {
        id: 'bush', name: 'Bush', category: 'nature', icon: 'sphere',
        parts: [
            part('sphere', 'Foliage', [0, 0.6, 0], [2, 1.2, 2], '#3d8f4a'),
            part('sphere', 'Foliage Right', [0.9, 0.45, 0.4], [1.2, 0.9, 1.2], '#4aa358'),
            part('sphere', 'Foliage Left', [-0.8, 0.4, -0.3], [1, 0.8, 1], '#357f41')
        ]
    },

    // --- Structures ---
    {
        id: 'house', name: 'House', category: 'structures', icon: 'cube',
        parts: [
            part('cube', 'Walls', [0, 1.25, 0], [4, 2.5, 3], '#d9c9a3', { roughness: 0.85 }),
            part('cone', 'Roof', [0, 3.5, 0], [5.4, 2, 4.4], '#a1503f', { roughness: 0.7 }),
            part('cube', 'Door', [0, 0.7, 1.51], [0.9, 1.4, 0.12], '#6b4326', { roughness: 0.8 }),
            part('cube', 'Window Left', [-1.2, 1.6, 1.51], [0.8, 0.8, 0.12], '#9fd8ef', { roughness: 0.15, metalness: 0.3 }),
            part('cube', 'Window Right', [1.2, 1.6, 1.51], [0.8, 0.8, 0.12], '#9fd8ef', { roughness: 0.15, metalness: 0.3 })
        ]
    },
    {
        id: 'stairs', name: 'Stairs', category: 'structures', icon: 'layers',
        parts: [
            part('cube', 'Step 1', [0, 0.2, 0], [2, 0.4, 0.9], '#a9aeb6', { roughness: 0.8 }),
            part('cube', 'Step 2', [0, 0.4, 0.9], [2, 0.8, 0.9], '#b7bcc4', { roughness: 0.8 }),
            part('cube', 'Step 3', [0, 0.6, 1.8], [2, 1.2, 0.9], '#a9aeb6', { roughness: 0.8 }),
            part('cube', 'Step 4', [0, 0.8, 2.7], [2, 1.6, 0.9], '#b7bcc4', { roughness: 0.8 }),
            part('cube', 'Step 5', [0, 1, 3.6], [2, 2, 0.9], '#a9aeb6', { roughness: 0.8 })
        ]
    },
    {
        id: 'ramp', name: 'Ramp', category: 'structures', icon: 'plane',
        parts: [
            part('cube', 'Slope', [0, 1.09, 0], [2, 0.3, 4.5], '#b7bcc4', { rotation: [25, 0, 0], roughness: 0.8 }),
            part('cube', 'Landing', [0, 1.85, -2.6], [2, 0.3, 1.2], '#a9aeb6', { roughness: 0.8 })
        ]
    },
    {
        id: 'pillar', name: 'Pillar', category: 'structures', icon: 'cylinder',
        parts: [
            part('cube', 'Base', [0, 0.15, 0], [1.4, 0.3, 1.4], '#c9ced6', { roughness: 0.6 }),
            part('cylinder', 'Shaft', [0, 2, 0], [0.9, 3.4, 0.9], '#e2e6ec', { roughness: 0.5 }),
            part('cube', 'Cap', [0, 3.85, 0], [1.4, 0.3, 1.4], '#c9ced6', { roughness: 0.6 })
        ]
    },
    {
        id: 'tower', name: 'Tower', category: 'structures', icon: 'cylinder',
        parts: [
            part('cylinder', 'Body', [0, 3.5, 0], [3, 7, 3], '#8f97a2', { roughness: 0.85 }),
            part('cube', 'Battlement Front', [0, 7.35, 1.4], [0.6, 0.7, 0.6], '#7d858f', { roughness: 0.85 }),
            part('cube', 'Battlement Back', [0, 7.35, -1.4], [0.6, 0.7, 0.6], '#7d858f', { roughness: 0.85 }),
            part('cube', 'Battlement Left', [-1.4, 7.35, 0], [0.6, 0.7, 0.6], '#7d858f', { roughness: 0.85 }),
            part('cube', 'Battlement Right', [1.4, 7.35, 0], [0.6, 0.7, 0.6], '#7d858f', { roughness: 0.85 }),
            part('cone', 'Roof', [0, 8, 0], [2.6, 2, 2.6], '#4f6fa8', { roughness: 0.6 })
        ]
    },

    // --- Props ---
    {
        id: 'crate', name: 'Crate', category: 'props', icon: 'cube',
        parts: [
            part('cube', 'Box', [0, 0.6, 0], [1.2, 1.2, 1.2], '#a9713a', { roughness: 0.85 }),
            part('cube', 'Band Lower', [0, 0.25, 0], [1.26, 0.15, 1.26], '#7d5227', { roughness: 0.85 }),
            part('cube', 'Band Upper', [0, 0.95, 0], [1.26, 0.15, 1.26], '#7d5227', { roughness: 0.85 })
        ]
    },
    {
        id: 'barrel', name: 'Barrel', category: 'props', icon: 'cylinder',
        parts: [
            part('cylinder', 'Body', [0, 0.75, 0], [1.1, 1.5, 1.1], '#8a5a34', { roughness: 0.8 }),
            part('torus', 'Band Lower', [0, 0.35, 0], [1.1, 1.1, 0.5], '#4d5057', { rotation: [90, 0, 0], metalness: 0.6, roughness: 0.4 }),
            part('torus', 'Band Upper', [0, 1.15, 0], [1.1, 1.1, 0.5], '#4d5057', { rotation: [90, 0, 0], metalness: 0.6, roughness: 0.4 }),
            part('cylinder', 'Lid', [0, 1.53, 0], [0.9, 0.1, 0.9], '#6f4526', { roughness: 0.8 })
        ]
    },
    {
        id: 'lamp', name: 'Lamp', category: 'props', icon: 'light',
        parts: [
            part('cylinder', 'Base', [0, 0.075, 0], [0.7, 0.15, 0.7], '#3a3d42', { metalness: 0.5, roughness: 0.4 }),
            part('cylinder', 'Post', [0, 1.6, 0], [0.14, 3, 0.14], '#3a3d42', { metalness: 0.5, roughness: 0.4 }),
            part('sphere', 'Bulb', [0, 3.35, 0], [0.7, 0.6, 0.7], '#ffd98a', { emissive: '#ffb84d', emissiveIntensity: 0.9, roughness: 0.3 }),
            part('cylinder', 'Cap', [0, 3.7, 0], [0.5, 0.12, 0.5], '#3a3d42', { metalness: 0.5, roughness: 0.4 })
        ]
    },
    {
        id: 'fence', name: 'Fence', category: 'props', icon: 'grid',
        parts: [
            part('cube', 'Post Left', [-2, 0.6, 0], [0.18, 1.2, 0.18], '#8a6136', { roughness: 0.9 }),
            part('cube', 'Post Middle', [0, 0.6, 0], [0.18, 1.2, 0.18], '#8a6136', { roughness: 0.9 }),
            part('cube', 'Post Right', [2, 0.6, 0], [0.18, 1.2, 0.18], '#8a6136', { roughness: 0.9 }),
            part('cube', 'Rail Top', [0, 0.9, 0], [4.4, 0.15, 0.1], '#a97a45', { roughness: 0.9 }),
            part('cube', 'Rail Bottom', [0, 0.45, 0], [4.4, 0.15, 0.1], '#a97a45', { roughness: 0.9 })
        ]
    },

    // --- Gameplay kits ---
    {
        id: 'robot', name: 'Robot', category: 'gameplay', icon: 'cube',
        description: 'A colorful low-poly bot assembled from editable primitive parts.',
        tags: ['character', 'sci-fi', 'bot'],
        parts: [
            part('cube', 'Torso', [0, 1.65, 0], [1.25, 1.15, 0.65], '#596b91', { metalness: 0.35, roughness: 0.45 }),
            part('sphere', 'Head', [0, 2.65, 0], [0.95, 0.85, 0.85], '#9caecb', { metalness: 0.25, roughness: 0.4 }),
            part('cube', 'Face Screen', [0, 2.65, 0.44], [0.64, 0.32, 0.08], '#44dcff', { emissive: '#069bc0', emissiveIntensity: 0.8, roughness: 0.2 }),
            part('cylinder', 'Antenna', [0, 3.25, 0], [0.09, 0.38, 0.09], '#e3b75b', { metalness: 0.6 }),
            part('sphere', 'Antenna Light', [0, 3.48, 0], [0.22, 0.22, 0.22], '#ff715b', { emissive: '#db3426', emissiveIntensity: 0.6 }),
            part('cylinder', 'Left Arm', [-0.83, 1.65, 0], [0.3, 1.05, 0.3], '#7385a8', { rotation: [0, 0, 16], metalness: 0.2 }),
            part('cylinder', 'Right Arm', [0.83, 1.65, 0], [0.3, 1.05, 0.3], '#7385a8', { rotation: [0, 0, -16], metalness: 0.2 }),
            part('cube', 'Left Foot', [-0.34, 0.55, 0.08], [0.42, 0.7, 0.5], '#36455f', { metalness: 0.25 }),
            part('cube', 'Right Foot', [0.34, 0.55, 0.08], [0.42, 0.7, 0.5], '#36455f', { metalness: 0.25 })
        ]
    },
    {
        id: 'portal', name: 'Energy Portal', category: 'gameplay', icon: 'sphere',
        description: 'A glowing sci-fi portal frame with a bright ring and threshold.',
        tags: ['sci-fi', 'teleport', 'glow'],
        parts: [
            part('cube', 'Left Frame', [-1.35, 1.55, 0], [0.28, 3.1, 0.35], '#39445f', { metalness: 0.55, roughness: 0.35 }),
            part('cube', 'Right Frame', [1.35, 1.55, 0], [0.28, 3.1, 0.35], '#39445f', { metalness: 0.55, roughness: 0.35 }),
            part('cube', 'Header', [0, 3.05, 0], [2.9, 0.3, 0.4], '#39445f', { metalness: 0.55, roughness: 0.35 }),
            part('torus', 'Energy Ring', [0, 1.62, 0.2], [1.12, 1.45, 0.18], '#67e8f9', { emissive: '#0e7490', emissiveIntensity: 1.2, metalness: 0.35, roughness: 0.2 }),
            part('cube', 'Threshold', [0, 0.08, 0], [2.9, 0.16, 0.75], '#6d7da4', { metalness: 0.45, roughness: 0.35 })
        ]
    },
    {
        id: 'hover-car', name: 'Hover Car', category: 'gameplay', icon: 'cube',
        description: 'A compact futuristic vehicle with emissive hover thrusters.',
        tags: ['vehicle', 'sci-fi', 'car'],
        parts: [
            part('cube', 'Chassis', [0, 0.72, 0], [3.2, 0.48, 1.65], '#5868a5', { metalness: 0.55, roughness: 0.32 }),
            part('cube', 'Cockpit', [0.1, 1.18, -0.1], [1.35, 0.55, 1.1], '#86d8ed', { metalness: 0.35, roughness: 0.2, emissive: '#1c718a', emissiveIntensity: 0.25 }),
            part('cone', 'Nose', [1.85, 0.78, 0], [0.65, 0.5, 1.25], '#8193d0', { rotation: [0, 0, -90], metalness: 0.45, roughness: 0.35 }),
            part('cylinder', 'Left Thruster', [-1.05, 0.28, -0.88], [0.42, 0.18, 0.42], '#5ce1e6', { emissive: '#07838a', emissiveIntensity: 0.8, metalness: 0.3 }),
            part('cylinder', 'Right Thruster', [-1.05, 0.28, 0.88], [0.42, 0.18, 0.42], '#5ce1e6', { emissive: '#07838a', emissiveIntensity: 0.8, metalness: 0.3 }),
            part('cube', 'Tail Light', [-1.62, 0.8, 0], [0.12, 0.16, 1.1], '#ff705f', { emissive: '#a92720', emissiveIntensity: 0.75 })
        ]
    }
];

// Read-only catalogue for UI integrations and lightweight content validation.
export const toolboxCatalog = Object.freeze(MODELS.map(model => Object.freeze({
    ...model,
    tags: Object.freeze([...(model.tags || [])]),
    parts: Object.freeze(model.parts.map(item => Object.freeze({ ...item })))
})));

export class Toolbox {
    constructor(container, engine, editor) {
        this.container = container;
        this.engine = engine;
        this.editor = editor;
        this.category = 'all';
        this.search = '';
        this.selectedModelId = MODELS[0]?.id || null;
        this.spawnCount = 0;
        try {
            this.favorites = new Set(JSON.parse(globalThis.localStorage?.getItem('aurora.toolbox.favorites') || '[]'));
        } catch { this.favorites = new Set(); }
        this.render();
    }

    _getFiltered() {
        const term = this.search.trim().toLowerCase();
        return MODELS.filter(model => {
            if (this.category === 'favorites' && !this.favorites.has(model.id)) return false;
            if (!['all', 'favorites'].includes(this.category) && model.category !== this.category) return false;
            if (!term) return true;
            const haystack = [model.name, model.description || '', CATEGORY_LABELS[model.category], ...(model.tags || [])]
                .join(' ').toLowerCase();
            return haystack.includes(term);
        });
    }

    render() {
        const chips = Object.entries(CATEGORY_LABELS).map(([category, label]) => {
            const count = category === 'all' ? MODELS.length : category === 'favorites'
                ? this.favorites.size : MODELS.filter(model => model.category === category).length;
            return `<button class="chip-btn ${this.category === category ? 'active' : ''}" data-cat="${category}" aria-pressed="${this.category === category}">${label}<span>${count}</span></button>`;
        }).join('');

        this.container.innerHTML = `
            <div class="toolbox-toolbar">
                <label class="toolbox-search">
                    ${icon('search', 14)}
                    <input class="toolbox-search-input" type="search" placeholder="Search prefabs, tags..." aria-label="Search toolbox prefabs" />
                    <kbd>Enter</kbd>
                </label>
                <div class="toolbox-results" aria-live="polite"></div>
            </div>
            <div class="toolbox-filters" role="tablist" aria-label="Toolbox categories">${chips}</div>
            <div class="toolbox-workspace">
                <div class="toolbox-grid" role="listbox" aria-label="Built-in models"></div>
                <aside class="toolbox-details" aria-live="polite"></aside>
            </div>
            <div class="toolbox-footer"><span>Built from editable primitive parts</span><span>Click a card to inspect · double-click to insert</span></div>
        `;

        const input = this.container.querySelector('.toolbox-search-input');
        input.value = this.search;
        input.addEventListener('input', () => {
            this.search = input.value;
            this._renderGrid();
        });
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                const model = this._getFiltered().find(item => item.id === this.selectedModelId) || this._getFiltered()[0];
                if (model) this._insert(model.id);
            } else if (event.key === 'Escape') {
                this.search = '';
                input.value = '';
                this._renderGrid();
            }
        });

        this.container.querySelectorAll('.chip-btn').forEach(chip => chip.addEventListener('click', () => {
            this.category = chip.dataset.cat;
            this.container.querySelectorAll('.chip-btn').forEach(button => {
                const active = button === chip;
                button.classList.toggle('active', active);
                button.setAttribute('aria-pressed', String(active));
            });
            this._renderGrid();
        }));
        this._renderGrid();
    }

    _renderGrid() {
        const grid = this.container.querySelector('.toolbox-grid');
        if (!grid) return;
        const models = this._getFiltered();
        if (!models.some(model => model.id === this.selectedModelId)) this.selectedModelId = models[0]?.id || null;
        this.container.querySelector('.toolbox-results').textContent = `${models.length} prefab${models.length === 1 ? '' : 's'}`;

        grid.innerHTML = models.length ? models.map(model => `
            <article class="toolbox-card ${model.id === this.selectedModelId ? 'selected' : ''}" data-model="${model.id}"
                role="option" aria-selected="${model.id === this.selectedModelId}" tabindex="0" title="Click to inspect ${escapeHtml(model.name)}">
                <button class="toolbox-card-main" type="button" data-select-model="${model.id}">
                    <span class="toolbox-card-icon">${icon(model.icon, 20)}</span>
                    <span class="toolbox-card-meta">
                        <span class="toolbox-card-name">${escapeHtml(model.name)}</span>
                        <span class="toolbox-card-sub">${CATEGORY_LABELS[model.category]} · ${model.parts.length} parts</span>
                    </span>
                </button>
                <button class="toolbox-favorite ${this.favorites.has(model.id) ? 'active' : ''}" type="button"
                    data-favorite="${model.id}" aria-label="${this.favorites.has(model.id) ? 'Remove from' : 'Add to'} favorites" aria-pressed="${this.favorites.has(model.id)}">
                    ${this.favorites.has(model.id) ? '★' : '☆'}
                </button>
            </article>
        `).join('') : `
            <div class="toolbox-empty">
                ${icon('search', 22)}
                <strong>${this.category === 'favorites' && !this.search ? 'No favorites yet' : 'No prefabs found'}</strong>
                <span>${this.category === 'favorites' && !this.search ? 'Tap the star on a model to save it here.' : 'Try another search term or category.'}</span>
            </div>`;

        grid.querySelectorAll('.toolbox-card').forEach(card => {
            const select = () => this._selectModel(card.dataset.model);
            card.addEventListener('click', event => {
                if (event.target.closest('[data-favorite]')) return;
                select();
            });
            card.addEventListener('dblclick', () => this._insert(card.dataset.model));
            card.addEventListener('keydown', event => {
                if (event.target.closest('button')) return;
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(); }
            });
        });
        grid.querySelectorAll('[data-select-model]').forEach(button => button.addEventListener('click', () => this._selectModel(button.dataset.selectModel)));
        grid.querySelectorAll('[data-favorite]').forEach(button => button.addEventListener('click', event => {
            event.stopPropagation();
            const id = button.dataset.favorite;
            if (this.favorites.has(id)) this.favorites.delete(id);
            else this.favorites.add(id);
            try { globalThis.localStorage?.setItem('aurora.toolbox.favorites', JSON.stringify([...this.favorites])); } catch {}
            this._renderGrid();
        }));
        this._renderDetails();
    }

    _selectModel(id) {
        this.selectedModelId = id;
        this._renderGrid();
    }

    _renderDetails() {
        const details = this.container.querySelector('.toolbox-details');
        if (!details) return;
        const model = MODELS.find(item => item.id === this.selectedModelId);
        if (!model) {
            details.innerHTML = `<div class="toolbox-detail-empty">Select a prefab to see its details.</div>`;
            return;
        }
        const types = [...new Set(model.parts.map(partData => partData.type))];
        details.innerHTML = `
            <div class="toolbox-preview-art"><span class="toolbox-preview-glow"></span>${icon(model.icon, 40)}</div>
            <div class="toolbox-detail-category">${CATEGORY_LABELS[model.category]}</div>
            <h3>${escapeHtml(model.name)}</h3>
            <p class="toolbox-description">${escapeHtml(model.description || `Editable ${CATEGORY_LABELS[model.category].toLowerCase()} prefab assembled from primitive parts.`)}</p>
            <div class="toolbox-detail-stats"><span><b>${model.parts.length}</b> parts</span><span><b>${types.length}</b> shape types</span></div>
            <div class="toolbox-tags">${(model.tags || types).map(tag => `<span>${escapeHtml(tag)}</span>`).join('')}</div>
            <button class="btn-primary toolbox-insert" type="button" ${this.engine.runtime.state !== 'stopped' ? 'disabled' : ''}>
                ${icon('plus', 15)} Insert into scene <kbd>Enter</kbd>
            </button>
            <small class="toolbox-detail-note">The inserted model stays grouped; every part can be edited in Explorer.</small>
        `;
        details.querySelector('.toolbox-insert').addEventListener('click', () => this._insert(model.id));
    }

    _insert(modelId) {
        const model = MODELS.find(item => item.id === modelId);
        if (!model) return;
        if (this.engine.runtime.state !== 'stopped') {
            this.editor.toast('Stop the scene before inserting toolbox models.', 'warn');
            return;
        }

        const sm = this.engine.sceneManager;
        const selectedId = this.editor.selectedIds.at(-1) || null;
        const selected = selectedId ? sm.getEntity(selectedId) : null;
        const containerTypes = new Set(['empty', 'group', 'modelGroup', 'folder', 'model']);
        const parentId = selected && containerTypes.has(selected.type) ? selected.id : null;
        const selectedObject = selectedId ? sm.getObject3D(selectedId) : null;
        const origin = this.engine.editorCamera.controls.target.clone();
        if (selectedObject) selectedObject.getWorldPosition(origin);

        // First prefab lands at the focus point; later inserts fan out on a small grid.
        const index = this.spawnCount++;
        const offsetX = index === 0 ? 0 : ((index - 1) % 3 - 1) * 4;
        const offsetZ = index === 0 ? 0 : (Math.floor((index - 1) / 3) + 1) * 4;
        const position = parentId ? [offsetX, 0, offsetZ] : [origin.x + offsetX, 0, origin.z + offsetZ];
        const root = sm.createEntity('modelGroup', { name: model.name, parentId, position });
        for (const partData of model.parts) {
            sm.createEntity(partData.type, {
                name: partData.name,
                parentId: root.id,
                position: partData.position,
                rotation: partData.rotation || [0, 0, 0],
                scale: partData.scale,
                material: {
                    color: partData.color,
                    roughness: partData.roughness ?? 0.6,
                    metalness: partData.metalness ?? 0.1,
                    ...(partData.emissive ? { emissive: partData.emissive, emissiveIntensity: partData.emissiveIntensity ?? 1 } : {})
                }
            });
        }

        this.editor.selectEntity(root.id);
        this.editor.hierarchy.setExpanded(root.id, true);
        this.engine.recordUndoSnapshot(`Insert ${model.name}`);
        this.editor.toast(`Inserted ${model.name}`);
    }
}
