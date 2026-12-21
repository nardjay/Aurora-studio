export class FrameProfiler {
    constructor(capacity = 120) {
        this.capacity = capacity;
        this.samples = [];
        this.index = 0;
    }

    record(frameMs, updateMs, renderMs) {
        const sample = { frameMs, updateMs, renderMs };
        if (this.samples.length < this.capacity) this.samples.push(sample);
        else {
            this.samples[this.index] = sample;
            this.index = (this.index + 1) % this.capacity;
        }
    }

    snapshot() {
        if (!this.samples.length) return { frameMs: 0, updateMs: 0, renderMs: 0, p95: 0 };
        const n = this.samples.length;
        const sum = this.samples.reduce((a, s) => {
            a.frameMs += s.frameMs; a.updateMs += s.updateMs; a.renderMs += s.renderMs;
            return a;
        }, { frameMs: 0, updateMs: 0, renderMs: 0 });
        const sorted = this.samples.map(s => s.frameMs).sort((a, b) => a - b);
        return { frameMs: sum.frameMs / n, updateMs: sum.updateMs / n, renderMs: sum.renderMs / n,
            p95: sorted[Math.min(n - 1, Math.ceil(n * 0.95) - 1)] };
    }
}

