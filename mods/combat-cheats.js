(function combatCheatsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] combat cheats require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const GROUP = 'Global/Combat';
    const PATCH_FLAG = '__idleonCombatCheatPatch';

    let foodEnabled = false;
    let critEnabled = false;
    let foodMultiplier = 1;
    let critDamageMultiplier = 1;
    let damageMultiplier = 1;
    let dropMultiplier = 1;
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

    function scale(value, multiplier) {
        const number = Number(value);
        return Number.isFinite(number) ? number * multiplier : value;
    }

    function ensurePatches() {
        wrap('_customBlock_ConsumeFoods', (original, self, args) => (foodEnabled ? 0 : original.apply(self, args)));
        for (const fnName of ['_customBlock_FoodBonuses', '_customBlock_GoldFoodBonuses', '_customBlock_TotalFoodBonuses']) {
            wrap(fnName, (original, self, args) => {
                const result = original.apply(self, args);
                return foodEnabled && foodMultiplier > 1 ? scale(result, foodMultiplier) : result;
            });
        }
        wrap('_customBlock_CritChance', (original, self, args) => (critEnabled ? 100 : original.apply(self, args)));
        wrap('_customBlock_CritDamage', (original, self, args) => {
            const result = original.apply(self, args);
            return critEnabled && critDamageMultiplier > 1 ? scale(result, critDamageMultiplier) : result;
        });
        wrap('_customBlock_DamageDealed', (original, self, args) => {
            const result = original.apply(self, args);
            return damageMultiplier > 1 && String(args[0]) === 'Max' ? scale(result, damageMultiplier) : result;
        });
        wrap('_customBlock_DamageMultipliers', (original, self, args) => {
            const result = original.apply(self, args);
            return damageMultiplier > 1 ? scale(result, damageMultiplier) : result;
        });
        wrap('_customBlock_DropOdds', (original, self, args) => {
            const result = original.apply(self, args);
            return dropMultiplier > 1 ? scale(result, dropMultiplier) : result;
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

    function makeSimpleToggle({ name, command, description, get, set }) {
        const toggle = () => {
            set(!get());
            api.log(`${name} ${get() ? 'enabled' : 'disabled'}`);
            ensurePatches();
        };
        api.command(command, toggle, description, { world: GROUP });
        api.menu(name, toggle, description, { world: GROUP });
        api.feature({ name, world: GROUP, active: () => get(), status: () => [`${name}: ${get() ? 'ON' : 'OFF'}`, `Toggle via F8 menu > ${name}`] });
    }

    function registerMultiplier({ name, command, get, set, min = 1, max = 100000, step = 1, onValue = 2 }) {
        let last = onValue;
        const toggle = () => {
            if (get() > min) {
                last = get();
                set(min);
                api.log(`${name} disabled (saved x${last})`);
            } else {
                set(last);
                api.log(`${name} enabled: x${last}`);
            }
        };
        api.command(command, (args) => {
            const text = String(args || '').trim();
            if (text) {
                set(text);
            }
            api.log(`${name}: x${get()}`);
        }, `set ${name} (${command} <n>)`, { world: GROUP });
        api.menu(name, toggle, 'click to toggle; input sets the value', {
            world: GROUP,
            control: 'number',
            min,
            max,
            step,
            getValue: get,
            setValue: set,
            format: (value) => `x${value}`,
        });
        api.feature({
            name,
            world: GROUP,
            active: () => get() > min,
            status() {
                return [`${name}: ${get() > min ? `x${get()}` : 'OFF'}`, `Toggle via F8 menu > ${name}`];
            },
        });
    }

    makeSimpleToggle({
        name: 'Infinite Food',
        command: 'infinitefood',
        description: 'food is never consumed and food bonuses are multiplied',
        get: () => foodEnabled,
        set: (value) => {
            foodEnabled = value;
        },
    });
    makeSimpleToggle({
        name: 'Always Crit',
        command: 'alwayscrit',
        description: 'every hit crits and crit damage is multiplied',
        get: () => critEnabled,
        set: (value) => {
            critEnabled = value;
        },
    });

    registerMultiplier({
        name: 'Food Bonus Multiplier',
        command: 'foodbonus',
        get: () => foodMultiplier,
        set: (value) => {
            const number = Number(value);
            if (Number.isFinite(number)) {
                foodMultiplier = Math.max(1, Math.min(1000, number));
            }
            return foodMultiplier;
        },
        max: 1000,
        step: 0.5,
        onValue: 10,
    });
    registerMultiplier({
        name: 'Crit Damage Multiplier',
        command: 'critdmg',
        get: () => critDamageMultiplier,
        set: (value) => {
            const number = Number(value);
            if (Number.isFinite(number)) {
                critDamageMultiplier = Math.max(1, Math.min(1000, number));
            }
            return critDamageMultiplier;
        },
        max: 1000,
        step: 0.5,
        onValue: 2,
    });
    registerMultiplier({
        name: 'Damage Multiplier',
        command: 'dmgmult',
        get: () => damageMultiplier,
        set: (value) => {
            const number = Number(value);
            if (Number.isFinite(number)) {
                damageMultiplier = Math.max(1, Math.min(1e6, number));
            }
            return damageMultiplier;
        },
        max: 1000000,
        step: 1,
        onValue: 10,
    });
    registerMultiplier({
        name: 'Drop Chance Multiplier',
        command: 'dropmult',
        get: () => dropMultiplier,
        set: (value) => {
            const number = Number(value);
            if (Number.isFinite(number)) {
                dropMultiplier = Math.max(1, Math.min(1e6, number));
            }
            return dropMultiplier;
        },
        max: 1000000,
        step: 1,
        onValue: 100,
    });

    api.feature({
        name: 'Combat Cheats',
        world: GROUP,
        setup() {
            api.log('Combat settings ready: F8 menu > Combat > Infinite Food / Always Crit / multipliers');
        },
    });

    api.onTick(() => {
        if (hooks.length === 0 || foodEnabled || critEnabled || damageMultiplier > 1 || dropMultiplier > 1) {
            ensurePatches();
        }
    }, 1500);

    api.onCleanup(() => {
        foodEnabled = false;
        critEnabled = false;
        restorePatches();
    });
})();
