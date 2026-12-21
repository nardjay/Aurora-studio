/**
 * Lighting.js - Environment lighting and default scene light management.
 */

import * as THREE from '../../vendor/three/three.module.min.js';

export class LightingSystem {
    constructor(scene, renderer) {
        this.scene = scene;
        this.renderer = renderer;
        this.envTexture = null;
        this.ambientLight = null;
        this.hemiLight = null;
        this.environmentEnabled = true;
        this.ambientIntensity = 0.35;
        this.skyColor = '#1e2430';
    }

    setupEnvironment() {
        // Generate a subtle procedural studio/sky environment via PMREM for PBR reflections
        try {
            const pmrem = new THREE.PMREMGenerator(this.renderer);
            pmrem.compileEquirectangularShader();

            const envScene = new THREE.Scene();
            envScene.background = new THREE.Color(0x1f2736);

            const skyMat = new THREE.MeshBasicMaterial({ color: 0x89b4ff, side: THREE.BackSide });
            const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), skyMat);
            envScene.add(dome);

            const warmPanel = new THREE.Mesh(
                new THREE.PlaneGeometry(14, 14),
                new THREE.MeshBasicMaterial({ color: 0xfff0d8 })
            );
            warmPanel.position.set(8, 10, 6);
            warmPanel.lookAt(0, 0, 0);
            envScene.add(warmPanel);

            const coolPanel = new THREE.Mesh(
                new THREE.PlaneGeometry(14, 14),
                new THREE.MeshBasicMaterial({ color: 0x6ea8fe })
            );
            coolPanel.position.set(-10, 5, -8);
            coolPanel.lookAt(0, 0, 0);
            envScene.add(coolPanel);

            const ground = new THREE.Mesh(
                new THREE.CircleGeometry(20, 24),
                new THREE.MeshBasicMaterial({ color: 0x202530 })
            );
            ground.rotation.x = -Math.PI / 2;
            ground.position.y = -4;
            envScene.add(ground);

            this.envTexture = pmrem.fromScene(envScene, 0.04).texture;
            this.scene.environment = this.environmentEnabled ? this.envTexture : null;
            pmrem.dispose();
        } catch {
            // Fallback silently if PMREM fails in restricted WebGL contexts
        }

        this.scene.background = new THREE.Color(this.skyColor);

        this.ambientLight = new THREE.AmbientLight(0xdce6ff, this.ambientIntensity);
        this.ambientLight.userData.__engineLight = true;
        this.scene.add(this.ambientLight);

        this.hemiLight = new THREE.HemisphereLight(0xaecbff, 0x2a2f3a, 0.4);
        this.hemiLight.userData.__engineLight = true;
        this.scene.add(this.hemiLight);
    }

    setEnvironmentEnabled(enabled) {
        this.environmentEnabled = Boolean(enabled);
        this.scene.environment = this.environmentEnabled ? this.envTexture : null;
    }

    setAmbientColor(hex) {
        this.ambientLight?.color.set(hex || '#dce6ff');
    }

    setSkyFill(value) {
        if (this.hemiLight) this.hemiLight.intensity = Math.max(0, Number(value) || 0);
    }

    setAmbientIntensity(val) {
        this.ambientIntensity = Math.max(0, Number(val) || 0);
        if (this.ambientLight) {
            this.ambientLight.intensity = this.ambientIntensity;
        }
    }

    setSkyColor(hex) {
        this.skyColor = hex || '#1e2430';
        this.scene.background = new THREE.Color(this.skyColor);
    }

    dispose() {
        if (this.envTexture) {
            this.envTexture.dispose();
            this.envTexture = null;
        }
    }
}
