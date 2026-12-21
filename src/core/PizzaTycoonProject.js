import { generateId } from '../utils/Helpers.js';
import { CHARACTER_SCRIPT } from './BlockCharacter.js';

const tycoonSource = `export default {
    onStart(api) {
        this.cash = 25;
        this.speedLevel = 0;
        this.valueLevel = 0;
        this.ovenCount = 1;
        this.pizzasMade = 0;
        this.pizzasSold = 0;
        this.pizzas = [];
        this.productionClock = 0;
        this.hudClock = 0;
        this.message = 'Your first pizza oven is hot! Pizzas sell automatically.';
        this.messageClock = 4;
        this.characterId = api.findObject('Pizza Chef')?.id;
        this.collisionEnabled = this.characterId ? api.physics.isCollisionEnabled(this.characterId) : true;
        this.bindShop(api);
        api.camera.follow();
        this.refreshUI(api);
    },
    bindShop(api) {
        api.ui.onClick('buySpeed', () => {
            const cost = 35 + this.speedLevel * 45;
            if (this.speedLevel >= 4) { this.message = 'The pizza line is already at max speed.'; this.messageClock = 2; return; }
            if (this.cash < cost) { this.message = 'Not enough cash for the faster oven line.'; this.messageClock = 2; return; }
            this.cash -= cost;
            this.speedLevel++;
            this.message = 'Oven line upgraded! Pizzas move faster.';
            this.messageClock = 2.5;
            this.refreshUI(api);
        });
        api.ui.onClick('buyValue', () => {
            const cost = 50 + this.valueLevel * 65;
            if (this.valueLevel >= 4) { this.message = 'Pizza toppings are already maxed.'; this.messageClock = 2; return; }
            if (this.cash < cost) { this.message = 'Not enough cash for premium toppings.'; this.messageClock = 2; return; }
            this.cash -= cost;
            this.valueLevel++;
            this.message = "Premium ingredients raise every pizza's sale price!";
            this.messageClock = 2.5;
            this.refreshUI(api);
        });
        api.ui.onClick('buyOven', () => {
            const cost = 80 + (this.ovenCount - 1) * 90;
            if (this.ovenCount >= 4) { this.message = 'All four pizza ovens are running.'; this.messageClock = 2; return; }
            if (this.cash < cost) { this.message = 'Not enough cash for another pizza oven.'; this.messageClock = 2; return; }
            this.cash -= cost;
            this.ovenCount++;
            this.message = 'New pizza oven is online!';
            this.messageClock = 2.5;
            this.refreshUI(api);
        });
        api.ui.onClick('collisionToggle', () => {
            this.collisionEnabled = !this.collisionEnabled;
            api.physics.setCollisionEnabled(this.collisionEnabled, this.characterId);
            if (this.collisionEnabled) {
                api.setPosition(0, 1.1, 5, this.characterId);
                api.setVelocity(0, 0, 0, this.characterId);
                this.message = 'Chef collisions enabled.';
            } else {
                this.message = 'No-collision mode: the chef can pass through the floor.';
            }
            this.messageClock = 3;
            this.refreshUI(api);
        });
    },
    refreshUI(api) {
        api.ui.setText('Cash', '$' + Math.floor(this.cash).toLocaleString());
        api.ui.setText('Stats', 'PIZZAS SOLD ' + this.pizzasSold + '   •   VALUE $' + (5 + this.valueLevel * 5) + '   •   OVENS ' + this.ovenCount + '/4');
        api.ui.setText('buySpeed', this.speedLevel >= 4 ? 'MAX OVEN SPEED' : '🔥 Faster oven line  ·  $' + (35 + this.speedLevel * 45));
        api.ui.setText('buyValue', this.valueLevel >= 4 ? 'TOPPING RECIPE MAX' : '🍕 Premium toppings  ·  $' + (50 + this.valueLevel * 65));
        api.ui.setText('buyOven', this.ovenCount >= 4 ? 'ALL PIZZA OVENS OPEN' : '+ Open another oven  ·  $' + (80 + (this.ovenCount - 1) * 90));
        api.ui.setText('collisionToggle', 'Chef collisions ' + (this.collisionEnabled ? 'ON' : 'OFF') + ' · toggle');
        api.ui.setText('Status', this.message || 'Fresh pizzas sell automatically. Grow your pizzeria!');
    },
    onUpdate(dt, api) {
        this.productionClock += dt;
        this.messageClock = Math.max(0, this.messageClock - dt);
        const interval = Math.max(0.65, 2.6 - this.speedLevel * 0.42);
        let safety = 3;
        while (this.productionClock >= interval && safety-- > 0) {
            this.productionClock -= interval;
            const lane = this.pizzasMade % this.ovenCount;
            const z = (lane - (this.ovenCount - 1) / 2) * 1.55;
            const pizza = api.spawnObject('group', {
                name: 'Fresh Pizza #' + (this.pizzasMade + 1),
                position: [-5.45, 0.20, z]
            });
            if (pizza) {
                const part = (type, name, position, scale, color, emissive = '#000000') => api.spawnObject(type, {
                    name, parentId: pizza.id, position, scale, castShadow: true, receiveShadow: true,
                    material: { color, metalness: 0.08, roughness: 0.6, emissive, emissiveIntensity: 0.12 }
                });
                part('cylinder', 'Golden pizza crust', [0, 0, 0], [0.47, 0.08, 0.47], '#c77b36');
                part('cylinder', 'Tomato sauce', [0, 0.052, 0], [0.415, 0.025, 0.415], '#bd4435');
                part('cylinder', 'Melted mozzarella', [0, 0.074, 0], [0.37, 0.024, 0.37], '#f4d779');
                const toppings = [[-0.17,-0.12], [0.15,-0.17], [0.19,0.13], [-0.12,0.18], [0.02,0.02]];
                for (const [x, zOffset] of toppings) {
                    part('cylinder', 'Pepperoni', [x, 0.096, zOffset], [0.075, 0.018, 0.075], '#a83d31', '#46140e');
                }
                if (this.valueLevel >= 2) {
                    part('sphere', 'Fresh basil', [-0.04, 0.105, -0.2], [0.07, 0.025, 0.045], '#3b9349', '#173b19');
                    part('sphere', 'Fresh basil', [0.23, 0.105, 0.02], [0.07, 0.025, 0.045], '#3b9349', '#173b19');
                }
                this.pizzas.push({ id: pizza.id, x: -5.45, z, lane });
            }
            this.pizzasMade++;
        }
        const moveSpeed = 2.35 + this.speedLevel * 0.72;
        for (let i = this.pizzas.length - 1; i >= 0; i--) {
            const pizza = this.pizzas[i];
            pizza.x += moveSpeed * dt;
            api.setPosition(pizza.x, 0.20, pizza.z, pizza.id);
            api.setRotation(0, Math.sin(api.time * 1.5) * 3, 0, pizza.id);
            if (pizza.x >= 5.65) {
                api.destroyObject(pizza.id);
                this.pizzas.splice(i, 1);
                this.cash += 5 + this.valueLevel * 5;
                this.pizzasSold++;
            }
        }
        this.hudClock += dt;
        if (this.hudClock >= 0.2) {
            this.hudClock = 0;
            if (this.messageClock <= 0) this.message = 'Fresh pizzas sell automatically. Grow your pizzeria!';
            this.refreshUI(api);
        }
    },
    onDestroy(api) { api.camera.stopFollow(); }
};`;

