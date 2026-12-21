import { icon } from './Icons.js';

export class ProfilerPanel {
    constructor(editor) {
        this.editor = editor;
        this.samples = [];
        this.paused = false;
        this.element = document.createElement('section');
        this.element.className = 'profiler-panel';
        this.element.hidden = true;
        this.element.innerHTML = `
            <header><strong>Performance Profiler</strong><button class="icon-btn profile-close" title="Close profiler">${icon('close', 15)}</button></header>
            <canvas width="300" height="82" aria-label="Recent frame times"></canvas>
            <div class="profile-metrics"></div>
            <footer><button class="script-small-btn profile-pause">Pause capture</button><button class="script-small-btn profile-clear">Clear</button></footer>`;
        document.getElementById('viewport-container').append(this.element);
        this.element.querySelector('.profile-close').addEventListener('click', () => this.toggle(false));
        this.element.querySelector('.profile-pause').addEventListener('click', e => {
            this.paused = !this.paused;
            e.currentTarget.textContent = this.paused ? 'Resume capture' : 'Pause capture';
        });
        this.element.querySelector('.profile-clear').addEventListener('click', () => {
            this.samples = [];
            this.draw();
            this.element.querySelector('.profile-metrics').textContent = '';
        });
        editor.engine.events.on('stats:updated', stats => {
            if (this.element.hidden || this.paused) return;
            this.samples.push(stats.profile.frameMs);
            if (this.samples.length > 60) this.samples.shift();
            const p = stats.profile;
            const metrics = [
                ['FPS', stats.fps], ['Frame avg', p.frameMs.toFixed(2) + ' ms'],
                ['Frame p95', p.p95.toFixed(2) + ' ms'], ['Update / batch CPU', p.updateMs.toFixed(2) + ' ms'],
                ['Render submission CPU', p.renderMs.toFixed(2) + ' ms'],
                ['Draw calls', stats.drawCalls.toLocaleString()], ['Triangles', stats.triangles.toLocaleString()],
                ['Objects', stats.objectCount.toLocaleString()], ['Physics bodies', stats.physicsBodies.toLocaleString()],
                ['Broadphase checks', stats.broadphaseChecks.toLocaleString()], ['Script instances', stats.scriptInstances.toLocaleString()],
                ['Batched instances', stats.instances.toLocaleString()], ['Batches', stats.batches],
                ['Graphics quality', stats.graphicsQuality], ['JS heap', stats.memory ? stats.memory.usedJSHeapMB + ' MB' : 'Unavailable']
            ];
            this.element.querySelector('.profile-metrics').innerHTML = metrics.map(([label, value]) =>
                `<div><span>${label}</span><b>${value}</b></div>`).join('');
            this.draw();
        });
    }

    toggle(visible = this.element.hidden) {
        this.element.hidden = !visible;
        if (visible) { this.paused = false; this.element.querySelector('.profile-pause').textContent = 'Pause capture'; }
        this.editor.toolbar?.render();
    }

    draw() {
        const canvas = this.element.querySelector('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const w = canvas.width, h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = '#303b50';
        for (const y of [h / 3, 2 * h / 3, h - 1]) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
        if (!this.samples.length) return;
        const max = Math.max(33.3, ...this.samples);
        ctx.strokeStyle = '#72d9f6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        this.samples.forEach((value, i) => {
            const x = i * w / Math.max(1, this.samples.length - 1);
            const y = h - 3 - (value / max) * (h - 6);
            if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
    }
}

