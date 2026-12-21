import { generateId } from '../utils/Helpers.js';

const gameSource = `const COURSE = __COURSE__;

export default {
    onStart(api) {
        this.stage = 0;
        this.score = 0;
        this.falls = 0;
        this.finished = false;
        this.startedAt = api.time;
        this.finishTime = null;
        this.load = [];
        this.tier = 0;
        this.lastTime = performance.now();
        this.frames = 0;
        this.hudClock = 0;
        this.fps = 0;
        this.resetPlayer(api);
        api.camera.follow();
    },
    resetPlayer(api) {
        const p = COURSE.platforms[this.stage];
        this.x = p.x;
        this.y = 0.92;
        this.z = p.z + 2.8;
        this.vy = 0;
        this.grounded = true;
        api.setPosition(this.x, this.y, this.z);
    },
    restart(api) {
        this.stage = 0;
        this.score = 0;
        this.falls = 0;
        this.finished = false;
        this.startedAt = api.time;
        this.finishTime = null;
        for (const shard of COURSE.shards) {
            shard.collected = false;
            api.setPosition(shard.x, shard.y, shard.z, shard.id);
        }
        this.resetPlayer(api);
    },
    onUpdate(dt, api) {
        for (let i = 0; i < 4; i++) {
            if (api.input.isKeyPressed('Digit' + (i + 1))) this.tier = i;
        }
        if (api.input.isKeyPressed('KeyR')) this.restart(api);
        const target = [0, 150, 500, 1200][this.tier];
        let budget = 60;
        while (this.load.length < target && budget-- > 0) {
            const n = this.load.length;
            const side = n % 2 ? 1 : -1;
            const obj = api.spawnObject(n % 3 ? 'sphere' : 'cube', {
                name: 'Load object ' + n,
                position: [side * (11 + (n % 13) * 1.15), -2 + (n % 9) * 0.65, 6 - ((n * 17) % 240)],
                scale: [0.38, 0.38, 0.38],
                castShadow: false, receiveShadow: false,
                material: { color: ['#28c9e8', '#a879ff', '#ffb454'][n % 3], emissive: '#10223a', emissiveIntensity: 0.4 }
            });
            if (obj) this.load.push(obj.id);
        }
        while (this.load.length > target && budget-- > 0) api.destroyObject(this.load.pop());
        for (let i = 0; i < COURSE.gates.length; i++) {
            const gate = COURSE.gates[i];
            gate.currentX = gate.x + Math.sin(api.time * 1.8 + i) * 2.25;
            api.setPosition(gate.currentX, 1.2, gate.z, gate.id);
        }
        if (!this.finished) {
            let dx = api.input.getAxis('KeyA', 'KeyD');
            let dz = api.input.getAxis('KeyW', 'KeyS');
            const direction = api.character.getMoveDirection(dx, dz);
            dx = direction.x;
            dz = direction.z;
            const length = Math.hypot(dx, dz);
            if (length > 1) { dx /= length; dz /= length; }
            if (api.input.isKeyPressed('Space') && this.grounded) {
                this.vy = 8.6;
                this.grounded = false;
            }
            const oldY = this.y;
            this.x += dx * 7.5 * dt;
            this.z += dz * 7.5 * dt;
            this.vy -= 22 * dt;
            this.y += this.vy * dt;
            this.grounded = false;
            for (let i = 0; i < COURSE.platforms.length; i++) {
                const p = COURSE.platforms[i];
                if (Math.abs(this.x - p.x) < 4.15 && Math.abs(this.z - p.z) < 4.15 &&
                    oldY >= 0.9 && this.y <= 0.9 && this.vy <= 0) {
                    this.y = 0.9;
                    this.vy = 0;
                    this.grounded = true;
                    if (i > this.stage) this.stage = i;
                    break;
                }
            }
            let fall = this.y < -6;
            for (const gate of COURSE.gates) {
                if (Math.abs(this.x - gate.currentX) < 1.45 && Math.abs(this.z - gate.z) < 0.7 &&
                    this.y < 2.25 && this.y > 0.3) fall = true;
            }
            if (fall) { this.falls++; this.resetPlayer(api); }
            for (const shard of COURSE.shards) {
                if (shard.collected) continue;
                if (Math.hypot(this.x - shard.x, this.y - shard.y, this.z - shard.z) < 1.05) {
                    shard.collected = true;
                    this.score++;
                    api.setPosition(0, -1000, 0, shard.id);
                }
            }
            api.setPosition(this.x, this.y, this.z);
            if (this.stage === COURSE.platforms.length - 1 && this.grounded) {
                this.finished = true;
                this.finishTime = api.time - this.startedAt;
            }
        }
        this.frames++;
        const now = performance.now();
        if (now - this.lastTime >= 1000) {
            this.fps = Math.round(this.frames * 1000 / (now - this.lastTime));
            this.frames = 0;
            this.lastTime = now;
        }
        this.hudClock += dt;
        if (this.hudClock >= 0.2) {
            this.hudClock = 0;
            const state = this.finished ? 'FINISH — R to replay' : 'Checkpoint ' + this.stage + '/' + (COURSE.platforms.length - 1);
            const seconds = this.finishTime ?? (api.time - this.startedAt);
            api.ui.setText('Score', state + ' | ' + seconds.toFixed(1) + 's | Shards ' + this.score + '/' + COURSE.shards.length + ' | Falls ' + this.falls);
            api.ui.setText('Performance', 'Load ' + (this.tier + 1) + '/4   |   Extra objects ' + this.load.length + '   |   ' + this.fps + ' FPS');
        }
    },
    onDestroy(api) { api.camera.stopFollow(); }
};`;

