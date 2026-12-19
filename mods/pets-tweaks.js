(function petsTweaksFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] pet tweaks require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const BREEDING_FN = '_customBlock_Breeding';
    const PET_FN = '_customBlock_PetStuff';
    const PATCH_FLAG = '__idleonPetTweaksPatch';
    const GROUP = 'Global/Pets';

    let eggEnabled = false;
    let geneEnabled = false;
    let trekEnabled = false;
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
        wrap(BREEDING_FN, (original, self, args) => {
            const type = String(args[0]);
            if (eggEnabled) {
                if (type === 'TotalTimeForEgg') {
                    return 0.01;
                }
                if (type === 'TotalBreedChance') {
                    return 100;
                }
            }
            return original.apply(self, args);
        });
        wrap(PET_FN, (original, self, args) => {
            const type = String(args[0]);
            const result = original.apply(self, args);
            if (geneEnabled) {
                if (type === 'GeneFillRate') {
                    const number = Number(result);
                    if (Number.isFinite(number)) {
                        return number * 100;
                    }
                }
                if (type === 'StartingGeneFill') {
                    return 100;
                }
            }
            if (trekEnabled) {
                if (type === 'TotalTrekkingHR') {
                    const number = Number(result);
                    if (Number.isFinite(number)) {
                        return number * 100;
                    }
                }
                if (type === 'DontResetTrekProgChance') {
                    return 100;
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
        if (!eggEnabled && !geneEnabled && !trekEnabled) {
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
        api.feature({ name: featureName, world: GROUP, active: () => enabled, status: () => [`${featureName}: ${enabled ? 'ON' : 'OFF'}`, `Toggle via F8 menu > Pets > ${featureName}`] });

        return () => {
            if (enabled) {
                apply(false);
                enabled = false;
            }
        };
    }

    const stopEgg = makeToggle({
        featureName: 'Instant Egg Hatch',
        commands: ['instantagegg', 'fastbreed'],
        description: 'eggs hatch almost instantly and breeding always succeeds',
        apply(on) {
            eggEnabled = on;
            if (on) {
                if (!ensurePatches()) {
                    eggEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    const stopGene = makeToggle({
        featureName: 'Instant Gene Fill',
        commands: ['instantgenes', 'fastgenes'],
        description: 'pet genes fill almost instantly',
        apply(on) {
            geneEnabled = on;
            if (on) {
                if (!ensurePatches()) {
                    geneEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    const stopTrek = makeToggle({
        featureName: 'Instant Trekking',
        commands: ['instanttrek', 'fasttrek'],
        description: 'pet Trekking progress is 100x faster and never resets',
        apply(on) {
            trekEnabled = on;
            if (on) {
                if (!ensurePatches()) {
                    trekEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    api.onTick(() => {
        if (eggEnabled || geneEnabled || trekEnabled) {
            ensurePatches();
        }
    }, 1500);

    api.feature({
        name: 'Pet Tweaks',
        world: GROUP,
        setup() {
            api.log('Pet settings ready: F8 menu > Pets > Instant Egg Hatch / Instant Gene Fill / Instant Trekking');
        },
    });

    api.onCleanup(() => {
        stopEgg();
        stopGene();
        stopTrek();
        restorePatches();
    });
})();
