/**
 * Renderer.js - WebGL2 Three.js renderer manager with real performance metrics.
 */

import * as THREE from '../../vendor/three/three.module.min.js';

export class Renderer {
    constructor(container) {
        this.container = container;
        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.05;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;

        if (container) {
            container.appendChild(this.renderer.domElement);
            this.resize();
        }

        this.fps = 0;
        this.frameTimeMs = 0;
        this._frameCount = 0;
        this._lastFpsTime = performance.now();
        this._lastFrameTime = performance.now();
    }

    get domElement() {
        return this.renderer.domElement;
    }

    resize() {
        if (!this.container) return;
        const width = Math.max(1, this.container.clientWidth);
        const height = Math.max(1, this.container.clientHeight);
        this.renderer.setSize(width, height, false);
        this.renderer.domElement.style.width = '100%';
        this.renderer.domElement.style.height = '100%';
    }

    render(scene, camera) {
        const now = performance.now();
        this.frameTimeMs = now - this._lastFrameTime;
        this._lastFrameTime = now;

        this.renderer.render(scene, camera);

        this._frameCount++;
        const elapsed = now - this._lastFpsTime;
        if (elapsed >= 500) {
            this.fps = Math.round((this._frameCount * 1000) / elapsed);
            this._frameCount = 0;
            this._lastFpsTime = now;
        }
    }

    setShadowsEnabled(enabled) {
        this.renderer.shadowMap.enabled = Boolean(enabled);
        this.renderer.shadowMap.needsUpdate = true;
    }

    setExposure(exposure) {
        this.renderer.toneMappingExposure = Math.max(0.1, Number(exposure) || 1.0);
    }

    getStats(objectCount = 0) {
        const info = this.renderer.info;
        const mem = typeof performance !== 'undefined' && performance.memory
            ? {
                usedJSHeapMB: +(performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1),
                totalJSHeapMB: +(performance.memory.totalJSHeapSize / (1024 * 1024)).toFixed(1)
            }
            : null;
        return {
            fps: this.fps,
            frameTimeMs: +this.frameTimeMs.toFixed(2),
            drawCalls: info.render.calls,
            triangles: info.render.triangles,
            geometries: info.memory.geometries,
            textures: info.memory.textures,
            objectCount,
            memory: mem
        };
    }

    dispose() {
        this.renderer.dispose();
        if (this.renderer.domElement.parentNode) {
            this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
        }
    }
}
