import assert from 'node:assert/strict';
import { Renderer, GRAPHICS_QUALITY_PRESETS } from '../src/rendering/Renderer.js';

assert.equal(GRAPHICS_QUALITY_PRESETS.performance.shadowMapSize, 512);
assert.equal(GRAPHICS_QUALITY_PRESETS.ultra.pixelRatioCap, 2.5);

const calls = { pixelRatio: null, resize: 0, disposed: 0 };
const light = {
    isLight: true,
    shadow: {
        mapSize: { x: 2048, y: 2048, set(x, y) { this.x = x; this.y = y; } },
        map: { dispose() { calls.disposed++; } }
    }
};
const testRenderer = {
    renderer: {
        setPixelRatio(value) { calls.pixelRatio = value; },
        shadowMap: { needsUpdate: false }
    },
    resize() { calls.resize++; },
    graphicsQuality: 'high'
};
const scene = { traverse(callback) { callback(light); } };
assert.equal(Renderer.prototype.setGraphicsQuality.call(testRenderer, 'performance', scene), 'performance');
assert.equal(calls.pixelRatio, 1);
assert.deepEqual([light.shadow.mapSize.x, light.shadow.mapSize.y], [512, 512]);
assert.equal(light.shadow.map, null, 'shadow map is recreated at the new resolution');
assert.equal(calls.disposed, 1);
assert.equal(testRenderer.renderer.shadowMap.needsUpdate, true);
assert.equal(calls.resize, 1);
assert.equal(Renderer.prototype.setGraphicsQuality.call(testRenderer, 'invalid', scene), 'high');
assert.deepEqual([light.shadow.mapSize.x, light.shadow.mapSize.y], [2048, 2048]);

console.log('PASS graphics-quality.test.js (performance presets and shadow resolution)');
