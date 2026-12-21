import { RuntimeBatcher } from '../rendering/RuntimeBatcher.js?v=static-batch1';
import { FrameProfiler } from '../rendering/FrameProfiler.js';
/**
 * Engine.js - Core engine orchestrator tying together rendering, physics, audio, scripting, storage, and runtime.
 */

import * as THREE from '../../vendor/three/three.module.min.js';
import { EventSystem } from './EventSystem.js';
import { ResourceManager } from './ResourceManager.js?v=shared-materials1';
import { UndoManager } from './UndoManager.js';
import { SceneManager } from './SceneManager.js?v=dirty-properties1';
import { ProjectManager } from './ProjectManager.js?v=heavy-scale1';
import { Renderer } from '../rendering/Renderer.js?v=graphics-quality1';
import { EditorCamera } from '../rendering/Camera.js?v=nav26';
import { LightingSystem } from '../rendering/Lighting.js?v=lighting10';
import { PhysicsWorld } from '../physics/PhysicsWorld.js?v=heavy-physics1';
import { ScriptManager } from '../scripting/ScriptManager.js?v=script-templates1';
import { AnimationManager } from '../animation/AnimationManager.js';
import { AudioManager } from '../audio/AudioManager.js';
import { InputManager } from '../runtime/InputManager.js?v=input-target-fix1';
import { GameRuntime } from '../runtime/GameRuntime.js?v=water-runtime1';
import { ProjectStorage } from '../storage/ProjectStorage.js?v=toolbox27';
import { ExportManager } from '../storage/ExportManager.js?v=standalone-quality1';
import { logger } from '../utils/Logger.js';

export class Engine {
    constructor(viewportContainer) {
        this.logger = logger;
        this.events = new EventSystem();
        this.resources = new ResourceManager();
        this.undo = new UndoManager(50);

        this.scene = new THREE.Scene();
        this.renderer = new Renderer(viewportContainer);
        this.editorCamera = new EditorCamera(
            this.renderer.domElement,
            viewportContainer.clientWidth || 800,
            viewportContainer.clientHeight || 600
        );
        this.lighting = new LightingSystem(this.scene, this.renderer.renderer);
        this.lighting.setupEnvironment();

        this.sceneManager = new SceneManager(this.scene, this.resources, this.events, this.logger);
        this.physics = new PhysicsWorld();
        this.scriptManager = new ScriptManager(this.logger);
        this.animationManager = new AnimationManager(this.sceneManager);
        this.audio = new AudioManager(this.logger);
        this.input = new InputManager(window);
        this.storage = new ProjectStorage(this.logger);
        this.projectManager = new ProjectManager(
            this.storage,
            this.sceneManager,
            this.scriptManager,
            this.animationManager,
            this.events,
            this.logger
        );
        this.exportManager = new ExportManager(this);
        this.runtime = new GameRuntime(this);
        this.batcher = new RuntimeBatcher(this.scene, this.sceneManager, this.events, this.animationManager);
        this.profiler = new FrameProfiler();

        // Bind asset resolvers
        this.sceneManager.setAssetResolvers({
            assetLoader: async (assetId) => this.projectManager.getAsset(assetId),
            textureResolver: async (assetId, isColor = true) => {
                const asset = this.projectManager.getAsset(assetId);
                if (!asset || !asset.data) return null;
                const url = this.resources.createObjectUrl(asset.id, asset.data, asset.mimeType || 'image/png');
                return this.resources.loadTextureFromUrl(asset.id, url, isColor);
            }
        });

        this.events.on('model:loaded', ({ entityId, root, animations }) => {
            if (animations && animations.length > 0) {
                this.animationManager.registerModelAnimations(entityId, root, animations);
            }
        });

        this.events.on('scene:loaded', (sceneData) => {
            if (sceneData?.settings) {
                this.lighting.setSkyColor(sceneData.settings.skyColor || '#1a202c');
                this.lighting.setAmbientIntensity(sceneData.settings.ambientIntensity ?? 0.35);
                this.lighting.setAmbientColor(sceneData.settings.ambientColor || '#dce6ff');
                this.lighting.setSkyFill(sceneData.settings.skyFill ?? 0.4);
                this.lighting.setEnvironmentEnabled(sceneData.settings.environmentEnabled !== false);
                this.renderer.setShadowsEnabled(sceneData.settings.shadowsEnabled !== false);
                this.renderer.setGraphicsQuality(sceneData.settings.graphicsQuality || 'high', this.scene);
            }
        });

        this._rafId = null;
        this._lastTime = performance.now();
        this._running = false;
        this._statsTimer = 0;
    }

