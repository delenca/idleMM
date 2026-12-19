(function royalGFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] royal g features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const ROYAL_FN = '_customBlock_RoyalG';
    const PATCH_FLAG = '__idleonRoyalGPatch';
    const GROUP = 'Global/Royal G';
    const FREE_TYPES = new Set(['ArmoryUpgCost', 'OutpostCost', 'SF_costo']);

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
            if (holder && typeof holder[ROYAL_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[ROYAL_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                if (enabled) {
                    const type = String(args[0]);
                    if (FREE_TYPES.has(type)) {
                        return 0;
                    }
                    if (type === 'Statue_CanAfford') {
                        return 1;
                    }
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[ROYAL_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[ROYAL_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[ROYAL_FN] = original;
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
            return `Armory upgrade 1 cost: ${holder[ROYAL_FN]('ArmoryUpgCost', 0, 0)}`;
        } catch {
            return null;
        }
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            restorePatch();
            api.log('Free Royal Upgrades disabled');
            return;
        }
        enabled = true;
        if (!ensurePatch()) {
            enabled = false;
            api.log('Royal G helper not available yet');
            return;
        }
        api.log('Free Royal Upgrades enabled: armory, outpost and support upgrades are free');
    }

    api.command('freeroyal', toggle, 'free Royal G upgrades', { world: GROUP });
    api.command('royalgfree', toggle, 'free Royal G upgrades', { world: GROUP });
    api.menu('Free Royal Upgrades', toggle, 'armory, outpost and support upgrades cost nothing', { world: GROUP });
    api.feature({
        name: 'Free Royal Upgrades',
        world: GROUP,
        active: () => enabled,
        status() {
            const value = sample();
            return [
                `Free Royal Upgrades: ${enabled ? 'ON' : 'OFF'}`,
                value === null ? '' : value,
                'Toggle via F8 menu > Royal G > Free Royal Upgrades',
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
