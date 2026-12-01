(function gemShopFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] gem shop feature requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const FREE_FLAG = '__idleonModFreeGemShop';
    const LIMITED_STOCK = 99;
    // CustomLists.h.MTXinfo[1][5] is the "Limited edition special offers" page
    // in the SPECIALS tab (see MTXdescriptions[1][5] in N.js).
    const LIMITED_GROUP = 1;
    const LIMITED_PAGE = 5;
    let freeEnabled = false;
    let stockEnabled = false;
    const originalStocks = new Map();

    function limitedItems() {
        const lists = api.getCList();
        const info = lists && lists.MTXinfo;
        const group = info && info[LIMITED_GROUP];
        const page = group && group[LIMITED_PAGE];
        return Array.isArray(page) ? page : null;
    }

    function syncFreeFlag() {
        window[FREE_FLAG] = freeEnabled;
    }

    function enableFree() {
        freeEnabled = true;
        syncFreeFlag();
        api.log('Free Gem Shop enabled: all gem purchases cost 0 gems');
        return true;
    }

    function disableFree() {
        freeEnabled = false;
        syncFreeFlag();
        api.log('Free Gem Shop disabled: normal gem costs restored');
        return true;
    }

    function toggleFree() {
        if (freeEnabled) {
            disableFree();
        } else {
            enableFree();
        }
    }

    function applyStock() {
        const items = limitedItems();
        if (!items) {
            return false;
        }
        for (const entry of items) {
            if (!entry || typeof entry !== 'object') {
                continue;
            }
            if (!originalStocks.has(entry)) {
                originalStocks.set(entry, {
                    stock: entry[5],
                    hadStock: Object.prototype.hasOwnProperty.call(entry, 5),
                });
            }
            if (entry[5] !== LIMITED_STOCK) {
                entry[5] = LIMITED_STOCK;
            }
        }
        return true;
    }

    function restoreStock() {
        for (const [entry, saved] of originalStocks) {
            if (saved.hadStock) {
                if (entry[5] !== saved.stock) {
                    entry[5] = saved.stock;
                }
            } else if (Object.prototype.hasOwnProperty.call(entry, 5)) {
                delete entry[5];
            }
        }
        originalStocks.clear();
    }

    function enableStock() {
        if (!applyStock()) {
            api.log('Limited Specials 99 Stock enabled; waiting for Gem Shop data');
            return false;
        }
        stockEnabled = true;
        api.log(`Limited Specials 99 Stock enabled: ${LIMITED_STOCK} of each item`);
        return true;
    }

    function disableStock() {
        stockEnabled = false;
        restoreStock();
        api.log(`Limited Specials 99 Stock disabled: original stock values restored`);
        return true;
    }

    function toggleStock() {
        if (stockEnabled) {
            disableStock();
        } else {
            enableStock();
        }
    }

    api.command('freegemshop', toggleFree, 'toggle zero-cost Gem Shop purchases', { world: 'all' });
    api.command('gemshopfree', toggleFree, 'toggle zero-cost Gem Shop purchases', { world: 'all' });
    api.command('ltdstock99', toggleStock, 'toggle 99 stock on Gem Shop Limited Specials', { world: 'all' });
    api.command('limitedstock99', toggleStock, 'toggle 99 stock on Gem Shop Limited Specials', { world: 'all' });

    api.menu('Free Gem Shop', toggleFree, 'all Gem Shop items cost 0 gems', { world: 'all' });
    api.menu('Limited Specials 99 Stock', toggleStock, 'each Limited Special has 99 stock', { world: 'all' });

    api.feature({
        name: 'Free Gem Shop',
        world: 'all',
        active: () => freeEnabled,
        status() {
            return [
                `Free Gem Shop: ${freeEnabled ? 'ON' : 'OFF'}`,
                `Gem purchase cost: ${freeEnabled ? '0 gems' : 'normal'}`,
                'Toggle via F8 menu > Free Gem Shop',
            ];
        },
    });

    api.feature({
        name: 'Limited Specials 99 Stock',
        world: 'all',
        active: () => stockEnabled,
        status() {
            const items = limitedItems() || [];
            const at99 = items.filter((entry) => entry && Number(entry[5]) === LIMITED_STOCK).length;
            return [
                `Limited Specials 99 Stock: ${stockEnabled ? 'ON' : 'OFF'}`,
                items.length ? `${at99} / ${items.length} Limited Specials at ${LIMITED_STOCK} stock` : '',
                'Toggle via F8 menu > Limited Specials 99 Stock',
            ];
        },
    });

    syncFreeFlag();

    // Limited Specials can be refreshed by the server while the game is open,
    // so keep reasserting the stock values while the toggle is on.
    api.onTick(() => {
        if (stockEnabled) {
            applyStock();
        }
    }, 1500);

    api.onCleanup(() => {
        freeEnabled = false;
        delete window[FREE_FLAG];
        stockEnabled = false;
        restoreStock();
    });
})();
