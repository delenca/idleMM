(function freeCraftFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] free craft feature requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    let enabled = false;
    let originalCosts = null;
    let originalStatus = null;
    let reapplyTimer = null;

    function getAnvilBehavior() {
        const gga = api.getGGA();
        const helper = gga && gga.PixelHelperActor && gga.PixelHelperActor[0];
        const behaviors = helper && helper.behaviors;
        return behaviors && behaviors.getBehavior('ActorEvents_29');
    }

    function deepCopy(value) {
        if (Array.isArray(value)) {
            return value.map(deepCopy);
        }
        if (value && typeof value === 'object') {
            const copy = {};
            for (const key of Object.keys(value)) {
                copy[key] = deepCopy(value[key]);
            }
            return copy;
        }
        return value;
    }

    function zeroArray(arr) {
        if (!Array.isArray(arr)) {
            return;
        }
        for (let i = 0; i < arr.length; i++) {
            if (Array.isArray(arr[i])) {
                zeroArray(arr[i]);
            } else {
                arr[i] = 0;
            }
        }
    }

    function enable() {
        const behavior = getAnvilBehavior();
        const gga = api.getGGA();
        if (!behavior || !gga) {
            api.log('Anvil behavior not available yet');
            return false;
        }

        if (!originalCosts && behavior._ItemToCraftCostsAMOUNTS) {
            originalCosts = deepCopy(behavior._ItemToCraftCostsAMOUNTS);
        }
        if (!originalStatus && gga.AnvilCraftStatus) {
            originalStatus = deepCopy(gga.AnvilCraftStatus);
        }

        if (behavior._ItemToCraftCostsAMOUNTS) {
            zeroArray(behavior._ItemToCraftCostsAMOUNTS);
        }

        if (gga.AnvilCraftStatus && Array.isArray(gga.AnvilCraftStatus)) {
            for (const tier of gga.AnvilCraftStatus) {
                if (Array.isArray(tier)) {
                    for (let i = 0; i < tier.length; i++) {
                        if (tier[i] < 0) {
                            tier[i] = 0;
                        }
                    }
                }
            }
        }

        enabled = true;
        if (!reapplyTimer) {
            reapplyTimer = api.onTick(() => {
                if (!enabled) {
                    return;
                }
                const behavior = getAnvilBehavior();
                if (behavior && behavior._ItemToCraftCostsAMOUNTS) {
                    zeroArray(behavior._ItemToCraftCostsAMOUNTS);
                }
            }, 2000);
        }
        api.log('Free crafting enabled: all anvil recipes unlocked, no resources required');
        return true;
    }

    function disable() {
        const behavior = getAnvilBehavior();
        const gga = api.getGGA();

        if (behavior && behavior._ItemToCraftCostsAMOUNTS && originalCosts) {
            behavior._ItemToCraftCostsAMOUNTS = deepCopy(originalCosts);
        }
        if (gga && gga.AnvilCraftStatus && originalStatus) {
            gga.AnvilCraftStatus = deepCopy(originalStatus);
        }

        enabled = false;
        if (reapplyTimer) {
            reapplyTimer();
            reapplyTimer = null;
        }
        api.log('Free crafting disabled');
    }

    function toggle() {
        if (enabled) {
            disable();
        } else {
            enable();
        }
    }

    api.command('freecraft', toggle, 'toggle free crafting at the anvil');

    api.menu('Free Crafting', toggle, 'toggle free anvil crafting');

    api.feature({
        name: 'Free Crafting',
        active: () => enabled,
        status() {
            return [
                `Free Crafting: ${enabled ? 'ON' : 'OFF'}`,
                'Toggle via F8 menu > Free Crafting',
            ];
        },
        setup() {
            api.log('free crafting ready: F8 menu > Free Crafting, or "freecraft" command');
        },
    });

    api.onCleanup(() => {
        if (enabled) {
            disable();
        }
    });
})();