export function buildPrismRunProject() {
    const scene = {
        id: generateId('scn'), name: 'Prism Course',
        settings: {
            skyColor: '#101a32', ambientIntensity: 0.5, ambientColor: '#dce6ff',
            skyFill: 0.55, environmentEnabled: true, shadowsEnabled: true, gravity: -9.81,
            uiElements: [
                { id: 'prism_score', name: 'Score', type: 'Label', x: 12, y: 8, width: 410, height: 28, textColor: '#e2f6ff', visible: true, text: 'Checkpoint 0/18   |   Shards 0/51' },
                { id: 'prism_perf', name: 'Performance', type: 'Label', x: 12, y: 36, width: 410, height: 26, textColor: '#72e6ff', visible: true, text: 'Load 1/4' },
                { id: 'prism_controls', name: 'Controls', type: 'Label', x: 12, y: 62, width: 410, height: 26, textColor: '#c0b5ff', visible: true, text: 'WASD Move   Space Jump   R Restart   1–4 Load' }
            ]
        },
        entities: []
    };
    const add = (type, name, position, scale = [1,1,1], options = {}) => {
        const entity = {
            id: generateId('ent'), type, name, position, scale, rotation: [0,0,0],
            parentId: null, visible: true, locked: false, castShadow: false, receiveShadow: false,
            ...options
        };
        scene.entities.push(entity);
        return entity;
    };
    const course = add('folder', 'Course', [0,0,0]);
    const shards = add('folder', 'Shards', [0,0,0]);
    const skyline = add('folder', 'Skyline', [0,0,0]);
    const block = (name, pos, scale, color, parentId, extra = {}) =>
        add('cube', name, pos, scale, { parentId, material: { color, roughness: 0.55, metalness: 0.2 }, ...extra });
    const platforms = [], collectibles = [], gates = [];
    const colors = ['#345caa', '#5261bd', '#326d99'];
    for (let i = 0; i <= 18; i++) {
        const x = Math.round(Math.sin(i * 1.3) * 230) / 100;
        const z = -i * 12;
        platforms.push({ x, z });
        block('Platform ' + i, [x,0,z], [8,1,8], colors[i % 3], course.id, { receiveShadow: true });
        block('Rim ' + i, [x,-0.58,z], [8.2,0.16,8.2], '#22c8dd', course.id,
            { material: { color: '#22c8dd', emissive: '#126879', emissiveIntensity: 0.8 } });
        if (i > 0 && i < 18) {
            for (let j = 0; j < 3; j++) {
                const sx = x + (j - 1) * 1.65, sz = z + 1.8 - j * 1.8;
                const shard = add('sphere', 'Shard ' + i + '-' + j, [sx,1.35,sz], [0.55,0.75,0.55], {
                    parentId: shards.id, material: { color: '#ffd36b', emissive: '#9b5200', emissiveIntensity: 0.8 }
                });
                collectibles.push({ id: shard.id, x: sx, y: 1.35, z: sz });
            }
        }
        if (i > 1 && i < 18 && i % 3 === 0) {
            const gate = block('Moving barrier ' + i, [x,1.2,z], [2.2,1.4,0.5], '#ff718d', course.id,
                { material: { color: '#ff718d', emissive: '#661d32', emissiveIntensity: 0.7 } });
            gates.push({ id: gate.id, x, z });
        }
    }
    block('Finish marker', [platforms[18].x,1.1,platforms[18].z - 2.8], [5,1.2,0.4], '#65e8a9', course.id,
        { material: { color: '#65e8a9', emissive: '#176843', emissiveIntensity: 1 } });
    block('Horizon floor', [0,-9,-108], [110,1,270], '#172645', skyline.id, { receiveShadow: true });
    let seed = 41;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 150; i++) {
        const side = i % 2 ? 1 : -1;
        const x = side * (15 + random() * 32);
        const z = 12 - random() * 245;
        const height = 2 + random() * 12;
        block('Tower ' + i, [x,-8 + height / 2,z], [1.5 + random() * 3,height,1.5 + random() * 3],
            ['#263d69','#3c3371','#20576a'][i % 3], skyline.id);
    }
    add('directionalLight', 'Course Sun', [12,18,8], [1,1,1], {
        rotation: [-50,30,0], light: { color: '#fff1df', intensity: 2, castShadow: true }, castShadow: true
    });
    const scriptId = generateId('scr');
    add('sphere', 'Runner', [platforms[0].x,0.92,2.8], [0.8,0.8,0.8], {
        material: { color: '#58e7ff', emissive: '#146887', emissiveIntensity: 1.2, metalness: 0.4 },
        scripts: [scriptId], castShadow: true
    });
    const config = JSON.stringify({ platforms, shards: collectibles, gates });
    const script = { id: scriptId, name: 'PrismRunner.js', source: gameSource.replace('__COURSE__', config), updatedAt: Date.now() };
    return {
        id: generateId('proj'), name: 'Prism Run', activeSceneId: scene.id,
        scenes: [scene], scripts: [script], animations: { activeClipId: null, clips: [] },
        createdAt: Date.now(), updatedAt: Date.now()
    };
}

