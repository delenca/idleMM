(function sailingCaptainsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] sailing captains require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const SAILING_FN = '_customBlock_Sailing';
    const PATCH_FLAG = '__idleonCaptainPatch';
    const STAT_VALUE = 1000;
    const STAT_MULTI = 10;

    let freeEnabled = false;
    let maxEnabled = false;
    let hooks = [];
    let captainSnapshot = null;

    function findHolders() {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[SAILING_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[SAILING_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                if (freeEnabled && String(args[0]) === 'BuyCaptainCost') {
                    return 0;
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[SAILING_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[SAILING_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[SAILING_FN] = original;
            }
        }
        hooks = [];
    }

    function applyMaxStats() {
        const gga = api.getGGA();
        const captains = gga && gga.Captains;
        if (!Array.isArray(captains)) {
            return false;
        }
        if (!captainSnapshot) {
            captainSnapshot = new Map();
        }
        for (let index = 0; index < captains.length; index += 1) {
            const captain = captains[index];
            if (!Array.isArray(captain)) {
                continue;
            }
            if (!captainSnapshot.has(index)) {
                captainSnapshot.set(index, [captain[3], captain[5], captain[6]]);
            }
            if (Number(captain[3]) < STAT_VALUE) {
                captain[3] = STAT_VALUE;
            }
            if (Number(captain[5]) < STAT_MULTI) {
                captain[5] = STAT_MULTI;
            }
            if (Number(captain[6]) < STAT_MULTI) {
                captain[6] = STAT_MULTI;
            }
        }
        return true;
    }

    function restoreMaxStats() {
        const gga = api.getGGA();
        const captains = gga && gga.Captains;
        if (Array.isArray(captains) && captainSnapshot) {
            for (const [index, saved] of captainSnapshot) {
                const captain = captains[index];
                if (Array.isArray(captain) && Array.isArray(saved)) {
                    captain[3] = saved[0];
                    captain[5] = saved[1];
                    captain[6] = saved[2];
                }
            }
        }
        captainSnapshot = null;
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
            api.command(command, toggle, description, { world: 'W5' });
        }
        api.menu(featureName, toggle, description, { world: 'W5' });
        api.feature({
            name: featureName,
            world: 'W5',
            active: () => enabled,
            status() {
                const value = sample();
                return [
                    `${featureName}: ${enabled ? 'ON' : 'OFF'}`,
                    value === null ? '' : String(value),
                    `Toggle via F8 menu > ${featureName}`,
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

    const stopFree = makeToggle({
        featureName: 'Free Captain Rerolls',
        commands: ['freecaptainroll', 'captainreroll'],
        description: 'captain purchases and rerolls cost nothing',
        sample() {
            const holder = findHolders()[0];
            if (!holder) {
                return null;
            }
            try {
                return `Captain cost: ${holder[SAILING_FN]('BuyCaptainCost', 0, 0)}`;
            } catch {
                return null;
            }
        },
        apply(on) {
            freeEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    freeEnabled = false;
                    return false;
                }
                return true;
            }
            if (!maxEnabled) {
                restorePatch();
            }
            return true;
        },
    });

    const stopMax = makeToggle({
        featureName: 'Max Captain Stats',
        commands: ['maxcaptains', 'captainstats'],
        description: 'every captain has a high stat value and multipliers',
        sample() {
            const gga = api.getGGA();
            const captain = gga && Array.isArray(gga.Captains) ? gga.Captains[0] : null;
            return Array.isArray(captain) ? `Captain 1 stat / multi: ${captain[3]} / ${captain[5]}` : null;
        },
        apply(on) {
            maxEnabled = on;
            if (on) {
                if (!applyMaxStats()) {
                    maxEnabled = false;
                    return false;
                }
                return true;
            }
            restoreMaxStats();
            if (!freeEnabled) {
                restorePatch();
            }
            return true;
        },
    });

    api.onTick(() => {
        if (freeEnabled) {
            ensurePatch();
        }
        if (maxEnabled) {
            applyMaxStats();
        }
    }, 1500);

    api.feature({
        name: 'Sailing Captains',
        world: 'W5',
        setup() {
            api.log('Sailing captain settings ready: F8 menu > Free Captain Rerolls / Max Captain Stats');
        },
    });

    api.onCleanup(() => {
        stopFree();
        stopMax();
        restorePatch();
        restoreMaxStats();
    });
})();
