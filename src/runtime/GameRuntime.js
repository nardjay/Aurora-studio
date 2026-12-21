import { PlayCameraController } from './PlayCameraController.js';
/**
 * GameRuntime.js - Controls Play / Pause / Resume / Stop / Restart lifecycle
 * and cleanly restores the editor scene state when stopped.
 */

export class GameRuntime {
    constructor(engine) {
        this.engine = engine;
        this.state = 'stopped'; // 'stopped' | 'playing' | 'paused'
        this.elapsedTime = 0;
        this._editorSnapshot = null;
        this._collisionUnsub = null;
        this.followTarget = null;
        this._cameraSnapshot = null;
        this.playCamera = engine.editorCamera?.domElement
            ? new PlayCameraController(engine.editorCamera, engine.sceneManager, () => this.followTarget)
            : null;
    }

    get isPlaying() {
        return this.state === 'playing';
    }

    get isPaused() {
        return this.state === 'paused';
    }

    async play() {
        if (this.state === 'playing') return;
        if (this.state === 'paused') {
            this.resume();
            return;
        }

        // Snapshot editor scene before entering runtime
        this._editorSnapshot = JSON.stringify(this.engine.sceneManager.serialize());
        this.elapsedTime = 0;
        const camera = this.engine.editorCamera;
        if (camera) this._cameraSnapshot = {
            position: camera.active.position.clone(), target: camera.controls.target.clone()
        };
        this.followTarget = null;
        this.state = 'playing';

        try {
            // Reset physics world and populate from active scene entities
            this.engine.physics.clear();
            this.engine.physics.gravity = {
                x: 0,
                y: Number(this.engine.sceneManager.settings.gravity ?? -9.81),
                z: 0
            };

            const entities = this.engine.sceneManager.getAllEntities();
            for (const entity of entities) {
                if (entity.physics?.enabled) {
                    const obj = this.engine.sceneManager.getObject3D(entity.id);
                    const col = entity.physics.collider || {};
                    this.engine.physics.addBody(
                        entity.id,
                        {
                            type: entity.physics.type || 'dynamic',
                            mass: Number(entity.physics.mass ?? 1),
                            useGravity: entity.physics.useGravity !== false,
                            friction: Number(entity.physics.friction ?? 0.5),
                            restitution: Number(entity.physics.restitution ?? 0.35)
                        },
                        {
                            shape: col.shape || 'box',
                            isTrigger: Boolean(col.isTrigger),
                            offset: {
                                x: col.offset?.[0] ?? 0,
                                y: col.offset?.[1] ?? 0,
                                z: col.offset?.[2] ?? 0
                            },
                            size: {
                                x: col.size?.[0] ?? 1,
                                y: col.size?.[1] ?? 1,
                                z: col.size?.[2] ?? 1
                            },
                            radius: Number(col.radius ?? 0.5),
                            height: Number(col.height ?? 1.5)
                        },
                        obj
                    );
                }

                // Auto-play audio sources configured with playOnStart
                if (entity.audio?.enabled && entity.audio.playOnStart && entity.audio.assetId) {
                    this.engine.audio.playAsset(entity.audio.assetId, {
                        volume: entity.audio.volume ?? 0.8,
                        loop: Boolean(entity.audio.loop),
                        spatial: Boolean(entity.audio.spatial),
                        position: { x: entity.position[0], y: entity.position[1], z: entity.position[2] }
                    });
                }
            }

            this.engine.physics.setWaterSurfaces?.(entities
                .filter(entity => entity.type === 'water' && entity.water)
                .map(entity => ({
                    id: entity.id,
                    object3D: this.engine.sceneManager.getObject3D(entity.id),
                    water: entity.water
                })));

            if (this._collisionUnsub) this._collisionUnsub();
            this._collisionUnsub = this.engine.physics.onCollision((event) => {
                this.engine.scriptManager.dispatchCollision(event);
            });

            this.engine.input.setActive(true);
            this.engine.animationManager.play();

            await this.engine.scriptManager.startAll(entities, {
                engine: this.engine,
                runtime: this,
                input: this.engine.input,
                audio: this.engine.audio,
                physics: this.engine.physics
            });

            this.engine.events.emit('runtime:state', this.state);
            this.engine.logger.info('Game runtime started.');
        } catch (error) {
            this.engine.logger?.error(`Game runtime failed to start: ${error.message}`, error);
            try {
                this.stop();
            } catch (cleanupError) {
                this.engine.logger?.error(`Game runtime rollback also failed: ${cleanupError.message}`, cleanupError);
            }
            throw error;
        }
    }

