/**
 * Toolbox.js - Bottom drawer tab with insertable built-in procedural models.
 * Every model is an assembly of primitive entities parented under one Group entity.
 */

import { escapeHtml } from '../utils/Helpers.js';
import { icon } from './Icons.js';

/** Compact part descriptor: primitive type, name, transform, color, and material extras. */
function part(type, name, position, scale, color, extra = {}) {
    return { type, name, position, scale, color, ...extra };
}

const CATEGORY_LABELS = {
    all: 'All',
    nature: 'Nature',
    structures: 'Structures',
    props: 'Props'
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
    }
];

export class Toolbox {
    constructor(container, engine, editor) {
        this.container = container;
        this.engine = engine;
        this.editor = editor;
        this.category = 'all';
        this.search = '';
        this.spawnCount = 0;
        this.render();
    }

    /** Models visible under the current category + search filters. */
    _getFiltered() {
        const term = this.search.trim().toLowerCase();
        return MODELS.filter((m) => {
            if (this.category !== 'all' && m.category !== this.category) return false;
            if (!term) return true;
            return m.name.toLowerCase().includes(term) || CATEGORY_LABELS[m.category].toLowerCase().includes(term);
        });
    }

    render() {
        const chips = Object.keys(CATEGORY_LABELS).map((cat) => `
            <button class="chip-btn ${this.category === cat ? 'active' : ''}" data-cat="${cat}">${CATEGORY_LABELS[cat]}</button>
        `).join('');

        this.container.innerHTML = `
            <div class="toolbox-toolbar">
                <div class="toolbox-search">
                    ${icon('search', 14)}
                    <input class="toolbox-search-input" type="search" placeholder="Search models..." aria-label="Search toolbox models" />
                </div>
                <div class="toolbox-filters">${chips}</div>
            </div>
            <div class="toolbox-grid"></div>
        `;

        const input = this.container.querySelector('.toolbox-search-input');
        input.value = this.search;
        input.addEventListener('input', () => {
            this.search = input.value;
            this._renderGrid();
        });

        this.container.querySelectorAll('.chip-btn').forEach((chip) => {
            chip.addEventListener('click', () => {
                this.category = chip.dataset.cat;
                this.container.querySelectorAll('.chip-btn').forEach((c) => c.classList.toggle('active', c === chip));
                this._renderGrid();
            });
        });

        this._renderGrid();
    }

    /** Re-render only the grid so the search input keeps focus. */
    _renderGrid() {
        const grid = this.container.querySelector('.toolbox-grid');
        if (!grid) return;
        const models = this._getFiltered();

        grid.innerHTML = models.length ? models.map((m) => `
            <button class="toolbox-card" data-model="${m.id}" title="Insert ${escapeHtml(m.name)} into the scene">
                <span class="toolbox-card-icon">${icon(m.icon, 18)}</span>
                <span class="toolbox-card-meta">
                    <span class="toolbox-card-name">${escapeHtml(m.name)}</span>
                    <span class="toolbox-card-sub">${CATEGORY_LABELS[m.category]} &bull; ${m.parts.length} parts</span>
                </span>
                <span class="toolbox-card-add">${icon('plus', 14)}</span>
            </button>
        `).join('') : `
            <div class="toolbox-empty">
                ${icon('search', 22)}
                <strong>No models found</strong>
                <span>Try another search term or category.</span>
            </div>`;

        grid.querySelectorAll('.toolbox-card').forEach((card) => {
            card.addEventListener('click', () => this._insert(card.dataset.model));
        });
    }

    /**
     * Build a model as one Group entity with all primitives parented under it.
     * Inserts into the current selection when there is one, otherwise at scene root.
     */
    _insert(modelId) {
        const model = MODELS.find((m) => m.id === modelId);
        if (!model) return;
        if (this.engine.runtime.state !== 'stopped') {
            this.editor.toast('Stop the scene before inserting toolbox models.', 'warn');
            return;
        }

        const sm = this.engine.sceneManager;
        const parentId = this.editor.selectedIds.at(-1) || null;

        // Spread repeated inserts on a small grid so models never stack.
        const index = this.spawnCount++;
        const position = [(index % 4) * 4, 0, Math.floor(index / 4) * 4];

        const root = sm.createEntity('modelGroup', { name: model.name, parentId, position });
        for (const p of model.parts) {
            sm.createEntity(p.type, {
                name: p.name,
                parentId: root.id,
                position: p.position,
                rotation: p.rotation || [0, 0, 0],
                scale: p.scale,
                material: {
                    color: p.color,
                    roughness: p.roughness ?? 0.6,
                    metalness: p.metalness ?? 0.1,
                    ...(p.emissive ? { emissive: p.emissive, emissiveIntensity: p.emissiveIntensity ?? 1 } : {})
                }
            });
        }

        this.editor.selectEntity(root.id);
        this.editor.hierarchy.setExpanded(root.id, true);
        this.engine.recordUndoSnapshot(`Insert ${model.name}`);
        this.editor.toast(`Inserted ${model.name}`);
    }
}
