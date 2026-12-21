/**
 * Timeline.js - Keyframe interpolation track and clip data model.
 */

import { generateId } from '../utils/Helpers.js';

export function createAnimationClip(name = 'New Clip', duration = 3.0, loop = true) {
    return {
        id: generateId('clip'),
        name,
        duration: Math.max(0.1, Number(duration) || 3.0),
        loop: Boolean(loop),
        tracks: [] // { entityId, property: 'position'|'rotation'|'scale', keyframes: [{ time, value: [x,y,z] }] }
    };
}

export function evaluateTrack(track, time) {
    const kfs = track.keyframes;
    if (!kfs || kfs.length === 0) return null;
    if (kfs.length === 1) return [...kfs[0].value];

    if (time <= kfs[0].time) return [...kfs[0].value];
    if (time >= kfs[kfs.length - 1].time) return [...kfs[kfs.length - 1].value];

    for (let i = 0; i < kfs.length - 1; i++) {
        const a = kfs[i];
        const b = kfs[i + 1];
        if (time >= a.time && time <= b.time) {
            const span = Math.max(1e-6, b.time - a.time);
            const t = (time - a.time) / span;
            return [
                a.value[0] + (b.value[0] - a.value[0]) * t,
                a.value[1] + (b.value[1] - a.value[1]) * t,
                a.value[2] + (b.value[2] - a.value[2]) * t
            ];
        }
    }
    return [...kfs[kfs.length - 1].value];
}

export function addOrUpdateKeyframe(clip, entityId, property, time, value) {
    let track = clip.tracks.find((t) => t.entityId === entityId && t.property === property);
    if (!track) {
        track = { entityId, property, keyframes: [] };
        clip.tracks.push(track);
    }
    const existing = track.keyframes.find((k) => Math.abs(k.time - time) < 0.02);
    if (existing) {
        existing.value = [...value];
    } else {
        track.keyframes.push({ time: Number(time.toFixed(3)), value: [...value] });
        track.keyframes.sort((a, b) => a.time - b.time);
    }
    if (time > clip.duration) {
        clip.duration = Math.ceil(time * 2) / 2;
    }
    return track;
}
