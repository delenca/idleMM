(function windwalkerFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] windwalker features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const WW_FN = '_customBlock_Windwalker';
    const PATCH_FLAG = '__idleonWindwalkerPatch';
    const GROUP = 'Global/Windwalker';

    let compassEnabled = false;
    let tempestEnabled = false;
    let hooks = [];

    function findHolders() {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[WW_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[WW_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                const type = String(args[0]);
                if (compassEnabled && type === 'CompassUpgCost') {
                    return 0;
                }
                if (tempestEnabled && type === 'CompassTempest') {
                    return 1;
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[WW_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[WW_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[WW_FN] = original;
            }
        }
        hooks = [];
    }

    function maybeRestore() {
        if (!compassEnabled && !tempestEnabled) {
            restorePatch();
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
                    `Toggle via F8 menu > Windwalker > ${featureName}`,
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

    const stopCompass = makeToggle({
        featureName: 'Free Compass Upgrades',
        commands: ['freecompass', 'compassfree'],
        description: 'Windwalker Compass upgrades cost nothing',
        sample() {
            const holder = findHolders()[0];
            if (!holder) {
                return null;
            }
            try {
                return `Compass upgrade 1 cost: ${holder[WW_FN]('CompassUpgCost', 0, 0)}`;
            } catch {
                return null;
            }
        },
        apply(on) {
            compassEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    compassEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    const stopTempest = makeToggle({
        featureName: 'Always Tempest',
        commands: ['alwaystempest', 'tempestform'],
        description: 'the Tempest form is always active',
        sample() {
            const holder = findHolders()[0];
            if (!holder) {
                return null;
            }
            try {
                return `Compass Tempest: ${holder[WW_FN]('CompassTempest', 0, 0)}`;
            } catch {
                return null;
            }
        },
        apply(on) {
            tempestEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    tempestEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    api.onTick(() => {
        if (compassEnabled || tempestEnabled) {
            ensurePatch();
        }
    }, 1500);

    api.feature({
        name: 'Windwalker Tweaks',
        world: GROUP,
        setup() {
            api.log('Windwalker settings ready: F8 menu > Windwalker > Free Compass Upgrades / Always Tempest');
        },
    });

    api.onCleanup(() => {
        stopCompass();
        stopTempest();
        restorePatch();
    });
})();
