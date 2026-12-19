(function shrinesFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] shrine features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const WORKBENCH_FN = '_customBlock_WorkbenchStuff';
    const PATCH_FLAG = '__idleonShrinePatch';
    const GROUP = 'Global/Shrines';
    const FAST_HOURS = 0.01;

    let allMapsEnabled = false;
    let fastEnabled = false;
    let hooks = [];

    function findHolders() {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[WORKBENCH_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[WORKBENCH_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                if (fastEnabled && String(args[0]) === 'ShrineHrREQ') {
                    // Never 0: the level-up loop would never terminate.
                    return Math.min(Number(original.apply(this, args)) || FAST_HOURS, FAST_HOURS);
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[WORKBENCH_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[WORKBENCH_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[WORKBENCH_FN] = original;
            }
        }
        hooks = [];
    }

    function clearShrineCache() {
        const gga = api.getGGA();
        const dnsm = gga && gga.DNSM && gga.DNSM.h;
        if (dnsm && Object.prototype.hasOwnProperty.call(dnsm, 'ShrineStuffz723')) {
            delete dnsm.ShrineStuffz723;
        }
    }

    function makeToggle({ featureName, commands, description, sample, apply }) {
        let enabled = false;

        function toggle() {
            if (enabled) {
                apply(false);
                enabled = false;
                api.log(`${featureName} disabled`);
                return;
            }
            if (!apply(true)) {
                return;
            }
            enabled = true;
            api.log(`${featureName} enabled`);
        }

        for (const command of commands) {
            api.command(command, toggle, description, { world: GROUP });
        }
        api.menu(featureName, toggle, description, { world: GROUP });
        api.feature({
            name: featureName,
            world: GROUP,
            active: () => enabled,
            status() {
                const value = sample();
                return [
                    `${featureName}: ${enabled ? 'ON' : 'OFF'}`,
                    value === null ? '' : String(value),
                    `Toggle via F8 menu > Shrines > ${featureName}`,
                ];
            },
        });

        return () => {
            if (enabled) {
                apply(false);
                enabled = false;
            }
        };
    }

    const stopAllMaps = makeToggle({
        featureName: 'Max Shrine Effects (All Maps)',
        commands: ['allshrines', 'shrineallmaps'],
        description: 'shrine effects apply on every map',
        sample() {
            const gga = api.getGGA();
            const shrines = gga && gga.ShrineInfo;
            return shrines ? `Shrine 1 map / level: ${shrines[0][0]} / ${shrines[0][3]}` : null;
        },
        apply(on) {
            allMapsEnabled = on;
            if (on) {
                window.__idleonModShrineAllMaps = true;
                clearShrineCache();
            } else {
                delete window.__idleonModShrineAllMaps;
                clearShrineCache();
            }
            return true;
        },
    });

    const stopFast = makeToggle({
        featureName: 'Free Shrine Upgrades',
        commands: ['freeshrine', 'fastshrines'],
        description: 'shrines level up almost instantly',
        sample() {
            const holder = findHolders()[0];
            if (!holder) {
                return null;
            }
            try {
                return `Hours for next level: ${holder[WORKBENCH_FN]('ShrineHrREQ', 1, 0)}`;
            } catch {
                return null;
            }
        },
        apply(on) {
            fastEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    fastEnabled = false;
                    return false;
                }
                return true;
            }
            restorePatch();
            return true;
        },
    });

    api.onTick(() => {
        if (allMapsEnabled) {
            clearShrineCache();
        }
        if (fastEnabled) {
            ensurePatch();
        }
    }, 1500);

    api.feature({
        name: 'Shrine Tweaks',
        world: GROUP,
        setup() {
            api.log('Shrine settings ready: F8 menu > Shrines > Max Shrine Effects (All Maps) / Free Shrine Upgrades');
        },
    });

    api.onCleanup(() => {
        stopAllMaps();
        stopFast();
        restorePatch();
    });
})();
