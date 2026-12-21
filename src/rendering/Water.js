/**
 * Water.js - Animated translucent water surface material and component defaults.
 */
import * as THREE from '../../vendor/three/three.module.min.js';

export function createWaterData(options = {}) {
    if (!options || typeof options !== 'object') options = {};
    const finite = (value, fallback, min, max) => {
        const number = Number(value);
        return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
    };
    const color = typeof options.color === 'string' && /^#[\da-f]{6}$/i.test(options.color)
        ? options.color
        : '#2589a8';
    return {
        color,
        opacity: finite(options.opacity, 0.76, 0.05, 1),
        waveHeight: finite(options.waveHeight, 0.035, 0, 0.25),
        waveScale: finite(options.waveScale, 4, 0.1, 30),
        waveSpeed: finite(options.waveSpeed, 0.8, 0, 8),
        density: finite(options.density, 1, 0, 5),
        buoyancy: finite(options.buoyancy, 1.35, 0, 5),
        drag: finite(options.drag, 1.6, 0, 20)
    };
}

const vertexShader = `
uniform float uTime;
uniform float uWaveHeight;
uniform float uWaveScale;
uniform float uWaveSpeed;
varying vec3 vWaterNormal;
varying vec3 vViewPosition;
varying float vWave;
void main() {
    vec3 transformed = position;
    float phaseA = (position.x + position.y * 0.71) * uWaveScale + uTime * uWaveSpeed;
    float phaseB = (position.x * 0.73 - position.y * 1.11) * uWaveScale * 1.37 - uTime * uWaveSpeed * 0.72;
    float waveA = sin(phaseA);
    float waveB = sin(phaseB);
    float height = 0.5 * uWaveHeight * (waveA + waveB);
    float derivativeX = 0.5 * uWaveHeight * uWaveScale * (cos(phaseA) + 1.37 * 0.73 * cos(phaseB));
    float derivativeY = 0.5 * uWaveHeight * uWaveScale * (0.71 * cos(phaseA) - 1.37 * 1.11 * cos(phaseB));
    transformed.z += height;
    vWaterNormal = normalize(normalMatrix * normalize(vec3(-derivativeX, -derivativeY, 1.0)));
    vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
    vViewPosition = -mvPosition.xyz;
    vWave = height / max(uWaveHeight, 0.0001);
    gl_Position = projectionMatrix * mvPosition;
}
`;

const fragmentShader = `
uniform vec3 uColor;
uniform float uOpacity;
varying vec3 vWaterNormal;
varying vec3 vViewPosition;
varying float vWave;
void main() {
    float fresnel = pow(1.0 - max(dot(normalize(vWaterNormal), normalize(vViewPosition)), 0.0), 2.4);
    float shimmer = 0.5 + 0.5 * sin(vWave * 5.0);
    vec3 color = mix(uColor, vec3(0.72, 0.94, 1.0), clamp(0.12 + fresnel * 0.45 + shimmer * 0.08, 0.0, 0.75));
    gl_FragColor = vec4(color, clamp(uOpacity + fresnel * 0.12, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`;

export function createWaterMaterial(options = {}) {
    const water = createWaterData(options);
    const material = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uColor: { value: new THREE.Color(water.color) },
            uOpacity: { value: water.opacity },
            uWaveHeight: { value: water.waveHeight },
            uWaveScale: { value: water.waveScale },
            uWaveSpeed: { value: water.waveSpeed }
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: true
    });
    material.userData.isAuroraWater = true;
    return material;
}

export function updateWaterMaterial(material, options = {}) {
    if (!material?.userData?.isAuroraWater) return;
    const water = createWaterData(options);
    material.uniforms.uColor.value.set(water.color);
    material.uniforms.uOpacity.value = water.opacity;
    material.uniforms.uWaveHeight.value = water.waveHeight;
    material.uniforms.uWaveScale.value = water.waveScale;
    material.uniforms.uWaveSpeed.value = water.waveSpeed;
}

export function advanceWaterMaterial(material, deltaTime) {
    if (material?.userData?.isAuroraWater && Number.isFinite(deltaTime) && deltaTime > 0) {
        material.uniforms.uTime.value += deltaTime;
    }
}
