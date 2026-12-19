(function weeklyShopFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] weekly boss shop requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const COST_INDEX = 1;

    let freeEnabled = false;
    let bookMaxEnabled = false;
    let costSnapshot = null;

    function getShopLists() {
        const lists = api.getCList();
        const shop = lists && lists.WeeklySHOP;
        return Array.isArray(shop) ? shop : null;
    }

    function applyFreeCosts() {
        const shop = getShopLists();
        if (!shop) {
            return false;
        }
        if (!costSnapshot) {
            costSnapshot = shop.map((rows) => (Array.isArray(rows)
                ? rows.map((row) => (Array.isArray(row) ? row[COST_INDEX] : null))
                : null));
        }
        for (const rows of shop) {
            if (!Array.isArray(rows)) {
                continue;
            }
            for (const row of rows) {
                if (Array.isArray(row)) {
                    row[COST_INDEX] = 0;
                }
            }
        }
        return true;
    }

    function restoreCosts() {
        const shop = getShopLists();
        if (shop && costSnapshot) {
            for (let group = 0; group < shop.length && group < costSnapshot.length; group += 1) {
                const rows = shop[group];
                const saved = costSnapshot[group];
                if (!Array.isArray(rows) || !Array.isArray(saved)) {
                    continue;
                }
                for (let index = 0; index < rows.length && index < saved.length; index += 1) {
                    if (Array.isArray(rows[index]) && saved[index] !== null) {
                        rows[index][COST_INDEX] = saved[index];
                    }
                }
            }
        }
        costSnapshot = null;
    }

    function sampleCost() {
        const shop = getShopLists();
        const row = shop && shop[1] && shop[1][0];
        return Array.isArray(row) ? `${row[0]}: ${row[COST_INDEX]}` : null;
    }

    function toggleFree() {
        if (freeEnabled) {
            freeEnabled = false;
            restoreCosts();
            api.log('Free Weekly Boss Shop disabled');
            return;
        }
        if (!applyFreeCosts()) {
            api.log('Weekly Boss shop data not available yet');
            return;
        }
        freeEnabled = true;
        api.log('Free Weekly Boss Shop enabled: every weekly shop item costs 0');
    }

    function toggleBookMax() {
        bookMaxEnabled = !bookMaxEnabled;
        if (bookMaxEnabled) {
            window.__idleonModTalentBookMax = true;
        } else {
            delete window.__idleonModTalentBookMax;
        }
        api.log(`Weekly Starbooks Max Level ${bookMaxEnabled ? 'enabled' : 'disabled'}`);
    }

    api.command('weeklyshopfree', toggleFree, 'free Weekly Boss shop items', { world: 'all' });
    api.command('freeweeklyshop', toggleFree, 'free Weekly Boss shop items', { world: 'all' });
    api.menu('Free Weekly Boss Shop', toggleFree, 'every Weekly Boss shop item costs 0', { world: 'all' });
    api.feature({
        name: 'Free Weekly Boss Shop',
        world: 'all',
        active: () => freeEnabled,
        status() {
            const cost = sampleCost();
            return [
                `Free Weekly Boss Shop: ${freeEnabled ? 'ON' : 'OFF'}`,
                cost === null ? '' : `Sample cost: ${cost}`,
                'Toggle via F8 menu > Free Weekly Boss Shop',
            ];
        },
    });

    api.command('starbookmax', toggleBookMax, 'Weekly Starbooks give the maximum level', { world: 'all' });
    api.menu('Weekly Starbooks Max Level', toggleBookMax, 'Weekly Boss talent books give the maximum level (100)', { world: 'all' });
    api.feature({
        name: 'Weekly Starbooks Max Level',
        world: 'all',
        active: () => bookMaxEnabled,
        status() {
            return [
                `Weekly Starbooks Max Level: ${bookMaxEnabled ? 'ON' : 'OFF'}`,
                'Death/Trophy Starbook purchases roll level 100',
                'Toggle via F8 menu > Weekly Starbooks Max Level',
            ];
        },
    });

    api.onTick(() => {
        if (freeEnabled) {
            applyFreeCosts();
        }
    }, 1500);

    api.onCleanup(() => {
        freeEnabled = false;
        bookMaxEnabled = false;
        delete window.__idleonModTalentBookMax;
        restoreCosts();
    });
})();
