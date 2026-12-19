(function trappingFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] trapping features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const TRAP_FN = '_customBlock_TrappingStuffs';
    const COLLECT_EVENT = '_customEvent_CollectAll';
    const PATCH_FLAG = '__idleonTrappingPatch';
    const GROUP = 'Global/Trapping';
    const EFFICIENCY_MULTIPLIER = 1000;

    let instantEnabled = false;
    let autoEnabled = false;
    let hooks = [];
    let tickCounter = 0;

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

    function ensurePatch() {
        for (const holder of findHolders(TRAP_FN)) {
            const current = holder[TRAP_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                const type = String(args[0]);
                if (instantEnabled) {
                    if (type === 'CollectAllPCT' || type === 'CollectAllPCTexp') {
                        return 100;
                    }
                    if (type === 'EfficiencyBonusQTY') {
                        const result = Number(original.apply(this, args));
                        return Number.isFinite(result) ? result * EFFICIENCY_MULTIPLIER : result;
                    }
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[TRAP_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[TRAP_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[TRAP_FN] = original;
            }
        }
        hooks = [];
    }

    function getCollectInstance() {
        const gga = api.getGGA();
        const actors = gga && gga.PixelHelperActor;
        if (!Array.isArray(actors)) {
            return null;
        }
        const game = api.getGame();
        const shortNames = Object.keys(game || {})
            .filter((key) => {
                const holder = game[key];
                return typeof holder === 'function' && holder.prototype && COLLECT_EVENT in holder.prototype;
            })
            .map((key) => key.split('.').pop());
        for (const actor of actors) {
            for (const short of shortNames) {
                let behavior = null;
                try {
                    behavior = actor && actor.behaviors && typeof actor.behaviors.getBehavior === 'function'
                        ? actor.behaviors.getBehavior(short)
                        : null;
                } catch {
                    behavior = null;
                }
                if (behavior && typeof behavior[COLLECT_EVENT] === 'function') {
                    return behavior;
                }
            }
        }
        return null;
    }

    function collectTraps() {
        const instance = getCollectInstance();
        if (!instance) {
            return;
        }
        try {
            instance[COLLECT_EVENT]();
        } catch {
            // The trapping UI may not be ready.
        }
    }

    function toggleInstant() {
        instantEnabled = !instantEnabled;
        if (instantEnabled) {
            if (!ensurePatch()) {
                instantEnabled = false;
                return;
            }
            api.log('Instant Traps enabled: traps fill fast and collect at 100%');
        } else {
            api.log('Instant Traps disabled');
        }
    }

    function toggleAuto() {
        autoEnabled = !autoEnabled;
        api.log(`Auto-Collect Traps ${autoEnabled ? 'enabled: collecting every few seconds' : 'disabled'}`);
    }

    api.command('instanttraps', toggleInstant, 'traps fill fast and collect at 100%', { world: GROUP });
    api.menu('Instant Traps', toggleInstant, 'traps fill fast and collect at 100%', { world: GROUP });
    api.command('autotraps', toggleAuto, 'automatically collect all traps', { world: GROUP });
    api.menu('Auto-Collect Traps', toggleAuto, 'automatically collect all traps', { world: GROUP });
    api.feature({
        name: 'Instant Traps',
        world: GROUP,
        active: () => instantEnabled,
        status() {
            return [
                `Instant Traps: ${instantEnabled ? 'ON' : 'OFF'}`,
                'Efficiency x1000, Collect All at 100%',
                'Toggle via F8 menu > Trapping > Instant Traps',
            ];
        },
    });
    api.feature({
        name: 'Auto-Collect Traps',
        world: GROUP,
        active: () => autoEnabled,
        status() {
            return [
                `Auto-Collect Traps: ${autoEnabled ? 'ON' : 'OFF'}`,
                'Runs the game Collect All action every few seconds',
                'Toggle via F8 menu > Trapping > Auto-Collect Traps',
            ];
        },
    });

    api.onTick(() => {
        if (instantEnabled) {
            ensurePatch();
        }
        if (autoEnabled && ++tickCounter % 4 === 0) {
            collectTraps();
        }
    }, 1500);

    api.feature({
        name: 'Trapping Tweaks',
        world: GROUP,
        setup() {
            api.log('Trapping settings ready: F8 menu > Trapping > Instant Traps / Auto-Collect Traps');
        },
    });

    api.onCleanup(() => {
        instantEnabled = false;
        autoEnabled = false;
        restorePatch();
    });
})();
