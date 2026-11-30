(function world1FreeFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] world 1 features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const STAMP_HOLDER_KEY = 'scripts.ActorEvents_124';
    const STAMP_FLAG = '__idleonFreeStampCosts';
    const EVENT_FLAG = '__idleonFreeEventShopCosts';

    let stampsEnabled = false;
    let stampOriginal = null;
    let stampPatched = null;

    let eventEnabled = false;
    let eventRows = null;
    let eventCosts = null;
    let eventTimer = null;

    function getHolder(key) {
        const game = api.getGame();
        return (game && game[key]) || null;
    }

    function safeCall(obj, fn, args) {
        if (!obj || typeof fn !== 'function') {
            return null;
        }
        try {
            return fn.apply(obj, args);
        } catch {
            return null;
        }
    }

    function ensureStampPatch() {
        const holder = getHolder(STAMP_HOLDER_KEY);
        const current = holder && holder._customBlock_StampCostss;
        if (!holder || typeof current !== 'function') {
            api.log('Stamp cost function not available yet');
            return false;
        }
        if (current[STAMP_FLAG]) {
            return true;
        }

        stampOriginal = current;
        stampPatched = function (...args) {
            const result = stampOriginal.apply(this, args);
            if (!stampsEnabled || !Array.isArray(result)) {
                return result;
            }
            const copy = result.slice();
            copy[1] = 0;
            return copy;
        };
        stampPatched[STAMP_FLAG] = true;
        holder._customBlock_StampCostss = stampPatched;
        return true;
    }

    function restoreStampPatch() {
        const holder = getHolder(STAMP_HOLDER_KEY);
        const current = holder && holder._customBlock_StampCostss;
        if (holder && stampOriginal && (current === stampPatched || (current && current[STAMP_FLAG]))) {
            holder._customBlock_StampCostss = stampOriginal;
        }
        stampOriginal = null;
        stampPatched = null;
    }

    function getEventRows() {
        const lists = api.getCList();
        return (lists && lists.NinjaInfo && Array.isArray(lists.NinjaInfo[39]) && lists.NinjaInfo[39]) || null;
    }

    function applyEventCosts() {
        const current = getEventRows();
        if (!current) {
            api.log('Event Shop data not available yet');
            return false;
        }
        if (current !== eventRows) {
            eventRows = current;
            eventCosts = {};
            for (let index = 1; index < current.length; index += 2) {
                eventCosts[index] = current[index];
            }
        }
        for (let index = 1; index < current.length; index += 2) {
            current[index] = 0;
        }
        current[EVENT_FLAG] = true;
        return true;
    }

    function restoreEventCosts() {
        const current = getEventRows();
        if (current && eventRows && eventRows === current && eventCosts) {
            for (let index = 1; index < current.length; index += 2) {
                if (index in eventCosts) {
                    current[index] = eventCosts[index];
                }
            }
            delete current[EVENT_FLAG];
        }
        eventRows = null;
        eventCosts = null;
    }

    function toggleStamps() {
        if (stampsEnabled) {
            stampsEnabled = false;
            restoreStampPatch();
            api.log('Free Stamps disabled');
            return;
        }
        if (!ensureStampPatch()) {
            return;
        }
        stampsEnabled = true;
        api.log('Free Stamps enabled: stamp upgrade costs are 0');
    }

    function toggleEventShop() {
        if (eventEnabled) {
            eventEnabled = false;
            if (eventTimer) {
                eventTimer();
                eventTimer = null;
            }
            restoreEventCosts();
            api.log('Free Event Shop Upgrades disabled');
            return;
        }
        if (!applyEventCosts()) {
            return;
        }
        eventEnabled = true;
        if (!eventTimer) {
            eventTimer = api.onTick(() => {
                if (eventEnabled) {
                    applyEventCosts();
                }
            }, 2000);
        }
        api.log('Free Event Shop Upgrades enabled: all NinjaInfo[39] costs are 0');
    }

    api.command('freestamps', toggleStamps, 'toggle free stamp upgrades', { world: 'W1' });
    api.command('freestamp', toggleStamps, 'toggle free stamp upgrades', { world: 'W1' });
    api.menu('Free Stamps', toggleStamps, 'free World 1 stamp upgrades', { world: 'W1' });
    api.feature({
        name: 'Free Stamps',
        world: 'W1',
        active: () => stampsEnabled,
        status() {
            const holder = getHolder(STAMP_HOLDER_KEY);
            const cost = safeCall(holder, holder && holder._customBlock_StampCostss, [0, 0]);
            return [
                `Free Stamps: ${stampsEnabled ? 'ON' : 'OFF'}`,
                Array.isArray(cost) ? `Stamp 1 cost: ${cost[1]} ${cost[0]}` : '',
                'Toggle via F8 menu > Free Stamps',
            ];
        },
    });

    api.command('freeeventshop', toggleEventShop, 'toggle free Event Shop upgrades', { world: 'W1' });
    api.command('freeevent', toggleEventShop, 'toggle free Event Shop upgrades', { world: 'W1' });
    api.menu('Free Event Shop Upgrades', toggleEventShop, 'free World 1 Event Shop permanent upgrades', { world: 'W1' });
    api.feature({
        name: 'Free Event Shop Upgrades',
        world: 'W1',
        active: () => eventEnabled,
        status() {
            const rows = getEventRows();
            const gga = api.getGGA();
            return [
                `Free Event Shop Upgrades: ${eventEnabled ? 'ON' : 'OFF'}`,
                rows && rows[1] !== undefined ? `Upgrade 1 cost: ${rows[1]}` : '',
                gga && gga.OptionsListAccount ? `Event points: ${gga.OptionsListAccount[310]}` : '',
                'Toggle via F8 menu > Free Event Shop Upgrades',
            ];
        },
    });

    api.feature({
        name: 'World 1 Freebies',
        world: 'W1',
        setup() {
            api.log('World 1 settings ready: F8 menu > Free Stamps / Free Event Shop Upgrades');
        },
    });

    api.onCleanup(() => {
        if (stampsEnabled) {
            toggleStamps();
        } else {
            restoreStampPatch();
        }
        if (eventEnabled) {
            toggleEventShop();
        } else {
            if (eventTimer) {
                eventTimer();
                eventTimer = null;
            }
            restoreEventCosts();
        }
    });
})();
