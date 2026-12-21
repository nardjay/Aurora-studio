import assert from 'node:assert/strict';
import { buildPizzaTycoonProject } from '../src/core/PizzaTycoonProject.js';

const project = buildPizzaTycoonProject();
const scene = project.scenes[0];
const controller = scene.entities.find(entity => entity.name === 'Pizza Tycoon Controller');
const script = project.scripts.find(item => item.id === controller?.scripts?.[0]);
const gameModule = await import(`data:text/javascript;base64,${Buffer.from(script.source).toString('base64')}`);
assert.equal(typeof gameModule.default.onUpdate, 'function', 'embedded pizza game script parses with runtime hooks');
const ui = scene.settings.uiElements;

assert.equal(project.name, 'Pizza Tycoon');
assert.ok(scene.entities.length >= 60, 'the sample includes a built pizzeria scene');
assert.ok(controller, 'the runtime controller exists in the scene');
assert.ok(script?.source.includes('api.spawnObject'), 'the game exercises runtime object spawning');
assert.ok(script?.source.includes('api.destroyObject'), 'the game cleans up sold products');
assert.ok(script?.source.includes("api.ui.onClick('buySpeed'"), 'the shop uses runtime UI click events');
assert.ok(ui.some(element => element.name === 'Cash'), 'the game includes a cash HUD');
assert.ok(ui.some(element => element.id === 'buyOven' && element.type === 'Button'), 'the game includes a pizza oven purchase button');
assert.ok(ui.some(element => element.id === 'buyValue' && element.type === 'Button'), 'the game includes a premium topping upgrade');
assert.ok(script.source.includes("part('cylinder', 'Golden pizza crust'"), 'pizzas are built from visible crust and topping pieces');
const character = scene.entities.find(entity => entity.name === 'Pizza Chef');
const characterScript = project.scripts.find(item => item.id === character?.scripts?.[0]);
const characterModule = await import(`data:text/javascript;base64,${Buffer.from(characterScript.source).toString('base64')}`);
assert.ok(character?.physics?.enabled, 'the game includes a physics-enabled player character');
assert.deepEqual(character.scale, [0.26, 0.26, 0.26], 'the pizza chef is scaled down to a compact, human-sized silhouette');
assert.ok(scene.entities.some(entity => entity.parentId === character.id && entity.type === 'sphere' && entity.name === 'Head'), 'the chef model uses rounded forms instead of an all-cube silhouette');
assert.ok(scene.entities.some(entity => entity.name === 'Chef Hat Puff') && scene.entities.some(entity => entity.name === 'Apron pocket'), 'the chef has recognizable uniform details');
assert.ok(characterScript?.source.includes('api.character.getMoveDirection'), 'the character supports camera-relative movement');
assert.equal(typeof characterModule.default.onCollision, 'function', 'the character responds to water and ladder trigger events');
assert.ok(characterScript.source.includes('Water Swim Zone') && characterScript.source.includes('Chef Climb Zone'), 'the character has swim and climb movement states');
assert.ok(characterScript.source.includes('Math.exp(-dt * 13)'), 'pose transitions use frame-rate independent smoothing');
assert.ok(scene.entities.find(entity => entity.name === 'Water Swim Zone')?.physics?.collider?.isTrigger, 'the pizzeria includes a swim trigger volume');
assert.ok(scene.entities.find(entity => entity.name === 'Chef Climb Zone')?.physics?.collider?.isTrigger, 'the pizzeria includes a climbing trigger volume');
assert.ok(script.source.includes('api.physics.setCollisionEnabled'), 'the in-game collision toggle controls the player collider');
assert.ok(ui.some(element => element.id === 'collisionToggle' && element.type === 'Button'), 'the game exposes a collision on/off button');
const plot = scene.entities.find(entity => entity.name === 'Pizzeria floor');
assert.ok(plot?.physics?.enabled, 'the factory floor has a static collider');
assert.deepEqual(plot.physics.collider.size, [1, 1, 1], 'primitive mesh scale determines floor collider dimensions without double-scaling');
assert.equal(project.animations.clips[0]?.name, 'Pizza Chef · Relaxed Idle', 'a pizza chef idle animation preset is included');
for (const preset of ['Walk Cycle', 'Run Cycle', 'Swimming', 'Ladder Climb', 'Jump']) {
    assert.ok(project.animations.clips.some(clip => clip.name.includes(preset)), `the animation library includes ${preset}`);
}
assert.ok(project.animations.clips[0].tracks.some(track => track.entityId === scene.entities.find(entity => entity.name === 'Head')?.id),
    'the idle preset animates the character head');

console.log('PASS pizza-tycoon.test.js');
