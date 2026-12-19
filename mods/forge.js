(function forgeFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] forge features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const GROUP = 'Global/Forge';
    const PATCH_FLAG = '__idleonForgePatch';
    const INTERVAL_KEY = 'idleon-mod-forge-interval';

    let instantEnabled = false;
    let freeEnabled = false;
    let maxEnabled = false;
    let interval = readStoredInterval();
    let hooks = [];

    function readStoredInterval() {
        try {
            const stored = Number(window.localStorage.getItem(INTERVAL_KEY));
            if (Number.isFinite(stored) && stored >= 0) {
                return Math.min(9999998, stored);
            }
        } catch {
            // localStorage can be unavailable; use the default.
        }
        return 10;
    }

    function setIntervalValue(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return interval;
        }
        interval = Math.max(0.1, Math.min(9999998, Math.round(number * 10) / 10));
        try {
            window.localStorage.setItem(INTERVAL_KEY, String(interval));
        } catch {
            // Ignore unavailable storage.
        }
        return interval;
    }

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
        wrap('_customBlock_ForgeInterval', (original, self, args) => {
            const result = Number(original.apply(self, args));
            if (instantEnabled && Number.isFinite(result) && result < 9999999) {
                return Math.min(result, interval);
            }
            return result;
        });
        wrap('_customBlock_ForgeUpdateCosts', (original, self, args) => (freeEnabled ? 0 : original.apply(self, args)));
        wrap('_customBlock_ForgeStats', (original, self, args) => {
            const result = original.apply(self, args);
            const index = Number(args[0]);
            if (maxEnabled && (index === 1 || index === 2)) {
                const number = Number(result);
                if (Number.isFinite(number)) {
                    return number * 10;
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
        if (!instantEnabled && !freeEnabled && !maxEnabled) {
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
        api.feature({ name: featureName, world: GROUP, active: () => enabled, status: () => [`${featureName}: ${enabled ? 'ON' : 'OFF'}`, `Toggle via F8 menu > Forge > ${featureName}`] });

        return () => {
            if (enabled) {
                apply(false);
                enabled = false;
            }
        };
    }

    const stopInstant = makeToggle({
        featureName: 'Instant Forge',
        commands: ['instantforge', 'fastforge'],
        description: 'forge production is capped at the configured interval',
        apply(on) {
            instantEnabled = on;
            if (on) {
                if (!ensurePatches()) {
                    instantEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    const stopFree = makeToggle({
        featureName: 'Free Forge Upgrades',
        commands: ['freeforge'],
        description: 'forge upgrade costs are 0',
        apply(on) {
            freeEnabled = on;
            if (on) {
                if (!ensurePatches()) {
                    freeEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    const stopMax = makeToggle({
        featureName: 'Max Forge Speed & Capacity',
        commands: ['maxforge'],
        description: 'forge speed and ore capacity are 10x',
        apply(on) {
            maxEnabled = on;
            if (on) {
                if (!ensurePatches()) {
                    maxEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    api.menu('Forge Interval', () => {
        api.log(`Forge interval: ${interval}s`);
    }, 'input sets the forge production interval in seconds', {
        world: GROUP,
        control: 'number',
        min: 0.1,
        max: 9999998,
        step: 0.1,
        getValue: () => interval,
        setValue: setIntervalValue,
        format: (value) => `${value}s`,
    });

    api.onTick(() => {
        if (instantEnabled || freeEnabled || maxEnabled) {
            ensurePatches();
        }
    }, 1500);

    api.feature({
        name: 'Forge Tweaks',
        world: GROUP,
        setup() {
            api.log('Forge settings ready: F8 menu > Forge > Instant Forge / Free Forge Upgrades / Max Forge Speed & Capacity');
        },
    });

    api.onCleanup(() => {
        stopInstant();
        stopFree();
        stopMax();
        restorePatches();
    });
})();
