/**
 * AudioManager.js - Web Audio API engine with spatial sound, gain, loop, and asset playback.
 */

export class AudioManager {
    constructor(logger = null) {
        this.logger = logger;
        this.ctx = null;
        this.masterGain = null;
        this.buffers = new Map(); // assetId -> AudioBuffer
        this.activeSources = new Map(); // instanceId -> { source, gain, panner, startedAt, pauseOffset, assetId, options }
        this._nextInstanceId = 1;
        this.muted = false;
    }

    _ensureContext() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) {
                this.logger?.warn('Web Audio API is not supported in this browser.');
                return null;
            }
            this.ctx = new AudioCtx();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this.muted ? 0 : 1;
            this.masterGain.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        return this.ctx;
    }

    async decodeAssetBuffer(assetId, arrayBuffer) {
        const ctx = this._ensureContext();
        if (!ctx) return null;
        try {
            const copy = arrayBuffer.slice(0);
            const buffer = await ctx.decodeAudioData(copy);
            this.buffers.set(assetId, buffer);
            return buffer;
        } catch (err) {
            this.logger?.error(`Failed to decode audio asset ${assetId}: ${err.message}`);
            return null;
        }
    }

    setBuffer(assetId, audioBuffer) {
        this.buffers.set(assetId, audioBuffer);
    }

    hasBuffer(assetId) {
        return this.buffers.has(assetId);
    }

    playAsset(assetId, options = {}) {
        const ctx = this._ensureContext();
        if (!ctx) return null;
        const buffer = this.buffers.get(assetId);
        if (!buffer) {
            this.logger?.warn(`Audio buffer not loaded for asset: ${assetId}`);
            return null;
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = Boolean(options.loop);

        const gainNode = ctx.createGain();
        gainNode.gain.value = Math.max(0, Math.min(2, Number(options.volume ?? 0.8)));

        let tail = gainNode;
        let panner = null;
        if (options.spatial && ctx.createPanner) {
            panner = ctx.createPanner();
            panner.panningModel = 'HRTF';
            panner.distanceModel = 'inverse';
            panner.refDistance = 2;
            panner.maxDistance = 40;
            const pos = options.position || { x: 0, y: 0, z: 0 };
            panner.positionX.value = pos.x;
            panner.positionY.value = pos.y;
            panner.positionZ.value = pos.z;
            source.connect(panner);
            panner.connect(gainNode);
        } else {
            source.connect(gainNode);
        }

        tail.connect(this.masterGain);

        const instanceId = `aud_${this._nextInstanceId++}`;
        const offset = Math.max(0, Number(options.offset ?? 0));
        source.start(0, offset);

        const record = {
            instanceId,
            assetId,
            source,
            gainNode,
            panner,
            options,
            startedAt: ctx.currentTime - offset
        };
        this.activeSources.set(instanceId, record);
        source.onended = () => {
            this.activeSources.delete(instanceId);
        };
        return instanceId;
    }

    playTone(frequency = 440, duration = 0.2, volume = 0.2, type = 'sine') {
        const ctx = this._ensureContext();
        if (!ctx) return null;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(Math.max(0.001, volume), ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start();
        osc.stop(ctx.currentTime + duration);
        return true;
    }

    stop(instanceId) {
        const rec = this.activeSources.get(instanceId);
        if (!rec) return;
        try {
            rec.source.stop();
        } catch {
            // Already stopped
        }
        this.activeSources.delete(instanceId);
    }

    stopAll() {
        for (const id of Array.from(this.activeSources.keys())) {
            this.stop(id);
        }
    }

    pauseAll() {
        if (this.ctx && this.ctx.state === 'running') {
            this.ctx.suspend().catch(() => {});
        }
    }

    resumeAll() {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    setMasterVolume(vol) {
        if (this.masterGain) {
            this.masterGain.gain.value = this.muted ? 0 : Math.max(0, Math.min(2, Number(vol) || 0));
        }
    }

    setMuted(muted) {
        this.muted = Boolean(muted);
        if (this.masterGain) {
            this.masterGain.gain.value = this.muted ? 0 : 1;
        }
    }

    updateListener(position) {
        if (!this.ctx || !this.ctx.listener) return;
        const listener = this.ctx.listener;
        if (listener.positionX) {
            listener.positionX.value = position.x;
            listener.positionY.value = position.y;
            listener.positionZ.value = position.z;
        }
    }

    dispose() {
        this.stopAll();
        this.buffers.clear();
        if (this.ctx) {
            this.ctx.close().catch(() => {});
            this.ctx = null;
        }
    }
}
