/**
 * MaterialPresets.js - Roblox-style material preset chips and BrickColor-inspired
 * swatch palette for the Inspector's Material (PBR) section.
 *
 * Preset `params` are partial material objects merged into the entity's material
 * via sceneManager.updateEntity(id, { material: params }). Every preset carries
 * the full set of compared fields (color/metalness/roughness/opacity/transparent/
 * emissive/emissiveIntensity) so the active-chip highlight matches exactly right
 * after a preset is applied.
 */

export const MATERIAL_PRESETS = [
    {
        name: 'Plastic',
        params: { color: '#6e8efb', metalness: 0.1, roughness: 0.35, opacity: 1, transparent: false, emissive: '#000000', emissiveIntensity: 0 }
    },
    {
        name: 'Matte',
        params: { color: '#9aa5b8', metalness: 0, roughness: 0.95, opacity: 1, transparent: false, emissive: '#000000', emissiveIntensity: 0 }
    },
    {
        name: 'Metal',
        params: { color: '#c9d2dd', metalness: 1, roughness: 0.25, opacity: 1, transparent: false, emissive: '#000000', emissiveIntensity: 0 }
    },
    {
        name: 'Gold',
        params: { color: '#ffd700', metalness: 1, roughness: 0.3, opacity: 1, transparent: false, emissive: '#000000', emissiveIntensity: 0 }
    },
    {
        name: 'Wood',
        params: { color: '#8a5a2b', metalness: 0, roughness: 0.8, opacity: 1, transparent: false, emissive: '#000000', emissiveIntensity: 0 }
    },
    {
        name: 'Neon',
        params: { color: '#39ff88', metalness: 0, roughness: 0.4, opacity: 1, transparent: false, emissive: '#39ff88', emissiveIntensity: 2 }
    },
    {
        name: 'Glass',
        params: { color: '#bfe6ff', metalness: 0, roughness: 0.05, opacity: 0.3, transparent: true, emissive: '#000000', emissiveIntensity: 0 }
    },
    {
        name: 'Grass',
        params: { color: '#4c9a2a', metalness: 0, roughness: 0.9, opacity: 1, transparent: false, emissive: '#000000', emissiveIntensity: 0 }
    },
    {
        name: 'Ice',
        params: { color: '#cdeffd', metalness: 0, roughness: 0.1, opacity: 0.75, transparent: true, emissive: '#000000', emissiveIntensity: 0 }
    },
    {
        name: 'Stone',
        params: { color: '#7d7f86', metalness: 0, roughness: 0.85, opacity: 1, transparent: false, emissive: '#000000', emissiveIntensity: 0 }
    },
    {
        name: 'Rubber',
        params: { color: '#2b2b2f', metalness: 0, roughness: 0.6, opacity: 1, transparent: false, emissive: '#000000', emissiveIntensity: 0 }
    }
];

/** BrickColor-inspired swatch grid: reds, oranges, yellows, greens, cyans,
 *  blues, purples, pinks, earth tones, then neutrals white -> black. */
export const COLOR_PALETTE = [
    '#c4281c', '#e2622d', '#f4d03f', '#ffe14d', '#4c9a2a', '#7cb342',
    '#0f9b8e', '#12a5e8', '#0d69ac', '#3d5aad', '#7048b6', '#b03ca8',
    '#e25ca8', '#f7a8c4', '#a05a2c', '#d2b48c', '#6f4518',
    '#ffffff', '#e6e9ed', '#c8ccd0', '#9aa5b8', '#5c6470', '#2b2f36', '#131313'
];
