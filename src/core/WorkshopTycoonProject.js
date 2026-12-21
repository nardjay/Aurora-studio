import { generateId } from '../utils/Helpers.js';
import { CHARACTER_SCRIPT } from './BlockCharacter.js';

const tycoonSource = `export default {
    onStart(api) {
        this.cash = 25;
        this.speedLevel = 0;
        this.valueLevel = 0;
        this.dropperCount = 1;
        this.productsMade = 0;
        this.productsSold = 0;
        this.products = [];
        this.productionClock = 0;
        this.hudClock = 0;
        this.message = 'Your first dropper is online. Products sell automatically!';
        this.messageClock = 4;
        this.characterId = api.findObject('Factory Worker')?.id;
        this.collisionEnabled = this.characterId ? api.physics.isCollisionEnabled(this.characterId) : true;
        this.bindShop(api);
        api.camera.follow();
        this.refreshUI(api);
    },
    bindShop(api) {
        api.ui.onClick('buySpeed', () => {
            const cost = 35 + this.speedLevel * 45;
            if (this.speedLevel >= 4) { this.message = 'Conveyor is already at max speed.'; this.messageClock = 2; return; }
            if (this.cash < cost) { this.message = 'Not enough cash for the speed upgrade.'; this.messageClock = 2; return; }
            this.cash -= cost;
            this.speedLevel++;
            this.message = 'Conveyor upgraded! Products move faster.';
            this.messageClock = 2.5;
            this.refreshUI(api);
        });
        api.ui.onClick('buyValue', () => {
            const cost = 50 + this.valueLevel * 65;
            if (this.valueLevel >= 4) { this.message = 'Product value is already maxed.'; this.messageClock = 2; return; }
            if (this.cash < cost) { this.message = 'Not enough cash for the value upgrade.'; this.messageClock = 2; return; }
            this.cash -= cost;
            this.valueLevel++;
            this.message = 'Polished products are worth more.';
            this.messageClock = 2.5;
            this.refreshUI(api);
        });
        api.ui.onClick('buyDropper', () => {
            const cost = 80 + (this.dropperCount - 1) * 90;
            if (this.dropperCount >= 4) { this.message = 'All four production lanes are built.'; this.messageClock = 2; return; }
            if (this.cash < cost) { this.message = 'Not enough cash for another dropper.'; this.messageClock = 2; return; }
            this.cash -= cost;
            this.dropperCount++;
            this.message = 'New production lane installed!';
            this.messageClock = 2.5;
            this.refreshUI(api);
        });
        api.ui.onClick('collisionToggle', () => {
            this.collisionEnabled = !this.collisionEnabled;
            api.physics.setCollisionEnabled(this.collisionEnabled, this.characterId);
            if (this.collisionEnabled) {
                api.setPosition(0, 1.1, 5, this.characterId);
                api.setVelocity(0, 0, 0, this.characterId);
                this.message = 'Character collisions enabled.';
            } else {
                this.message = 'No-collision mode: character can pass through the floor.';
            }
            this.messageClock = 3;
            this.refreshUI(api);
        });
    },
    refreshUI(api) {
        api.ui.setText('Cash', '$' + Math.floor(this.cash).toLocaleString());
        api.ui.setText('Stats', 'SOLD ' + this.productsSold + '   •   VALUE $' + (5 + this.valueLevel * 5) + '   •   LANES ' + this.dropperCount + '/4');
        api.ui.setText('buySpeed', this.speedLevel >= 4 ? 'MAX SPEED' : '⚡ Speed  ·  $' + (35 + this.speedLevel * 45));
        api.ui.setText('buyValue', this.valueLevel >= 4 ? 'MAX VALUE' : '✦ Product value  ·  $' + (50 + this.valueLevel * 65));
        api.ui.setText('buyDropper', this.dropperCount >= 4 ? 'ALL LANES BUILT' : '+ Add dropper  ·  $' + (80 + (this.dropperCount - 1) * 90));
        api.ui.setText('collisionToggle', 'Collisions ' + (this.collisionEnabled ? 'ON' : 'OFF') + ' · toggle');
        api.ui.setText('Status', this.message || 'Products sell automatically. Invest to grow!');
    },
    onUpdate(dt, api) {
        this.productionClock += dt;
        this.messageClock = Math.max(0, this.messageClock - dt);
        const interval = Math.max(0.65, 2.6 - this.speedLevel * 0.42);
        let safety = 3;
        while (this.productionClock >= interval && safety-- > 0) {
            this.productionClock -= interval;
            const lane = this.productsMade % this.dropperCount;
            const z = (lane - (this.dropperCount - 1) / 2) * 1.55;
            const object = api.spawnObject('cube', {
                name: 'Factory product ' + (this.productsMade + 1),
                position: [-5.45, 0.65, z],
                scale: [0.48, 0.48, 0.48],
                castShadow: true,
                material: { color: ['#48c6ef', '#f9b44d', '#a98aff', '#72dfa1'][this.productsMade % 4], metalness: 0.42, roughness: 0.28, emissive: '#10203b', emissiveIntensity: 0.28 }
            });
            if (object) this.products.push({ id: object.id, x: -5.45, z, lane });
            this.productsMade++;
        }
        const moveSpeed = 2.35 + this.speedLevel * 0.72;
        for (let i = this.products.length - 1; i >= 0; i--) {
            const product = this.products[i];
            product.x += moveSpeed * dt;
            api.setPosition(product.x, 0.65, product.z, product.id);
            api.setRotation(0, api.time * 105, 0, product.id);
            if (product.x >= 5.65) {
                api.destroyObject(product.id);
                this.products.splice(i, 1);
                this.cash += 5 + this.valueLevel * 5;
                this.productsSold++;
            }
        }
        this.hudClock += dt;
        if (this.hudClock >= 0.2) {
            this.hudClock = 0;
            if (this.messageClock <= 0) this.message = 'Products sell automatically. Invest to grow!';
            this.refreshUI(api);
        }
    },
    onDestroy(api) { api.camera.stopFollow(); }
};`;

