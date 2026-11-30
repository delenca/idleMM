(function world2FreeFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] world 2 features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const KILLROY_FLAG = '__idleonFreeKillroyPatch';
    const KILLROY_CLICK_FLAG = '__idleonFreeKillroyGemSlot';
    const SHIPMENT_FLAG = '__idleonFreeShipmentPatch';
    const ALCHEMY_FLAG = '__idleonFreeAlchemyCostsPatch';
    const ALCHEMY_HOLDER_KEY = 'scripts.ActorEvents_189';

    let bubbleEnabled = false;
    let vialEnabled = false;
    let alchemyOriginal = null;
    let alchemyPatched = null;
    let vialLevels = null;
    let vialInjected = null;
    let vialTimer = null;

    let killroyEnabled = false;
    let killroyDesc = null;
    let killroyCosts = null;
    let killroyClickOriginal = null;
    let killroyClickPatched = null;
    let killroyTimer = null;

    let shipmentEnabled = false;
    let orderRows = null;
    let orderQuantities = null;
    let postOriginal = null;
    let postPatched = null;
    let shipmentTimer = null;

    function getSkullShop() {
        const gga = api.getGGA();
        return (gga && gga.CustomLists && gga.CustomLists.h && gga.CustomLists.h.SkullShopDesc) || null;
    }

    function getPostOffice() {
        const gga = api.getGGA();
        return (gga && gga.PostOfficeInfo) || null;
    }

    function getVialLevels() {
        const gga = api.getGGA();
        return (gga && gga.CauldronInfo && Array.isArray(gga.CauldronInfo[4]) && gga.CauldronInfo[4]) || null;
    }

    function applyKillroyCosts() {
        const current = getSkullShop();
        if (!Array.isArray(current)) {
            api.log('Killroy shop data not available yet');
            return false;
        }
        if (!killroyDesc || current !== killroyDesc) {
            killroyDesc = current;
            killroyCosts = current.map((row) => row && row[1]);
        }
        current.forEach((row) => {
            if (row) {
                row[1] = 0;
            }
        });
        current[KILLROY_FLAG] = true;
        return true;
    }

    function restoreKillroyCosts() {
        const current = getSkullShop();
        if (Array.isArray(current) && killroyCosts) {
            current.forEach((row, index) => {
                if (row && killroyCosts[index] !== undefined) {
                    row[1] = killroyCosts[index];
                }
            });
            delete current[KILLROY_FLAG];
        }
        killroyDesc = null;
        killroyCosts = null;
    }

    function ensureKillroyClickPatch() {
        const game = api.getGame();
        const proto = game && game['scripts.ActorEvents_122'] && game['scripts.ActorEvents_122'].prototype;
        const current = proto && proto._event_Click2;
        if (!proto || typeof current !== 'function') {
            return false;
        }
        if (current[KILLROY_CLICK_FLAG]) {
            return true;
        }

        killroyClickOriginal = current;
        killroyClickPatched = function (...args) {
            const gga = api.getGGA();
            const beforeSlot = gga && gga.OptionsListAccount && gga.OptionsListAccount[115];
            const gemsBefore = gga && gga.GemsOwned;
            let gemsBoosted = false;
            if (gga && beforeSlot === 0 && !(Number(gga.GemsOwned) > 399.9)) {
                gga.GemsOwned = 400;
                gemsBoosted = true;
            }
            try {
                return killroyClickOriginal.apply(this, args);
            } finally {
                const afterGga = api.getGGA();
                const afterSlot = afterGga && afterGga.OptionsListAccount && afterGga.OptionsListAccount[115];
                if (afterGga && gemsBefore !== undefined && (gemsBoosted || (beforeSlot === 0 && afterSlot === 1))) {
                    afterGga.GemsOwned = gemsBefore;
                }
            }
        };
        killroyClickPatched[KILLROY_CLICK_FLAG] = true;
        proto._event_Click2 = killroyClickPatched;
        return true;
    }

    function restoreKillroyClick() {
        const game = api.getGame();
        const proto = game && game['scripts.ActorEvents_122'] && game['scripts.ActorEvents_122'].prototype;
        const current = proto && proto._event_Click2;
        if (proto && killroyClickOriginal && (current === killroyClickPatched || (current && current[KILLROY_CLICK_FLAG]))) {
            proto._event_Click2 = killroyClickOriginal;
        }
        killroyClickOriginal = null;
        killroyClickPatched = null;
    }

    function applyOrderCosts() {
        const current = getPostOffice();
        const rows = current && current[0];
        if (!Array.isArray(rows)) {
            api.log('Shipment order data not available yet');
            return false;
        }
        if (!orderRows || rows !== orderRows) {
            orderRows = rows;
            orderQuantities = rows.map((row) => row && row[1]);
        }
        rows.forEach((row) => {
            if (row) {
                row[1] = 0;
            }
        });
        rows[SHIPMENT_FLAG] = true;
        return true;
    }

    function restoreOrderCosts() {
        const current = getPostOffice();
        const rows = current && current[0];
        if (Array.isArray(rows) && orderQuantities) {
            rows.forEach((row, index) => {
                if (row && orderQuantities[index] !== undefined) {
                    row[1] = orderQuantities[index];
                }
            });
            delete rows[SHIPMENT_FLAG];
        }
        orderRows = null;
        orderQuantities = null;
    }

    function ensurePostPatch() {
        const game = api.getGame();
        const proto = game && game['scripts.ActorEvents_232'] && game['scripts.ActorEvents_232'].prototype;
        const current = proto && proto._event_postoffice;
        if (!proto || typeof current !== 'function') {
            return false;
        }
        if (current[SHIPMENT_FLAG]) {
            return true;
        }

        postOriginal = current;
        postPatched = function (...args) {
            applyOrderCosts();
            const gga = api.getGGA();
            const currencies = gga && gga.CurrenciesOwned && gga.CurrenciesOwned.h;
            const before = currencies
                ? { GoldPens: currencies.GoldPens, SilverPens: currencies.SilverPens }
                : null;
            if (currencies) {
                if (!(Number(currencies.GoldPens) >= 1)) {
                    currencies.GoldPens = 1;
                }
                if (!(Number(currencies.SilverPens) >= 1)) {
                    currencies.SilverPens = 1;
                }
            }
            try {
                return postOriginal.apply(this, args);
            } finally {
                if (currencies && before) {
                    currencies.GoldPens = before.GoldPens;
                    currencies.SilverPens = before.SilverPens;
                }
                if (shipmentEnabled) {
                    applyOrderCosts();
                }
            }
        };
        postPatched[SHIPMENT_FLAG] = true;
        proto._event_postoffice = postPatched;
        return true;
    }

    function restorePostPatch() {
        const game = api.getGame();
        const proto = game && game['scripts.ActorEvents_232'] && game['scripts.ActorEvents_232'].prototype;
        const current = proto && proto._event_postoffice;
        if (proto && postOriginal && (current === postPatched || (current && current[SHIPMENT_FLAG]))) {
            proto._event_postoffice = postOriginal;
        }
        postOriginal = null;
        postPatched = null;
    }

    function ensureAlchemyPatch() {
        const game = api.getGame();
        const holder = game && game[ALCHEMY_HOLDER_KEY];
        const current = holder && holder._customBlock_CauldronStats;
        if (!holder || typeof current !== 'function') {
            api.log('Alchemy cost function not available yet');
            return false;
        }
        if (current[ALCHEMY_FLAG]) {
            return true;
        }

        alchemyOriginal = current;
        alchemyPatched = function (...args) {
            const type = String(args[0]);
            if (bubbleEnabled && type === 'CauldronCosts') {
                const tab = Number(args[1]);
                if (tab >= 0 && tab <= 3) {
                    return 0;
                }
            }
            if (vialEnabled && type === 'VialCosts') {
                return 0;
            }
            return alchemyOriginal.apply(this, args);
        };
        alchemyPatched[ALCHEMY_FLAG] = true;
        holder._customBlock_CauldronStats = alchemyPatched;
        return true;
    }

    function restoreAlchemyPatch() {
        const game = api.getGame();
        const holder = game && game[ALCHEMY_HOLDER_KEY];
        const current = holder && holder._customBlock_CauldronStats;
        if (holder && alchemyOriginal && (current === alchemyPatched || (current && current[ALCHEMY_FLAG]))) {
            holder._customBlock_CauldronStats = alchemyOriginal;
        }
        alchemyOriginal = null;
        alchemyPatched = null;
    }

    function applyVialUnlocks() {
        const current = getVialLevels();
        if (!current) {
            api.log('Vial data not available yet');
            return false;
        }
        if (!vialLevels || vialLevels.rows !== current) {
            vialLevels = { rows: current, values: current.slice() };
            vialInjected = [];
        }
        current.forEach((value, index) => {
            if (Number(value) === 0) {
                vialInjected[index] = true;
                current[index] = 1;
            }
        });
        return true;
    }

    function restoreVialUnlocks() {
        const current = getVialLevels();
        if (current && vialLevels && vialLevels.rows === current) {
            current.forEach((value, index) => {
                if (vialInjected && vialInjected[index] && Number(value) === 1) {
                    const original = vialLevels.values[index];
                    current[index] = original === undefined ? 0 : original;
                }
            });
        }
        vialLevels = null;
        vialInjected = null;
    }

    function sampleAlchemyCost(args) {
        const game = api.getGame();
        const holder = game && game[ALCHEMY_HOLDER_KEY];
        if (!holder || typeof holder._customBlock_CauldronStats !== 'function') {
            return null;
        }
        try {
            return holder._customBlock_CauldronStats(...args);
        } catch {
            return null;
        }
    }

    function enableBubbles() {
        bubbleEnabled = true;
        if (!ensureAlchemyPatch()) {
            bubbleEnabled = false;
            return false;
        }
        api.log('Free Cauldron Bubbles enabled: bubble upgrade costs are 0');
        return true;
    }

    function disableBubbles() {
        bubbleEnabled = false;
        if (!vialEnabled) {
            restoreAlchemyPatch();
        }
        api.log('Free Cauldron Bubbles disabled');
    }

    function enableVials() {
        if (!applyVialUnlocks()) {
            return false;
        }
        if (!ensureAlchemyPatch()) {
            restoreVialUnlocks();
            return false;
        }
        vialEnabled = true;
        if (!vialTimer) {
            vialTimer = api.onTick(() => {
                if (vialEnabled) {
                    applyVialUnlocks();
                }
            }, 2000);
        }
        api.log('Free Vials enabled: locked vials start at 1 and upgrades cost 0');
        return true;
    }

    function disableVials() {
        vialEnabled = false;
        if (vialTimer) {
            vialTimer();
            vialTimer = null;
        }
        restoreVialUnlocks();
        if (!bubbleEnabled) {
            restoreAlchemyPatch();
        }
        api.log('Free Vials disabled');
    }

    function enableKillroy() {
        if (!applyKillroyCosts()) {
            return false;
        }
        ensureKillroyClickPatch();
        killroyEnabled = true;
        if (!killroyTimer) {
            killroyTimer = api.onTick(() => {
                if (killroyEnabled) {
                    applyKillroyCosts();
                }
            }, 2000);
        }
        api.log('Free Killroy Shop enabled: skull costs are 0 and the gem slot is free');
        return true;
    }

    function disableKillroy() {
        killroyEnabled = false;
        if (killroyTimer) {
            killroyTimer();
            killroyTimer = null;
        }
        restoreKillroyCosts();
        restoreKillroyClick();
        api.log('Free Killroy Shop disabled');
    }

    function enableShipments() {
        if (!applyOrderCosts()) {
            return false;
        }
        if (!ensurePostPatch()) {
            restoreOrderCosts();
            return false;
        }
        shipmentEnabled = true;
        if (!shipmentTimer) {
            shipmentTimer = api.onTick(() => {
                if (shipmentEnabled) {
                    applyOrderCosts();
                }
            }, 2000);
        }
        api.log('Free Shipment Orders enabled: orders require no items or pens');
        return true;
    }

    function disableShipments() {
        shipmentEnabled = false;
        if (shipmentTimer) {
            shipmentTimer();
            shipmentTimer = null;
        }
        restoreOrderCosts();
        restorePostPatch();
        api.log('Free Shipment Orders disabled');
    }

    api.command('freebubbles', () => (bubbleEnabled ? disableBubbles() : enableBubbles()), 'toggle free Cauldron Bubble upgrades', { world: 'W2' });
    api.menu('Free Cauldron Bubbles', () => (bubbleEnabled ? disableBubbles() : enableBubbles()), 'free World 2 bubble upgrades', { world: 'W2' });
    api.feature({
        name: 'Free Cauldron Bubbles',
        world: 'W2',
        active: () => bubbleEnabled,
        status() {
            const cost = sampleAlchemyCost(['CauldronCosts', 0, 0, 0]);
            return [
                `Free Cauldron Bubbles: ${bubbleEnabled ? 'ON' : 'OFF'}`,
                cost === null ? '' : `Bubble 1 cost: ${cost}`,
                'Toggle via F8 menu > Free Cauldron Bubbles',
            ];
        },
    });

    api.command('freevials', () => (vialEnabled ? disableVials() : enableVials()), 'toggle free vials and instant unlocks', { world: 'W2' });
    api.command('freevial', () => (vialEnabled ? disableVials() : enableVials()), 'toggle free vials and instant unlocks', { world: 'W2' });
    api.menu('Free Vials', () => (vialEnabled ? disableVials() : enableVials()), 'vials unlock at 1+ and upgrade for free', { world: 'W2' });
    api.feature({
        name: 'Free Vials',
        world: 'W2',
        active: () => vialEnabled,
        status() {
            const cost = sampleAlchemyCost(['VialCosts', 0, 0, 0]);
            const levels = getVialLevels();
            return [
                `Free Vials: ${vialEnabled ? 'ON' : 'OFF'}`,
                cost === null ? '' : `Vial 1 cost: ${cost}`,
                levels ? `Vial 1 level: ${levels[0]}` : '',
                'Toggle via F8 menu > Free Vials',
            ];
        },
    });

    api.command('freekillroy', () => (killroyEnabled ? disableKillroy() : enableKillroy()), 'toggle free Killroy shop items', { world: 'W2' });
    api.menu('Free Killroy Shop', () => (killroyEnabled ? disableKillroy() : enableKillroy()), 'free Killroy skull costs and extra slot', { world: 'W2' });

    api.feature({
        name: 'Free Killroy Shop',
        world: 'W2',
        active: () => killroyEnabled,
        status() {
            const desc = getSkullShop();
            const first = desc && desc[0] && desc[0][1];
            const gga = api.getGGA();
            return [
                `Free Killroy Shop: ${killroyEnabled ? 'ON' : 'OFF'}`,
                first === undefined ? '' : `Item 1 skull cost: ${first}`,
                gga ? `Skulls: ${gga.OptionsListAccount ? gga.OptionsListAccount[105] : '?'}` : '',
                'Toggle via F8 menu > Free Killroy Shop',
            ];
        },
    });

    api.command('freeshipments', () => (shipmentEnabled ? disableShipments() : enableShipments()), 'toggle free shipment orders', { world: 'W2' });
    api.command('freeshipment', () => (shipmentEnabled ? disableShipments() : enableShipments()), 'toggle free shipment orders', { world: 'W2' });
    api.menu('Free Shipment Orders', () => (shipmentEnabled ? disableShipments() : enableShipments()), 'shipment orders cost no items or pens', { world: 'W2' });

    api.feature({
        name: 'Free Shipment Orders',
        world: 'W2',
        active: () => shipmentEnabled,
        status() {
            const post = getPostOffice();
            const rows = post && post[0];
            const first = rows && rows[0] && rows[0][1];
            const gga = api.getGGA();
            const currencies = gga && gga.CurrenciesOwned && gga.CurrenciesOwned.h;
            return [
                `Free Shipment Orders: ${shipmentEnabled ? 'ON' : 'OFF'}`,
                first === undefined ? '' : `Order 1 requirement: ${first}`,
                currencies ? `Gold pens: ${currencies.GoldPens}` : '',
                'Toggle via F8 menu > Free Shipment Orders',
            ];
        },
    });

    api.feature({
        name: 'World 2 Freebies',
        world: 'W2',
        setup() {
            api.log('World 2 settings ready: F8 menu > Free Cauldron Bubbles / Free Vials / Free Killroy Shop / Free Shipment Orders');
        },
    });

    api.onCleanup(() => {
        if (bubbleEnabled) {
            disableBubbles();
        } else {
            restoreAlchemyPatch();
        }
        if (vialEnabled) {
            disableVials();
        } else {
            if (vialTimer) {
                vialTimer();
                vialTimer = null;
            }
            restoreVialUnlocks();
            if (!bubbleEnabled) {
                restoreAlchemyPatch();
            }
        }
        if (killroyEnabled) {
            disableKillroy();
        } else {
            restoreKillroyCosts();
            restoreKillroyClick();
        }
        if (shipmentEnabled) {
            disableShipments();
        } else {
            restoreOrderCosts();
            restorePostPatch();
        }
    });
})();
