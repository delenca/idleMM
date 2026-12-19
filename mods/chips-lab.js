(function chipsLabFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] chips and lab require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const CHIP_FN = '_customBlock_chipBonuses';
    const MAIN_FN = '_customBlock_MainframeBonus';
    const PATCH_FLAG = '__idleonChipsLabPatch';
    const GROUP = 'Global/Chips & Lab';
    const MULTIPLIER = 10;

    let chipsEnabled = false;
    let mainframeEnabled = false;
    let hooks = [];

    function findHolders(fnName) {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[fnName] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function wrap(fnName, handler) {
        for (const holder of findHolders(fnName)) {
            const current = holder[fnName];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                return handler(original, this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[fnName] = patched;
            hooks.push({ holder, fnName, original, patched });
        }
    }

    function ensurePatches() {
        wrap(CHIP_FN, (original, self, args) => {
            const result = original.apply(self, args);
            if (chipsEnabled) {
                const number = Number(result);
                if (Number.isFinite(number)) {
                    return number * MULTIPLIER;
                }
            }
            return result;
        });
        wrap(MAIN_FN, (original, self, args) => {
            const result = original.apply(self, args);
            if (mainframeEnabled) {
                const number = Number(result);
                if (Number.isFinite(number)) {
                    return number * MULTIPLIER;
                }
            }
            return result;
        });
        return hooks.length > 0;
    }

    function restorePatches() {
        for (const { holder, fnName, original, patched } of hooks) {
            const current = holder && holder[fnName];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[fnName] = original;
            }
        }
        hooks = [];
    }

    function maybeRestore() {
        if (!chipsEnabled && !mainframeEnabled) {
            restorePatches();
        }
    }

    function makeToggle({ featureName, commands, description, apply }) {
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
            status: () => [`${featureName}: ${enabled ? 'ON' : 'OFF'}`, `Toggle via F8 menu > Chips & Lab > ${featureName}`],
        });

        return () => {
            if (enabled) {
                apply(false);
                enabled = false;
            }
        };
    }

    const stopChips = makeToggle({
        featureName: 'Max Chip Bonuses',
        commands: ['maxchips', 'chips'],
        description: 'chip bonuses are multiplied by 10',
        apply(on) {
            chipsEnabled = on;
            if (on) {
                if (!ensurePatches()) {
                    chipsEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    const stopMainframe = makeToggle({
        featureName: 'Max Mainframe Bonuses',
        commands: ['maxmainframe', 'mainframe'],
        description: 'mainframe bonuses are multiplied by 10',
        apply(on) {
            mainframeEnabled = on;
            if (on) {
                if (!ensurePatches()) {
                    mainframeEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    api.onTick(() => {
        if (chipsEnabled || mainframeEnabled) {
            ensurePatches();
        }
    }, 1500);

    api.feature({
        name: 'Chips & Lab Tweaks',
        world: GROUP,
        setup() {
            api.log('Chips & Lab settings ready: F8 menu > Chips & Lab > Max Chip Bonuses / Max Mainframe Bonuses');
        },
    });

    api.onCleanup(() => {
        stopChips();
        stopMainframe();
        restorePatches();
    });
})();
