export const defaultIconColors = {
    part: '#83baff', model: '#bd9aff', light: '#ffd477', script: '#67dfba',
    service: '#8ed4ec', camera: '#ff9dba', asset: '#f2a978', ui: '#a9adff'
};

export const iconColorLabels = {
    part: 'Parts', model: 'Models and folders', light: 'Lights', script: 'Scripts',
    service: 'Services', camera: 'Cameras', asset: 'Assets and audio', ui: 'UI'
};

export function iconColorKind(glyph) {
    if (['cube','sphere','cylinder','plane','cone','torus','capsule'].includes(glyph)) return 'part';
    if (['modelGroup','group','layers'].includes(glyph)) return 'model';
    if (glyph === 'light') return 'light';
    if (glyph === 'code') return 'script';
    if (glyph === 'camera') return 'camera';
    if (['image','audio','folder'].includes(glyph)) return 'asset';
    return 'service';
}

export function applyIconColors(shell, colors = {}) {
    for (const [key, fallback] of Object.entries(defaultIconColors)) {
        const value = colors[key];
        shell.style.setProperty('--explorer-' + key, /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback);
    }
}

