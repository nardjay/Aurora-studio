export default {
    speed: 60,
    onStart(api) {
        api.log('Rotator script attached to ' + api.name);
    },
    onUpdate(dt, api) {
        api.rotate(0, this.speed * dt, 0);
        const mx = api.input.getAxis('moveLeft', 'moveRight');
        if (mx !== 0) {
            api.translate(mx * 3 * dt, 0, 0);
        }
    }
};
