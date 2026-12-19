(function oreMunchFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] ore munch upgrades require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const MUNCH_FN = '_customBlock_OreMunch';
    const PATCH_FLAG = '__idleonOreMunchFreePatch';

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
            if (holder && typeof holder[MUNCH_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[MUNCH_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                if (enabled) {
                    const type = String(args[0]);
                    // The affordability check gates the upgrade button; the
                    // cost quantity is what gets removed from your ore.
                    if (type === 'CanWeAfford') {
                        return 1;
                    }
                    if (type === 'CostQTY') {
                        return 0;
                    }
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[MUNCH_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[MUNCH_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[MUNCH_FN] = original;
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
            const cost = holder[MUNCH_FN]('CostQTY', 0, 0);
            const afford = holder[MUNCH_FN]('CanWeAfford', 0, 0);
            return `Upgrade 1 cost / affordable: ${cost} / ${afford}`;
        } catch {
            return null;
        }
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            restorePatch();
            api.log('Free Ore Munch Upgrades disabled');
            return;
        }
        enabled = true;
        if (!ensurePatch()) {
            enabled = false;
            api.log('Ore Munch upgrade helper not available yet');
            return;
        }
        api.log('Free Ore Munch Upgrades enabled: Mining NPC upgrades cost nothing on every Miningz map');
    }

    api.command('freeoremunch', toggle, 'free Mining NPC upgrades on all Miningz maps', { world: 'all' });
    api.command('oremunch', toggle, 'free Mining NPC upgrades on all Miningz maps', { world: 'all' });
    api.menu('Free Ore Munch Upgrades', toggle, 'free Mining NPC upgrades on all Miningz maps', { world: 'all' });
    api.feature({
        name: 'Free Ore Munch Upgrades',
        world: 'all',
        active: () => enabled,
        status() {
            const value = sample();
            return [
                `Free Ore Munch Upgrades: ${enabled ? 'ON' : 'OFF'}`,
                value === null ? '' : value,
                'Toggle via F8 menu > Free Ore Munch Upgrades',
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