export function buildWorkshopTycoonProject() {
    const scene = {
        id: generateId('scn'), name: 'Factory Floor',
        settings: {
            skyColor: '#142039', ambientIntensity: 0.58, ambientColor: '#dceaff',
            skyFill: 0.6, environmentEnabled: true, shadowsEnabled: true, gravity: -9.81,
            uiElements: [
                { id: 'tycoon_cash', name: 'Cash', type: 'Label', anchor: 'Top Left', x: 18, y: 16, width: 220, height: 50, fontSize: 27, textColor: '#8df2bd', backgroundEnabled: true, color: '#142a2a', radius: 12, align: 'Left', visible: true, text: '$25' },
                { id: 'tycoon_stats', name: 'Stats', type: 'Label', anchor: 'Top Left', x: 20, y: 72, width: 300, height: 26, fontSize: 12, textColor: '#b6c8e4', align: 'Left', visible: true, text: 'SOLD 0   •   VALUE $5   •   LANES 1/4' },
                { id: 'buySpeed', name: 'buySpeed', type: 'Button', anchor: 'Top Right', x: 18, y: 86, width: 228, height: 42, fontSize: 14, textColor: '#ffffff', color: '#244b72', radius: 9, visible: true, text: '⚡ Speed  ·  $35' },
                { id: 'buyValue', name: 'buyValue', type: 'Button', anchor: 'Top Right', x: 18, y: 136, width: 228, height: 42, fontSize: 14, textColor: '#ffffff', color: '#573e78', radius: 9, visible: true, text: '✦ Product value  ·  $50' },
                { id: 'buyDropper', name: 'buyDropper', type: 'Button', anchor: 'Top Right', x: 18, y: 186, width: 228, height: 42, fontSize: 14, textColor: '#ffffff', color: '#25624f', radius: 9, visible: true, text: '+ Add dropper  ·  $80' },
                { id: 'collisionToggle', name: 'collisionToggle', type: 'Button', anchor: 'Top Right', x: 18, y: 236, width: 228, height: 38, fontSize: 12, textColor: '#d4e4f5', color: '#34465c', radius: 9, visible: true, text: 'Collisions ON · toggle' },
                { id: 'tycoon_status', name: 'Status', type: 'Label', anchor: 'Bottom Center', x: 0, y: 18, width: 520, height: 34, fontSize: 14, textColor: '#e5eefc', backgroundEnabled: true, color: '#17243c', radius: 10, visible: true, text: 'Products sell automatically. Invest to grow!' },
                { id: 'tycoon_controls', name: 'Controls', type: 'Label', anchor: 'Bottom Left', x: 18, y: 18, width: 230, height: 24, fontSize: 11, textColor: '#9eb2d1', align: 'Left', visible: true, text: 'WASD MOVE  ·  SPACE JUMP  ·  SHIFT SPRINT' }
            ]
        },
        entities: []
    };
    const add = (type, name, position, scale = [1, 1, 1], options = {}) => {
        const entity = {
            id: generateId('ent'), type, name, position, scale, rotation: [0, 0, 0],
            parentId: null, visible: true, locked: false, castShadow: false, receiveShadow: false,
            ...options
        };
        scene.entities.push(entity);
        return entity;
    };
    const block = (name, position, scale, color, options = {}) => add('cube', name, position, scale, {
        material: { color, roughness: 0.58, metalness: 0.12, ...(options.emissive ? { emissive: options.emissive, emissiveIntensity: options.emissiveIntensity ?? 0.5 } : {}) },
        castShadow: true, receiveShadow: true, ...options
    });
    const staticCollider = () => ({
        enabled: true, type: 'static', useGravity: false,
        // Primitive mesh scale supplies the collider's world dimensions.
        collider: { shape: 'box', isTrigger: false, offset: [0, 0, 0], size: [1, 1, 1] }
    });

    // A bright, compact factory lot with four visible conveyor lanes.
    block('Factory plot', [0, -0.32, 0], [18, 0.55, 14], '#274b45', { physics: staticCollider() });
    block('Front trim', [0, -0.05, 7.1], [18, 0.12, 0.18], '#54d6b1', { emissive: '#12674f', emissiveIntensity: 0.55 });
    block('Back trim', [0, -0.05, -7.1], [18, 0.12, 0.18], '#54d6b1', { emissive: '#12674f', emissiveIntensity: 0.55 });
    for (let lane = 0; lane < 4; lane++) {
        const z = (lane - 1.5) * 1.55;
        block('Conveyor lane ' + (lane + 1), [0, 0.03, z], [12.8, 0.18, 1.36], lane === 0 ? '#29384e' : '#35445b', {
            physics: staticCollider()
        });
        for (let x = -5.5; x <= 5.5; x += 1.1) {
            block('Conveyor roller', [x, 0.14, z], [0.08, 0.04, 1.28], '#60a5b8');
        }
        block('Lane rail', [0, 0.24, z - 0.69], [13, 0.25, 0.1], '#67788c');
        block('Lane rail', [0, 0.24, z + 0.69], [13, 0.25, 0.1], '#67788c');
        block('Dropper base ' + (lane + 1), [-6.45, 0.56, z], [1.7, 0.95, 1.45], lane === 0 ? '#f5a641' : '#52647c');
        block('Dropper tower ' + (lane + 1), [-6.55, 1.45, z], [0.75, 1.1, 0.78], lane === 0 ? '#ffd16b' : '#70839b');
        block('Dropper cap ' + (lane + 1), [-6.55, 2.08, z], [1.05, 0.18, 1.05], lane === 0 ? '#fff0ac' : '#91a2b8');
    }
    block('Collection pad', [6.95, 0.35, 0], [1.2, 0.65, 7.1], '#4fd49a', { emissive: '#125d42', emissiveIntensity: 0.55 });
    block('Collector sign', [7.0, 1.2, 0], [0.28, 1.2, 2.1], '#2a765a');
    block('Factory sign board', [0, 2.2, -6.25], [5.8, 1.1, 0.28], '#1c2b43', { emissive: '#193655', emissiveIntensity: 0.28 });
    block('Factory sign accent', [0, 2.78, -6.25], [3.8, 0.07, 0.34], '#54d6b1', { emissive: '#1b9871', emissiveIntensity: 0.8 });
    add('directionalLight', 'Factory Key Light', [7, 12, 6], [1, 1, 1], {
        rotation: [-48, 28, 0], light: { color: '#fff1d6', intensity: 2.1, castShadow: true }, castShadow: true
    });
    add('pointLight', 'Collector Glow', [6.3, 2.5, 0], [1, 1, 1], {
        light: { color: '#64ffc2', intensity: 1.1, distance: 9, castShadow: false }
    });

    const scriptId = generateId('scr');
    add('folder', 'Tycoon Controller', [0, 0, 0], [1, 1, 1], { scripts: [scriptId] });

    // A controllable built-in block character gives the tycoon a real player avatar.
    const characterScriptId = generateId('scr');
    const character = add('group', 'Factory Worker', [0, 1.1, 5], [0.4, 0.4, 0.4], {
        rotation: [0, 180, 0],
        scripts: [characterScriptId],
        physics: {
            enabled: true, type: 'dynamic', mass: 1, useGravity: true, friction: 0.5, restitution: 0,
            collider: { shape: 'box', size: [3.9, 5.2, 1.1], offset: [0, -0.1, 0], isTrigger: false }
        }
    });
    const skin = '#f2be78', shirt = '#49a6d8', pants = '#35486c', dark = '#202432';
    const characterPart = (name, parentId, position, scale, color) => add('cube', name, position, scale, {
        parentId, material: { color, roughness: 0.72, metalness: 0.04 }, castShadow: true, receiveShadow: true
    });
    const torso = characterPart('Torso', character.id, [0, 0, 0], [2, 1.9, 1], shirt);
    const head = characterPart('Head', character.id, [0, 1.6, 0], [1.25, 1.2, 1.1], skin);
    characterPart('Left Eye', character.id, [-0.23, 1.72, 0.57], [0.13, 0.19, 0.06], dark);
    characterPart('Right Eye', character.id, [0.23, 1.72, 0.57], [0.13, 0.19, 0.06], dark);
    characterPart('Smile', character.id, [0, 1.39, 0.57], [0.4, 0.07, 0.06], dark);
    for (const [side, sign] of [['Left', -1], ['Right', 1]]) {
        const shoulder = add('group', side + ' Shoulder', [sign * 1.45, 0.9, 0], [1, 1, 1], { parentId: character.id });
        characterPart(side + ' Arm', shoulder.id, [0, -0.95, 0], [0.9, 1.9, 1], skin);
        const hip = add('group', side + ' Hip', [sign * 0.5, -0.95, 0], [1, 1, 1], { parentId: character.id });
        characterPart(side + ' Leg', hip.id, [0, -0.95, 0], [0.96, 1.9, 1], pants);
    }

    const script = { id: scriptId, name: 'WorkshopTycoon.js', source: tycoonSource, updatedAt: Date.now() };
    const characterScript = { id: characterScriptId, name: 'BlockCharacter.js', source: CHARACTER_SCRIPT, updatedAt: Date.now() };
    const idleClipId = generateId('clip');
    const animations = {
        activeClipId: idleClipId,
        clips: [{
            id: idleClipId, name: 'Factory Worker Idle', duration: 2.4, loop: true,
            tracks: [
                { entityId: head.id, property: 'rotation', keyframes: [
                    { time: 0, value: [0, -3, 0] }, { time: 0.6, value: [0, 3, 2] },
                    { time: 1.2, value: [0, 0, 0] }, { time: 1.8, value: [0, -2, -2] },
                    { time: 2.4, value: [0, -3, 0] }
                ] },
                { entityId: torso.id, property: 'rotation', keyframes: [
                    { time: 0, value: [0, 0, 0] }, { time: 0.6, value: [0, 1.5, 0] },
                    { time: 1.2, value: [0, 0, 0] }, { time: 1.8, value: [0, -1.5, 0] },
                    { time: 2.4, value: [0, 0, 0] }
                ] }
            ]
        }]
    };
    return {
        id: generateId('proj'), name: 'Workshop Tycoon', activeSceneId: scene.id,
        scenes: [scene], scripts: [script, characterScript], animations,
        createdAt: Date.now(), updatedAt: Date.now()
    };
}
