(function freeRefineryFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] free refinery feature requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const PATCH_FLAG = '__idleonFreeRefineryPatch';
    const HOLDER_KEY = 'scripts.ActorEvents_345';
    const COST_TYPE = 'CostsMulti';
    const CYCLE_TYPE = 'CycleInitialTime';
    const FAST_CYCLE_TABS = new Set([0, 1, 2]);
    const CYCLE_SECONDS = 1;
    let enabled = false;
    let original = null;
    let patched = null;

    function getHolder() {
        const game = api.getGame();
        return (game && game[HOLDER_KEY]) || null;
    }

    function sampleCost() {
        const holder = getHolder();
        const current = holder && holder._customBlock_Refinery;
        if (typeof current !== 'function') {
            return null;
        }
        return current(COST_TYPE, 3);
    }

    function sampleCycles() {
        const holder = getHolder();
        const current = holder && holder._customBlock_Refinery;
        if (typeof current !== 'function') {
            return null;
        }
        return [0, 1, 2].map((tab) => current(CYCLE_TYPE, tab));
    }

    function enable() {
        const holder = getHolder();
        const current = holder && holder._customBlock_Refinery;
        if (!holder || typeof current !== 'function') {
            api.log('Refinery function not available yet');
            return false;
        }

        if (current[PATCH_FLAG]) {
            enabled = true;
            api.log('Free refinery already enabled');
            return true;
        }

        original = current;
        patched = function (...args) {
            const type = String(args[0]);
            if (type === COST_TYPE) {
                return 0;
            }
            if (type === CYCLE_TYPE && FAST_CYCLE_TABS.has(Number(args[1]))) {
                return CYCLE_SECONDS;
            }
            return original.apply(this, args);
        };
        patched[PATCH_FLAG] = true;
        holder._customBlock_Refinery = patched;

        enabled = true;
        api.log('Free refinery enabled: no material costs, first three cycles take 1s');
        return true;
    }

    function disable() {
        const holder = getHolder();
        const current = holder && holder._customBlock_Refinery;

        if (holder && original) {
            if (current === patched || (current && current[PATCH_FLAG])) {
                holder._customBlock_Refinery = original;
            }
        }

        enabled = false;
        original = null;
        patched = null;
        api.log('Free refinery disabled');
    }

    function toggle() {
        if (enabled) {
            disable();
        } else {
            enable();
        }
    }

    api.command('freeref', toggle, 'toggle free refinery costs', { world: 'W3' });
    api.command('freerefinery', toggle, 'toggle free refinery costs', { world: 'W3' });

    api.menu('Free Refinery', toggle, 'toggle free refinery material costs in World 3 Town', { world: 'W3' });

    api.feature({
        name: 'Free Refinery',
        world: 'W3',
        active: () => enabled,
        status() {
            const cost = sampleCost();
            const cycles = sampleCycles();
            return [
                `Free Refinery: ${enabled ? 'ON' : 'OFF'}`,
                cost === null ? '' : `CostsMulti: ${cost}`,
                cycles === null ? '' : `Cycles: Combustion ${cycles[0]}s / Synthesis ${cycles[1]}s / Polymerization ${cycles[2]}s`,
                'World 3 Town (map ID 100)',
                'Toggle via F8 menu > Free Refinery',
            ];
        },
        setup() {
            api.log('free refinery ready: F8 menu > Free Refinery, or "freeref" command');
        },
    });

    api.onCleanup(() => {
        if (enabled) {
            disable();
        }
    });
})();
