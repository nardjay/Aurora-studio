/**
 * AnimationPanel.js - Timeline scrubber and keyframe recorder for Position/Rotation/Scale.
 */

import { escapeHtml } from '../utils/Helpers.js';

export class AnimationPanel {
    constructor(container, engine, editor) {
        this.container = container;
        this.engine = engine;
        this.editor = editor;
        this.render();
    }

    render() {
        const anim = this.engine.animationManager;
        const clip = anim.getActiveClip();
        const selectedId = this.editor.selectedIds[this.editor.selectedIds.length - 1] || null;
        const selectedEntity = selectedId ? this.engine.sceneManager.getEntity(selectedId) : null;

        this.container.innerHTML = `
            <div class="anim-toolbar">
                <select id="anim-clip-select" class="mini-select">
                    ${anim.clips.length === 0 ? '<option value="">No Clips</option>' : anim.clips.map((c) => `
                        <option value="${escapeHtml(c.id)}" ${clip && c.id === clip.id ? 'selected' : ''}>${escapeHtml(c.name)} (${c.duration}s)</option>
                    `).join('')}
                </select>
                <button id="anim-new-clip" class="tb-btn">+ Clip</button>
                <button id="anim-play" class="tb-btn">${anim.playing ? '⏸ Pause' : '▶ Play'}</button>
                <button id="anim-stop" class="tb-btn">■ Stop</button>
                <label class="inline-check"><input id="anim-loop" type="checkbox" ${clip?.loop !== false ? 'checked' : ''} /> Loop</label>
                <span class="anim-sep"></span>
                <button id="anim-kf-pos" class="tb-btn" ${selectedEntity ? '' : 'disabled'}>+ Key Pos</button>
                <button id="anim-kf-rot" class="tb-btn" ${selectedEntity ? '' : 'disabled'}>+ Key Rot</button>
                <button id="anim-kf-scl" class="tb-btn" ${selectedEntity ? '' : 'disabled'}>+ Key Scale</button>
                <span class="anim-time">${anim.currentTime.toFixed(2)}s / ${(clip?.duration ?? 3).toFixed(2)}s</span>
            </div>
            <div class="anim-scrubber-wrap">
                <input id="anim-scrubber" type="range" min="0" max="${clip?.duration ?? 3}" step="0.02" value="${anim.currentTime}" />
            </div>
            <div class="anim-tracks">
                ${!clip || clip.tracks.length === 0
                    ? '<div class="muted-note">Select an object, move the scrubber, and click "+ Key Pos / Rot / Scale" to record keyframes.</div>'
                    : clip.tracks.map((t) => {
                        const ent = this.engine.sceneManager.getEntity(t.entityId);
                        return `<div class="anim-track-row">
                            <span class="track-label">${escapeHtml(ent?.name || t.entityId)}.${escapeHtml(t.property)}</span>
                            <div class="track-bar">
                                ${t.keyframes.map((k) => {
                                    const pct = Math.min(100, (k.time / Math.max(0.1, clip.duration)) * 100);
                                    return `<span class="kf-diamond" style="left:${pct}%" title="${k.time.toFixed(2)}s"></span>`;
                                }).join('')}
                            </div>
                        </div>`;
                    }).join('')}
            </div>
        `;

        const q = (s) => this.container.querySelector(s);

        q('#anim-clip-select')?.addEventListener('change', (e) => {
            anim.setActiveClip(e.target.value);
            this.render();
        });
        q('#anim-new-clip')?.addEventListener('click', () => {
            const name = prompt('Clip name:', `Clip ${anim.clips.length + 1}`);
            if (!name) return;
            anim.createClip(name.trim(), 3.0, true);
            this.render();
        });
        q('#anim-play')?.addEventListener('click', () => {
            if (anim.playing) anim.pause();
            else anim.play();
            this.render();
        });
        q('#anim-stop')?.addEventListener('click', () => {
            anim.stop();
            this.render();
        });
        q('#anim-loop')?.addEventListener('change', (e) => {
            if (clip) clip.loop = e.target.checked;
        });
        q('#anim-scrubber')?.addEventListener('input', (e) => {
            anim.seek(parseFloat(e.target.value));
            const label = this.container.querySelector('.anim-time');
            if (label) label.textContent = `${anim.currentTime.toFixed(2)}s / ${(clip?.duration ?? 3).toFixed(2)}s`;
        });

        const record = (prop) => {
            if (!selectedEntity) return;
            anim.recordKeyframe(selectedEntity.id, prop, anim.currentTime);
            this.editor.toast(`Recorded ${prop} keyframe @ ${anim.currentTime.toFixed(2)}s`);
            this.render();
        };
        q('#anim-kf-pos')?.addEventListener('click', () => record('position'));
        q('#anim-kf-rot')?.addEventListener('click', () => record('rotation'));
        q('#anim-kf-scl')?.addEventListener('click', () => record('scale'));
    }
}