    async init() {
        await this.projectManager.initialize();
        this.recordUndoSnapshot('Initial Scene');
        this.startLoop();
        this.logger.info('Aurora 3D Engine initialized.');
    }

    recordUndoSnapshot(label = 'Edit') {
        if (this.runtime.state !== 'stopped') return;
        const snapshot = {
            scene: this.sceneManager.serialize(),
            animations: this.animationManager.serialize()
        };
        this.undo.pushState(label, JSON.stringify(snapshot));
        this.events.emit('undo:changed');
    }

    _restoreUndoSnapshot(serialized) {
        const snapshot = JSON.parse(serialized);
        // Accept scene-only snapshots written by older sessions.
        if (snapshot && snapshot.scene) {
            this.sceneManager.loadSceneData(snapshot.scene);
            if (snapshot.animations) this.animationManager.load(snapshot.animations);
        } else {
            this.sceneManager.loadSceneData(snapshot);
        }
    }

    performUndo() {
        if (this.runtime.state !== 'stopped') return;
        const entry = this.undo.undo();
        if (!entry) return;
        this._restoreUndoSnapshot(entry.snapshot);
        this.events.emit('undo:changed');
        this.logger.info(`Undo: ${entry.label}`);
    }

    performRedo() {
        if (this.runtime.state !== 'stopped') return;
        const entry = this.undo.redo();
        if (!entry) return;
        this._restoreUndoSnapshot(entry.snapshot);
        this.events.emit('undo:changed');
        this.logger.info(`Redo: ${entry.label}`);
    }

    resize() {
        const container = this.renderer.container;
        if (!container) return;
        this.renderer.resize();
        this.editorCamera.resize(container.clientWidth, container.clientHeight);
    }

    startLoop() {
        if (this._running) return;
        this._running = true;
        this._lastTime = performance.now();
        const tick = (now) => {
            if (!this._running) return;
            this._rafId = requestAnimationFrame(tick);
            const frameMs = Math.max(0, now - this._lastTime);
            const updateStart = performance.now();
            const dt = Math.min(0.05, Math.max(0.001, frameMs / 1000));
            this._lastTime = now;
            this.sceneManager.updateWater(dt);

            if (this.runtime.isPlaying) {
                this.runtime.update(dt);
                this.audio.updateListener(this.editorCamera.active.position);
            } else {
                // Paused runtime must keep its animation state frozen.
                if (this.runtime.state === 'stopped') this.animationManager.update(dt);
                this.editorCamera.update(dt);
            }

            if (this.runtime.state === 'stopped' && this.editor?.viewport) {
                for (const helper of this.editor.viewport.selectionBoxes.children) helper.update();
            }
            this.batcher.update(now, this.runtime.state, this.editorCamera.active);
            const renderStart = performance.now();
            this.renderer.render(this.scene, this.editorCamera.active);
            this.profiler.record(frameMs, renderStart - updateStart, performance.now() - renderStart);

            this._statsTimer += dt;
            if (this._statsTimer >= 0.35) {
                this._statsTimer = 0;
                this.events.emit('stats:updated', {
                    ...this.renderer.getStats(this.sceneManager.entities.size),
                    ...this.batcher.getStats(),
                    physicsBodies: this.physics.bodies.size,
                    broadphaseChecks: this.physics.lastBroadphaseChecks,
                    scriptInstances: this.scriptManager.instances.length,
                    waterSurfaces: this.physics.waterSurfaces.length,
                    profile: this.profiler.snapshot()
                });
            }
        };
        this._rafId = requestAnimationFrame(tick);
    }

    stopLoop() {
        this._running = false;
        if (this._rafId !== null) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
    }

    dispose() {
        this.stopLoop();
        this.runtime.stop();
        this.batcher.clear();
        this.input.dispose();
        this.audio.dispose();
        this.editorCamera.dispose();
        this.lighting.dispose();
        this.resources.disposeAll();
        this.renderer.dispose();
    }
}
