(function gameSpeedFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] game speed requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const SPEED_KEY = 'idleon-mod-game-speed';
    const MAX_SPEED = 10;

    let speed = readStoredSpeed();
    let lastSpeed = speed > 1 ? speed : 3;

    function readStoredSpeed() {
        try {
            const stored = Number(window.localStorage.getItem(SPEED_KEY));
            if (Number.isFinite(stored) && stored >= 1) {
                return Math.min(MAX_SPEED, stored);
            }
        } catch {
            // localStorage can be unavailable; fall back to normal speed.
        }
        return 1;
    }

    function setSpeed(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return speed;
        }
        speed = Math.max(1, Math.min(MAX_SPEED, Math.round(number * 100) / 100));
        window.__idleonModGameSpeed = speed;
        try {
            window.localStorage.setItem(SPEED_KEY, String(speed));
        } catch {
            // Ignore unavailable storage.
        }
        return speed;
    }

    window.__idleonModGameSpeed = speed;

    api.command('gamespeed', (args) => {
        const text = String(args || '').trim();
        if (text) {
            setSpeed(text);
        }
        api.log(`Game Speed: x${speed}${speed > 1 ? '' : ' (normal)'}`);
    }, 'set the game speed multiplier (gamespeed 3)', { world: 'all' });
    api.menu('Game Speed', () => {
        if (speed > 1) {
            lastSpeed = speed;
            setSpeed(1);
            api.log(`Game Speed disabled (saved x${lastSpeed})`);
        } else {
            setSpeed(lastSpeed);
            api.log(`Game Speed enabled: x${lastSpeed}`);
        }
    }, 'click to toggle; input sets the game speed multiplier', {
        world: 'all',
        control: 'number',
        min: 1,
        max: MAX_SPEED,
        step: 0.5,
        getValue: () => speed,
        setValue: setSpeed,
        format: (value) => `x${value}`,
    });
    api.feature({
        name: 'Game Speed',
        world: 'all',
        active: () => speed > 1,
        status() {
            return [
                `Game Speed: ${speed > 1 ? `x${speed}` : 'normal'}`,
                'The whole game runs faster (delta time is scaled)',
                'Set via F8 menu > Game Speed or "gamespeed 3"',
            ];
        },
    });
})();
