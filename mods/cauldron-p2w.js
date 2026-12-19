(function cauldronP2wFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] cauldron p2w requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const P2W_FN = '_customBlock_cauldronp2wbonuses';
    const PATCH_FLAG = '__idleonCauldronP2wPatch';
    const GROUP = 'Global/Alchemy';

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
            if (holder && typeof holder[P2W_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[P2W_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                if (enabled && String(args[0]) === 'CauldronCosts') {
                    return 0;
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[P2W_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[P2W_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[P2W_FN] = original;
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
            return `P2W liquid 1 cost: ${holder[P2W_FN]('CauldronCosts', 0, 0, 0)}`;
        } catch {
            return null;
        }
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            restorePatch();
            api.log('Free P2W Cauldron Upgrades disabled');
            return;
        }
        enabled = true;
        if (!ensurePatch()) {
            enabled = false;
            api.log('Cauldron P2W helper not available yet');
            return;
        }
        api.log('Free P2W Cauldron Upgrades enabled: P2W liquid upgrade costs are 0');
    }

    api.command('freep2w', toggle, 'free Cauldron P2W liquid upgrades', { world: GROUP });
    api.command('cauldronp2w', toggle, 'free Cauldron P2W liquid upgrades', { world: GROUP });
    api.menu('Free P2W Cauldron Upgrades', toggle, 'P2W liquid upgrade costs are 0', { world: GROUP });
    api.feature({
        name: 'Free P2W Cauldron Upgrades',
        world: GROUP,
        active: () => enabled,
        status() {
            const value = sample();
            return [
                `Free P2W Cauldron Upgrades: ${enabled ? 'ON' : 'OFF'}`,
                value === null ? '' : value,
                'Toggle via F8 menu > Free P2W Cauldron Upgrades',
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
