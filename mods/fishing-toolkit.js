(function fishingToolkitFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] fishing toolkit requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const TOOLKIT_FN = '_customBlock_FishingToolkit';
    const PATCH_FLAG = '__idleonFishingToolkitPatch';
    const GROUP = 'Global/Fishing';
    const STAT_MULTIPLIER = 10;

    let enabled = false;
    let hooks = [];

    function findHolders() {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[TOOLKIT_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[TOOLKIT_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                const result = original.apply(this, args);
                const type = String(args[0]);
                if (enabled && (type === 'POW' || type === 'SPEED')) {
                    const number = Number(result);
                    if (Number.isFinite(number)) {
                        return number * STAT_MULTIPLIER;
                    }
                }
                return result;
            };
            patched[PATCH_FLAG] = true;
            holder[TOOLKIT_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[TOOLKIT_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[TOOLKIT_FN] = original;
            }
        }
        hooks = [];
    }

    function sample() {
        const holder = findHolders()[0];
        if (!holder) {
            return null;
        }
        try {
            return `POW / SPEED: ${holder[TOOLKIT_FN]('POW')} / ${holder[TOOLKIT_FN]('SPEED')}`;
        } catch {
            return null;
        }
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            restorePatch();
            api.log('Max Fishing Power & Speed disabled');
            return;
        }
        enabled = true;
        if (!ensurePatch()) {
            enabled = false;
            api.log('Fishing toolkit helper not available yet');
            return;
        }
        api.log('Max Fishing Power & Speed enabled: POW and SPEED are multiplied by 10');
    }

    api.command('maxfishing', toggle, 'multiply fishing power and speed', { world: GROUP });
    api.command('fishingtoolkit', toggle, 'multiply fishing power and speed', { world: GROUP });
    api.menu('Max Fishing Power & Speed', toggle, 'fishing POW and SPEED are multiplied by 10', { world: GROUP });
    api.feature({
        name: 'Max Fishing Power & Speed',
        world: GROUP,
        active: () => enabled,
        status() {
            const value = sample();
            return [
                `Max Fishing Power & Speed: ${enabled ? 'ON' : 'OFF'}`,
                value === null ? '' : value,
                'Toggle via F8 menu > Fishing > Max Fishing Power & Speed',
            ];
        },
    });

    api.onTick(() => {
        if (enabled) {
            ensurePatch();
        }
    }, 1500);

    api.onCleanup(() => {
        enabled = false;
        restorePatch();
    });
})();