    pause() {
        if (this.state !== 'playing') return;
        try {
            this.engine.audio.pauseAll();
            this.engine.input.setActive(false);
            this.playCamera?.stop();
            this.state = 'paused';
            this.engine.events.emit('runtime:state', this.state);
            this.engine.logger.info('Game runtime paused.');
        } catch (error) {
            this.state = 'playing';
            try { this.engine.audio.resumeAll(); } catch {}
            try { this.engine.input.setActive(true); } catch {}
            try { this.engine.events.emit('runtime:state', this.state); } catch {}
            this.engine.logger?.error(`Game runtime failed to pause: ${error.message}`, error);
            throw error;
        }
    }

    resume() {
        if (this.state !== 'paused') return;
        try {
            this.engine.audio.resumeAll();
            this.engine.input.setActive(true);
            this.state = 'playing';
            this.engine.events.emit('runtime:state', this.state);
            this.engine.logger.info('Game runtime resumed.');
        } catch (error) {
            this.state = 'paused';
            try { this.engine.audio.pauseAll(); } catch {}
            try { this.engine.input.setActive(false); } catch {}
            try { this.engine.events.emit('runtime:state', this.state); } catch {}
            this.engine.logger?.error(`Game runtime failed to resume: ${error.message}`, error);
            throw error;
        }
    }

    stop() {
        if (this.state === 'stopped') return;
        this.state = 'stopped';
        let firstError = null;
        const attempt = action => {
            try {
                action();
            } catch (error) {
                firstError ||= error;
            }
        };

        // Keep cleaning up after individual subsystem failures so stop is best-effort and repeat-safe.
        attempt(() => this.engine.scriptManager.stopAll());
        attempt(() => this.engine.audio.stopAll());
        attempt(() => this.engine.animationManager.stop());
        attempt(() => this.engine.physics.clear());
        if (this._collisionUnsub) {
            const unsubscribe = this._collisionUnsub;
            this._collisionUnsub = null;
            attempt(() => unsubscribe());
        }
        attempt(() => this.engine.input.setActive(false));
        attempt(() => this.playCamera?.stop());

        // Restore exact editor scene snapshot, even if another subsystem failed to stop.
        const editorSnapshot = this._editorSnapshot;
        this._editorSnapshot = null;
        if (editorSnapshot) {
            attempt(() => this.engine.sceneManager.loadSceneData(JSON.parse(editorSnapshot)));
        }

        const cameraSnapshot = this._cameraSnapshot;
        this._cameraSnapshot = null;
        if (cameraSnapshot && this.engine.editorCamera) {
            const camera = this.engine.editorCamera;
            attempt(() => camera.active.position.copy(cameraSnapshot.position));
            attempt(() => camera.controls.target.copy(cameraSnapshot.target));
            attempt(() => camera.controls.update());
        }
        this.followTarget = null;
        this.elapsedTime = 0;
        attempt(() => this.engine.events.emit('runtime:state', this.state));
        attempt(() => this.engine.logger.info('Game runtime stopped; editor state restored.'));

        if (firstError) {
            try {
                this.engine.logger?.error(`Game runtime stopped with a cleanup error: ${firstError.message}`, firstError);
            } catch {}
            throw firstError;
        }
    }

    async restart() {
        this.stop();
        await this.play();
    }

    update(dt) {
        if (this.state !== 'playing') return;
        this.elapsedTime += dt;
        this.engine.scriptManager.updateAll(dt);
        this.engine.physics.step(dt);
        const target = this.followTarget && this.engine.sceneManager.getObject3D(this.followTarget);
        this.playCamera?.update(target || null);
        this.engine.animationManager.update(dt);
        this.engine.sceneManager.updateHelpers();
        this.engine.input.endFrame();
    }
}