export function buildPizzaTycoonProject() {
    const scene = {
        id: generateId('scn'), name: 'Pizzeria',
        settings: {
            skyColor: '#362536', ambientIntensity: 0.68, ambientColor: '#ffe2bd',
            skyFill: 0.6, environmentEnabled: true, shadowsEnabled: true, gravity: -9.81,
            uiElements: [
                { id: 'tycoon_title', name: 'Title', type: 'Label', anchor: 'Top Left', x: 20, y: 14, width: 250, height: 26, fontSize: 16, textColor: '#ffe2a9', align: 'Left', visible: true, text: 'NONNA’S PIZZA SHOP' },
                { id: 'tycoon_cash', name: 'Cash', type: 'Label', anchor: 'Top Left', x: 18, y: 44, width: 220, height: 50, fontSize: 27, textColor: '#9df0b5', backgroundEnabled: true, color: '#342b30', radius: 12, align: 'Left', visible: true, text: '$25' },
                { id: 'tycoon_stats', name: 'Stats', type: 'Label', anchor: 'Top Left', x: 20, y: 100, width: 360, height: 26, fontSize: 12, textColor: '#ffe4c2', align: 'Left', visible: true, text: 'PIZZAS SOLD 0   •   VALUE $5   •   OVENS 1/4' },
                { id: 'buySpeed', name: 'buySpeed', type: 'Button', anchor: 'Top Right', x: 18, y: 86, width: 228, height: 42, fontSize: 13, textColor: '#ffffff', color: '#a94b37', radius: 9, visible: true, text: '🔥 Faster oven line  ·  $35' },
                { id: 'buyValue', name: 'buyValue', type: 'Button', anchor: 'Top Right', x: 18, y: 136, width: 228, height: 42, fontSize: 13, textColor: '#ffffff', color: '#916326', radius: 9, visible: true, text: '🍕 Premium toppings  ·  $50' },
                { id: 'buyOven', name: 'buyOven', type: 'Button', anchor: 'Top Right', x: 18, y: 186, width: 228, height: 42, fontSize: 13, textColor: '#ffffff', color: '#557849', radius: 9, visible: true, text: '+ Open another oven  ·  $80' },
                { id: 'collisionToggle', name: 'collisionToggle', type: 'Button', anchor: 'Top Right', x: 18, y: 236, width: 228, height: 38, fontSize: 12, textColor: '#fff1dc', color: '#463a40', radius: 9, visible: true, text: 'Chef collisions ON · toggle' },
                { id: 'tycoon_status', name: 'Status', type: 'Label', anchor: 'Bottom Center', x: 0, y: 18, width: 520, height: 34, fontSize: 14, textColor: '#e5eefc', backgroundEnabled: true, color: '#17243c', radius: 10, visible: true, text: 'Fresh pizzas sell automatically. Upgrade the shop!' },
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

    // A warm Italian pizzeria with four ovens feeding a pizza conveyor.
    block('Pizzeria floor', [0, -0.32, 0], [18, 0.55, 14], '#725249', { physics: staticCollider() });
    block('Front tile trim', [0, -0.05, 7.1], [18, 0.12, 0.18], '#f2c56f', { emissive: '#89522e', emissiveIntensity: 0.35 });
    block('Back tile trim', [0, -0.05, -7.1], [18, 0.12, 0.18], '#f2c56f', { emissive: '#89522e', emissiveIntensity: 0.35 });
    block('Italian red awning', [0, 3.0, 6.3], [18, 0.22, 1.35], '#a9443a');
    for (let stripe = -8; stripe <= 8; stripe += 2) {
        block('Cream awning stripe', [stripe, 3.13, 6.3], [0.7, 0.06, 1.38], '#f5e6c4');
    }
    for (let lane = 0; lane < 4; lane++) {
        const z = (lane - 1.5) * 1.55;
        block('Pizza conveyor ' + (lane + 1), [0, 0.03, z], [12.8, 0.18, 1.36], lane === 0 ? '#49333a' : '#5d3e42', {
            physics: staticCollider()
        });
        for (let x = -5.5; x <= 5.5; x += 1.1) {
            block('Brass belt roller', [x, 0.14, z], [0.08, 0.04, 1.28], '#c79a5d');
        }
        block('Belt edge', [0, 0.24, z - 0.69], [13, 0.25, 0.1], '#d7b681');
        block('Belt edge', [0, 0.24, z + 0.69], [13, 0.25, 0.1], '#d7b681');
        block('Prep counter ' + (lane + 1), [-6.45, 0.56, z], [1.7, 0.95, 1.45], lane === 0 ? '#b4523c' : '#8d6250');
        block('Pizza oven ' + (lane + 1), [-6.55, 1.45, z], [0.75, 1.1, 0.78], lane === 0 ? '#d76b42' : '#a76c4c');
        block('Oven brass hood ' + (lane + 1), [-6.55, 2.08, z], [1.05, 0.18, 1.05], lane === 0 ? '#f4c878' : '#cfaa70');
        block('Oven fire window ' + (lane + 1), [-6.15, 1.35, z], [0.05, 0.36, 0.42], '#ffb04e', { emissive: '#e4501f', emissiveIntensity: 1.1 });
    }
    block('Pizza collection counter', [6.95, 0.35, 0], [1.2, 0.65, 7.1], '#a9443a', { emissive: '#6a1f24', emissiveIntensity: 0.45 });
    block('Order pickup sign', [7.0, 1.2, 0], [0.28, 1.2, 2.1], '#f2cb83');
    block('Pizzeria sign board', [0, 2.2, -6.25], [5.8, 1.1, 0.28], '#f1d6a4', { emissive: '#85502c', emissiveIntensity: 0.22 });
    block('Pizzeria sign accent', [0, 2.78, -6.25], [3.8, 0.07, 0.34], '#b94b39', { emissive: '#7f221c', emissiveIntensity: 0.55 });
    add('directionalLight', 'Pizza Shop Lighting', [7, 12, 6], [1, 1, 1], {
        rotation: [-48, 28, 0], light: { color: '#ffe0b0', intensity: 2.1, castShadow: true }, castShadow: true
    });
    add('pointLight', 'Oven Glow', [6.3, 2.5, 0], [1, 1, 1], {
        light: { color: '#ff9b55', intensity: 1.25, distance: 9, castShadow: false }
    });

    const scriptId = generateId('scr');
    add('folder', 'Pizza Tycoon Controller', [0, 0, 0], [1, 1, 1], { scripts: [scriptId] });

    // A controllable built-in block character gives the tycoon a real player avatar.
    const characterScriptId = generateId('scr');
    const character = add('group', 'Pizza Chef', [0, 1.1, 5], [0.4, 0.4, 0.4], {
        rotation: [0, 180, 0],
        scripts: [characterScriptId],
        physics: {
            enabled: true, type: 'dynamic', mass: 1, useGravity: true, friction: 0.5, restitution: 0,
            collider: { shape: 'box', size: [3.9, 5.2, 1.1], offset: [0, -0.1, 0], isTrigger: false }
        }
    });
    const skin = '#f2be78', shirt = '#b74336', pants = '#465347', dark = '#202432';
    const characterPart = (name, parentId, position, scale, color) => add('cube', name, position, scale, {
        parentId, material: { color, roughness: 0.72, metalness: 0.04 }, castShadow: true, receiveShadow: true
    });
    const torso = characterPart('Torso', character.id, [0, 0, 0], [2, 1.9, 1], shirt);
    characterPart('Apron', character.id, [0, -0.15, 0.53], [1.35, 1.45, 0.12], '#f2e6cb');
    const head = characterPart('Head', character.id, [0, 1.6, 0], [1.25, 1.2, 1.1], skin);
    characterPart('Chef Hat Band', character.id, [0, 2.23, 0], [1.35, 0.2, 1.15], '#fff5dc');
    characterPart('Chef Hat', character.id, [0, 2.48, 0], [0.95, 0.42, 0.92], '#fff5dc');
    characterPart('Left Eye', character.id, [-0.23, 1.72, 0.57], [0.13, 0.19, 0.06], dark);
    characterPart('Right Eye', character.id, [0.23, 1.72, 0.57], [0.13, 0.19, 0.06], dark);
    characterPart('Smile', character.id, [0, 1.39, 0.57], [0.4, 0.07, 0.06], dark);
    for (const [side, sign] of [['Left', -1], ['Right', 1]]) {
        const shoulder = add('group', side + ' Shoulder', [sign * 1.45, 0.9, 0], [1, 1, 1], { parentId: character.id });
        characterPart(side + ' Arm', shoulder.id, [0, -0.95, 0], [0.9, 1.9, 1], skin);
        const hip = add('group', side + ' Hip', [sign * 0.5, -0.95, 0], [1, 1, 1], { parentId: character.id });
        characterPart(side + ' Leg', hip.id, [0, -0.95, 0], [0.96, 1.9, 1], pants);
    }

    const script = { id: scriptId, name: 'PizzaTycoon.js', source: tycoonSource, updatedAt: Date.now() };
    const characterScript = { id: characterScriptId, name: 'BlockCharacter.js', source: CHARACTER_SCRIPT, updatedAt: Date.now() };
    const idleClipId = generateId('clip');
    const animations = {
        activeClipId: idleClipId,
        clips: [{
            id: idleClipId, name: 'Pizza Chef Idle', duration: 2.4, loop: true,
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
        id: generateId('proj'), name: 'Pizza Tycoon', activeSceneId: scene.id,
        scenes: [scene], scripts: [script, characterScript], animations,
        createdAt: Date.now(), updatedAt: Date.now()
    };
}
