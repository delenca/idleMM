(function freeShopFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] free shop feature requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const PATCH_FLAG = '__idleonFreeShopPatch';
    const PRICE_TYPE = 'BuyPrice';
    let enabled = false;
    let original = null;
    let patched = null;

    function getHolder() {
        const game = api.getGame();
        return (game && game['scripts.ActorEvents_12']) || null;
    }

    function samplePrice() {
        const holder = getHolder();
        const lists = api.getCList();
        const name = lists && lists.ShopNames && lists.ShopNames[0] && lists.ShopNames[0][0];
        if (!holder || !name || typeof holder._customBlock_RunCodeOfTypeXforThingY !== 'function') {
            return null;
        }
        return holder._customBlock_RunCodeOfTypeXforThingY(PRICE_TYPE, name);
    }

    function enable() {
        const holder = getHolder();
        const current = holder && holder._customBlock_RunCodeOfTypeXforThingY;
        if (!holder || typeof current !== 'function') {
            api.log('Shop price function not available yet');
            return false;
        }

        if (current[PATCH_FLAG]) {
            enabled = true;
            api.log('Free shops already enabled');
            return true;
        }

        original = current;
        patched = function (...args) {
            if (String(args[0]) === PRICE_TYPE) {
                return 0;
            }
            return original.apply(this, args);
        };
        patched[PATCH_FLAG] = true;
        holder._customBlock_RunCodeOfTypeXforThingY = patched;

        enabled = true;
        api.log('Free shops enabled: all shop BuyPrice lookups return 0');
        return true;
    }

    function disable() {
        const holder = getHolder();
        const current = holder && holder._customBlock_RunCodeOfTypeXforThingY;

        if (holder && original) {
            if (current === patched || (current && current[PATCH_FLAG])) {
                holder._customBlock_RunCodeOfTypeXforThingY = original;
            }
        }

        enabled = false;
        original = null;
        patched = null;
        api.log('Free shops disabled');
    }

    function toggle() {
        if (enabled) {
            disable();
        } else {
            enable();
        }
    }

    api.command('freeshop', toggle, 'toggle free shop prices');

    api.menu('Free Shops', toggle, 'toggle free prices in all shops');

    api.feature({
        name: 'Free Shops',
        active: () => enabled,
        status() {
            const price = samplePrice();
            return [
                `Free Shops: ${enabled ? 'ON' : 'OFF'}`,
                price === null ? '' : `Sample price: ${price}`,
                'Toggle via F8 menu > Free Shops',
            ];
        },
        setup() {
            api.log('free shops ready: F8 menu > Free Shops, or "freeshop" command');
        },
    });

    api.onCleanup(() => {
        if (enabled) {
            disable();
        }
    });
})();
