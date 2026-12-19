(function cookingMealsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] cooking meals require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const COOK_FN = '_customBlock_CookingR';
    const PATCH_FLAG = '__idleonCookingMealPatch';
    const GROUP = 'Global/Meals';
    const SPEED_MULTIPLIER = 1000;

    let freeEnabled = false;
    let instantEnabled = false;
    let hooks = [];

    function findHolders() {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[COOK_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[COOK_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                const type = String(args[0]);
                if (freeEnabled && type === 'CookingMenuMealCosts') {
                    return 0;
                }
                const result = original.apply(this, args);
                if (instantEnabled && type === 'CookingSPEED') {
                    const number = Number(result);
                    if (Number.isFinite(number)) {
                        return number * SPEED_MULTIPLIER;
                    }
                }
                return result;
            };
            patched[PATCH_FLAG] = true;
            holder[COOK_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[COOK_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[COOK_FN] = original;
            }
        }
        hooks = [];
    }

    function maybeRestore() {
        if (!freeEnabled && !instantEnabled) {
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
                    `Toggle via F8 menu > Meals > ${featureName}`,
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
        featureName: 'Free Meal Upgrades',
        commands: ['freemeals', 'freemeal'],
        description: 'meal upgrades cost nothing',
        sample() {
            const holder = findHolders()[0];
            if (!holder) {
                return null;
            }
            try {
                return `Meal 1 upgrade cost: ${holder[COOK_FN]('CookingMenuMealCosts', 0, 0)}`;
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
            maybeRestore();
            return true;
        },
    });

    const stopInstant = makeToggle({
        featureName: 'Instant Meals',
        commands: ['instantmeals', 'fastcooking'],
        description: 'cooking speed is multiplied so meals finish instantly',
        sample() {
            const holder = findHolders()[0];
            if (!holder) {
                return null;
            }
            try {
                return `Cooking speed: ${holder[COOK_FN]('CookingSPEED', 0, 0)}`;
            } catch {
                return null;
            }
        },
        apply(on) {
            instantEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    instantEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    api.onTick(() => {
        if (freeEnabled || instantEnabled) {
            ensurePatch();
        }
    }, 1500);

    api.feature({
        name: 'Meal Tweaks',
        world: GROUP,
        setup() {
            api.log('Cooking meal settings ready: F8 menu > Meals > Free Meal Upgrades / Instant Meals');
        },
    });

    api.onCleanup(() => {
        stopFree();
        stopInstant();
        restorePatch();
    });
})();
