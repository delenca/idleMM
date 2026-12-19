(function keychainsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] keychains require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const KEYCHAIN_FN = '_customBlock_keychainn';
    const PATCH_FLAG = '__idleonKeychainPatch';
    const GROUP = 'Global/Keychains';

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
            if (holder && typeof holder[KEYCHAIN_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function bestStat(keychains, index) {
        const row = keychains && keychains[index];
        if (!Array.isArray(row)) {
            return null;
        }
        const values = [Number(row[2]), Number(row[3]), Number(row[4])].filter((value) => Number.isFinite(value));
        return values.length ? Math.max(...values) : null;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[KEYCHAIN_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                const result = original.apply(this, args);
                if (enabled) {
                    const gga = api.getGGA();
                    const lists = api.getCList();
                    const dnsm = gga && gga.DNSM && gga.DNSM.h;
                    const keychains = lists && lists.DungKEYCHAINS;
                    const generated = dnsm && dnsm.GenKeychainzL;
                    if (dnsm && Array.isArray(generated) && Array.isArray(keychains)) {
                        const first = bestStat(keychains, Number(dnsm.GenKeychainzDN));
                        const second = bestStat(keychains, Number(dnsm.GenKeychainzDN2));
                        if (first !== null) {
                            generated[2] = first;
                        }
                        if (second !== null) {
                            generated[4] = second;
                        }
                    }
                }
                return result;
            };
            patched[PATCH_FLAG] = true;
            holder[KEYCHAIN_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[KEYCHAIN_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[KEYCHAIN_FN] = original;
            }
        }
        hooks = [];
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            restorePatch();
            api.log('Best Keychain Rolls disabled');
            return;
        }
        enabled = true;
        if (!ensurePatch()) {
            enabled = false;
            api.log('Keychain helper not available yet');
            return;
        }
        api.log('Best Keychain Rolls enabled: every generated keychain rolls its best stats');
    }

    api.command('bestkeychains', toggle, 'keychains always roll their best stats', { world: GROUP });
    api.command('keychainrolls', toggle, 'keychains always roll their best stats', { world: GROUP });
    api.menu('Best Keychain Rolls', toggle, 'keychains always roll their best stats', { world: GROUP });
    api.feature({
        name: 'Best Keychain Rolls',
        world: GROUP,
        active: () => enabled,
        status() {
            return [
                `Best Keychain Rolls: ${enabled ? 'ON' : 'OFF'}`,
                'Both keychain stats use the highest value of their item',
                'Toggle via F8 menu > Keychains > Best Keychain Rolls',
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
