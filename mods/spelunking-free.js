(function spelunkingFreeFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] spelunking freebies require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOLDER_KEY = 'scripts.ActorEvents_579';
    const SPELUNK_FLAG = '__idleonFreeSpelunkShopPatch';

    let enabled = false;
    let original = null;
    let patched = null;

    function getHolder() {
        const game = api.getGame();
        return (game && game[HOLDER_KEY]) || null;
    }

    function safeCall(holder, name, args) {
        if (!holder || typeof holder[name] !== 'function') {
            return null;
        }
        try {
            return holder[name](...args);
        } catch {
            return null;
        }
    }

    function ensurePatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_Spelunk;
        if (!holder || typeof current !== 'function') {
            api.log('Spelunking cost function not available yet');
            return false;
        }
        if (current[SPELUNK_FLAG]) {
            return true;
        }

        original = current;
        patched = function (...args) {
            if (enabled && String(args[0]) === 'ShopUpgCost') {
                return 0;
            }
            return original.apply(this, args);
        };
        patched[SPELUNK_FLAG] = true;
        holder._customBlock_Spelunk = patched;
        return true;
    }

    function restorePatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_Spelunk;
        if (holder && original && (current === patched || (current && current[SPELUNK_FLAG]))) {
            holder._customBlock_Spelunk = original;
        }
        original = null;
        patched = null;
    }

    function sample() {
        return safeCall(getHolder(), '_customBlock_Spelunk', ['ShopUpgCost', 0, 0]);
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            restorePatch();
            api.log('Free Spelunking Upgrades disabled');
            return;
        }
        enabled = true;
        if (!ensurePatch()) {
            enabled = false;
            return;
        }
        api.log('Free Spelunking Upgrades enabled: every Spelunking shop upgrade costs 0 amber');
    }

    api.command('freespelunk', toggle, 'free World 7 Spelunking shop upgrades', { world: 'W7' });
    api.command('freespelunking', toggle, 'free World 7 Spelunking shop upgrades', { world: 'W7' });
    api.menu('Free Spelunking Upgrades', toggle, 'every Spelunking shop upgrade costs 0 amber', { world: 'W7' });
    api.feature({
        name: 'Free Spelunking Upgrades',
        world: 'W7',
        active: () => enabled,
        status() {
            const cost = sample();
            return [
                `Free Spelunking Upgrades: ${enabled ? 'ON' : 'OFF'}`,
                cost === null ? '' : `Shop upgrade 1 cost: ${cost}`,
                'Toggle via F8 menu > Free Spelunking Upgrades',
            ];
        },
    });

    api.onCleanup(() => {
        enabled = false;
        restorePatch();
    });
})();
