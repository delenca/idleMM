(function prayerCursesFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] prayer curses require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const PRAYER_FN = '_customBlock_prayersReal';
    const PATCH_FLAG = '__idleonNoPrayerCursePatch';
    const CURSE_TYPE = 1;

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
            if (holder && typeof holder[PRAYER_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[PRAYER_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                // prayersReal(id, 0) is the blessing value, (id, 1) the curse.
                if (enabled && Number(args[1]) === CURSE_TYPE) {
                    return 0;
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[PRAYER_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[PRAYER_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[PRAYER_FN] = original;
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
            const blessing = holder[PRAYER_FN](1, 0);
            const curse = holder[PRAYER_FN](1, 1);
            return `Prayer 2 blessing / curse: ${blessing} / ${curse}`;
        } catch {
            return null;
        }
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            restorePatch();
            api.log('No Prayer Curses disabled');
            return;
        }
        enabled = true;
        if (!ensurePatch()) {
            enabled = false;
            api.log('Prayer helper not available yet');
            return;
        }
        api.log('No Prayer Curses enabled: prayer penalties are 0');
    }

    api.command('noprayercurses', toggle, 'remove prayer curses and penalties', { world: 'W3' });
    api.command('prayercurses', toggle, 'remove prayer curses and penalties', { world: 'W3' });
    api.menu('No Prayer Curses', toggle, 'prayers keep their bonus but lose their penalty', { world: 'W3' });
    api.feature({
        name: 'No Prayer Curses',
        world: 'W3',
        active: () => enabled,
        status() {
            const value = sample();
            return [
                `No Prayer Curses: ${enabled ? 'ON' : 'OFF'}`,
                value === null ? '' : value,
                'Toggle via F8 menu > No Prayer Curses',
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
