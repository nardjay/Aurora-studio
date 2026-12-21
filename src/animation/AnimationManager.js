/**
 * AnimationManager.js - Manages keyframe clips and imported Three.js AnimationMixers.
 */

import * as THREE from '../../vendor/three/three.module.min.js';
import { degToRad } from '../utils/Helpers.js';
import { createAnimationClip, evaluateTrack, addOrUpdateKeyframe } from './Timeline.js';

export class AnimationManager {
    constructor(sceneManager) {
        this.sceneManager = sceneManager;
        this.clips = [];
        this.activeClipId = null;
        this.currentTime = 0;
        this.playing = false;
        this.mixers = new Map(); // entityId -> THREE.AnimationMixer
    }

    createClip(name, duration = 3.0, loop = true) {
        const clip = createAnimationClip(name, duration, loop);
        this.clips.push(clip);
        this.activeClipId = clip.id;
        return clip;
    }

    getActiveClip() {
        return this.clips.find((c) => c.id === this.activeClipId) || this.clips[0] || null;
    }

    setActiveClip(id) {
        if (this.clips.some((c) => c.id === id)) {
            this.activeClipId = id;
            this.currentTime = 0;
        }
    }

    deleteClip(id) {
        this.clips = this.clips.filter((c) => c.id !== id);
        if (this.activeClipId === id) {
            this.activeClipId = this.clips[0]?.id || null;
            this.currentTime = 0;
        }
    }

    recordKeyframe(entityId, property, time = this.currentTime) {
        let clip = this.getActiveClip();
        if (!clip) {
            clip = this.createClip('Main Animation', 3.0, true);
        }
        const obj = this.sceneManager.getObject3D(entityId);
        if (!obj) return null;

        let val;
        if (property === 'position') {
            val = [obj.position.x, obj.position.y, obj.position.z];
        } else if (property === 'rotation') {
            val = [
                (obj.rotation.x * 180) / Math.PI,
                (obj.rotation.y * 180) / Math.PI,
                (obj.rotation.z * 180) / Math.PI
            ];
        } else if (property === 'scale') {
            val = [obj.scale.x, obj.scale.y, obj.scale.z];
        } else {
            return null;
        }
        return addOrUpdateKeyframe(clip, entityId, property, time, val);
    }

    play() {
        this.playing = true;
    }

    pause() {
        this.playing = false;
    }

    stop() {
        this.playing = false;
        this.currentTime = 0;
        this.applyAtTime(0);
    }

    seek(time) {
        const clip = this.getActiveClip();
        this.currentTime = Math.max(0, clip ? Math.min(clip.duration, time) : time);
        this.applyAtTime(this.currentTime);
    }

    update(dt) {
        // Update imported GLTF model mixers
        for (const mixer of this.mixers.values()) {
            mixer.update(dt);
        }

        if (!this.playing) return;
        const clip = this.getActiveClip();
        if (!clip) return;

        this.currentTime += dt;
        if (this.currentTime > clip.duration) {
            if (clip.loop) {
                this.currentTime %= clip.duration;
            } else {
                this.currentTime = clip.duration;
                this.playing = false;
            }
        }
        this.applyAtTime(this.currentTime);
    }

    applyAtTime(time) {
        const clip = this.getActiveClip();
        if (!clip) return;
        for (const track of clip.tracks) {
            const obj = this.sceneManager.getObject3D(track.entityId);
            if (!obj) continue;
            const val = evaluateTrack(track, time);
            if (!val) continue;
            if (track.property === 'position') {
                obj.position.set(val[0], val[1], val[2]);
            } else if (track.property === 'rotation') {
                obj.rotation.set(degToRad(val[0]), degToRad(val[1]), degToRad(val[2]));
            } else if (track.property === 'scale') {
                obj.scale.set(val[0], val[1], val[2]);
            }
        }
    }

    registerModelAnimations(entityId, rootObj, animations = []) {
        if (!animations || animations.length === 0) return;
        const mixer = new THREE.AnimationMixer(rootObj);
        const action = mixer.clipAction(animations[0]);
        action.play();
        this.mixers.set(entityId, mixer);
    }

    unregisterModelAnimations(entityId) {
        const mixer = this.mixers.get(entityId);
        if (mixer) {
            mixer.stopAllAction();
            this.mixers.delete(entityId);
        }
    }

    serialize() {
        return {
            activeClipId: this.activeClipId,
            clips: this.clips
        };
    }

    load(data) {
        if (!data) {
            this.clips = [];
            this.activeClipId = null;
            this.currentTime = 0;
            return;
        }
        this.clips = Array.isArray(data.clips) ? data.clips : [];
        this.activeClipId = data.activeClipId || this.clips[0]?.id || null;
        this.currentTime = 0;
    }
}
