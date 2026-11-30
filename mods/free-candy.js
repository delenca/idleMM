(function freeCandyFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] free candy requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOLDER_KEY = 'scripts.ActorEvents_38';
    const EVENT_NAME = '_event_InvItem4custom';
    const PATCH_FLAG = '__idleonFreeCandyPatch';
    const TIME_CANDY = 'TIME_CANDY';
    const HOURS_KEY = 'idleon-free-candy-hours';
    const DEFAULT_CANDY_HOURS = 168;
    const MAX_CANDY_HOURS = 100000;

    // The vanilla handler only runs when the inventory is open and the mouse is
    // released over the dragged item's own slot. Mirroring those bounds keeps a
    // stale drag id from turning every later click into a candy use.
    const INVENTORY_X_MIN = 640;
    const INVENTORY_X_MAX = 935;
    const INVENTORY_Y_MIN = 135;
    const INVENTORY_Y_MAX = 430;
    const INVENTORY_CELL = 74;

    let enabled = false;
    let candyHours = loadCandyHours();
    let original = null;
    let patched = null;
    let afkHolder = null;
    let saveHolder = null;

    function loadCandyHours() {
        try {
            const stored = Number(window.localStorage.getItem(HOURS_KEY));
            if (Number.isFinite(stored) && stored > 0) {
                return Math.max(1, Math.min(MAX_CANDY_HOURS, stored));
            }
        } catch {
            // localStorage can be unavailable; fall back to the default.
        }
        return DEFAULT_CANDY_HOURS;
    }

    function setCandyHours(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return candyHours;
        }
        candyHours = Math.max(1, Math.min(MAX_CANDY_HOURS, number));
        try {
            window.localStorage.setItem(HOURS_KEY, String(candyHours));
        } catch {
            // Persistence is optional.
        }
        return candyHours;
    }

    function describeSkip(skip) {
        const hours = skip / 3600;
        if (hours >= 1) {
            return `${Number.isInteger(hours) ? hours : hours.toFixed(2)} hours`;
        }
        return `${Math.round(skip / 60)} minutes`;
    }

    function getMousePosition() {
        const game = api.getGame();
        const input = game && game['com.stencyl.Input'];
        if (!input) {
            return null;
        }
        const x = Number(input.mouseX);
        const y = Number(input.mouseY);
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            return null;
        }
        return { x, y };
    }

    function isCandyClick(context) {
        if (!context) {
            return false;
        }
        if (context.wrapper && context.wrapper.enabled === false) {
            return false;
        }
        if (Number(context._PixelType) !== 2 || Number(context._DummyType2Dead) !== 7) {
            return false;
        }
        const gga = api.getGGA();
        if (!gga || Number(gga.MenuType) !== 1) {
            return false;
        }
        const mouse = getMousePosition();
        if (!mouse) {
            return false;
        }
        if (!(mouse.x > INVENTORY_X_MIN && mouse.x < INVENTORY_X_MAX)) {
            return false;
        }
        if (!(mouse.y > INVENTORY_Y_MIN && mouse.y < INVENTORY_Y_MAX)) {
            return false;
        }
        const slot = Math.round(
            Math.floor((mouse.x - INVENTORY_X_MIN) / INVENTORY_CELL) +
            4 * Math.floor((mouse.y - INVENTORY_Y_MIN) / INVENTORY_CELL) +
            16 * Math.round(Number(gga.InventorySelected) || 0)
        );
        return slot === Math.round(Number(context._ItemDragID) || 0);
    }

    function getHolder() {
        const game = api.getGame();
        const holder = game && game[HOLDER_KEY];
        return (holder && holder.prototype) || null;
    }

    function findStaticHolder(methodName) {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        for (const key of Object.keys(game)) {
            const value = game[key];
            if (typeof value === 'function' && typeof value[methodName] === 'function') {
                return value;
            }
        }
        return null;
    }

    function getCandyItem(context) {
        const gga = api.getGGA();
        if (!gga || !context) {
            return null;
        }
        const order = gga.InventoryOrder;
        const quantities = gga.ItemQuantity;
        const definitions = gga.ItemDefinitionsGET && gga.ItemDefinitionsGET.h;
        const index = Math.round(Number(context._ItemDragID) || 0);
        if (!order || !quantities || !definitions || !(Number(quantities[index]) > 0)) {
            return null;
        }
        const name = order[index];
        const definition = name && definitions[name] && definitions[name].h;
        if (!definition || definition.Type !== TIME_CANDY) {
            return null;
        }
        return { index, name, id: Math.abs(Number(definition.ID) || 0), quantity: Number(quantities[index]) };
    }

    function isValidTarget(definition) {
        const values = definition && definition.h;
        if (!values || values.Type !== 'Monster') {
            return false;
        }
        const type = values.AFKtype;
        return type !== undefined && type !== null && type !== 'Nothing' && type !== 'Cooking' && type !== 'Laboratory';
    }

    function fallbackTarget(monsters, world) {
        if (!monsters) {
            return null;
        }
        const prefix = world ? `w${Number(String(world).replace(/\D/g, ''))}` : null;
        const candidates = Object.keys(monsters).filter((name) => isValidTarget(monsters[name]));
        if (prefix) {
            const local = candidates.find((name) => name.toLowerCase().startsWith(prefix));
            if (local) {
                return local;
            }
        }
        return candidates.find((name) => String(monsters[name].h.AFKtype) === 'FIGHTING') || candidates[0] || null;
    }

    function resolveTarget(gga) {
        const monsters = gga.MonsterDefinitionsGET && gga.MonsterDefinitionsGET.h;
        if (isValidTarget(monsters && monsters[gga.AFKtarget])) {
            return monsters[gga.AFKtarget];
        }
        const world = api.getCurrentWorld ? api.getCurrentWorld() : null;
        const replacement = fallbackTarget(monsters, world);
        if (!replacement) {
            return null;
        }
        gga.AFKtarget = replacement;
        return monsters[replacement];
    }

    function getBehavior(actor, name) {
        if (!actor || !actor.behaviors || typeof actor.behaviors.getBehavior !== 'function') {
            return null;
        }
        try {
            return actor.behaviors.getBehavior(name) || null;
        } catch {
            return null;
        }
    }

    function prepareUi(gga) {
        const actors = gga.PixelHelperActor || [];
        const gainsBehavior = getBehavior(actors[23], 'ActorEvents_577');
        if (gainsBehavior && Array.isArray(gainsBehavior._GenINFO)) {
            gainsBehavior._GenINFO[86] = 1;
        }
        gga.MenuType = 0;
        gga.MenuType2 = 0;

        const postOffice = getBehavior(actors[5], 'ActorEvents_232');
        if (postOffice) {
            postOffice._TRIGGERtext = 'z';
        }
        if (actors[5] && typeof actors[5].shout === 'function') {
            try {
                actors[5].shout('_customEvent_PostOfficeIMG');
            } catch {
                // The cosmetic post-office animation is optional.
            }
        }
    }

    function candySkipSeconds(item) {
        // The 1-hour candy uses the configurable duration instead of one hour.
        if (item.id === 60 || /^Timecandy1$/i.test(String(item.name))) {
            return Math.round(candyHours * 3600);
        }
        return Math.max(3600, 60 * item.id);
    }

    function consumeCandy(gga, index) {
        const quantities = gga.ItemQuantity;
        const order = gga.InventoryOrder;
        if (!quantities || !order) {
            return;
        }
        quantities[index] = Math.max(0, Math.round(Number(quantities[index]) - 1));
        if (quantities[index] <= 0) {
            order[index] = 'Blank';
            quantities[index] = 0;
        }
    }

    function useCandy(gga, item) {
        const previousTarget = gga.AFKtarget;
        const definition = resolveTarget(gga);
        if (!definition) {
            api.log('Free Candy: no usable AFK target was found');
            return false;
        }

        if (!afkHolder) {
            afkHolder = findStaticHolder('_customBlock_AFKgains');
        }
        if (!afkHolder) {
            api.log('Free Candy: AFK gains helper is not available yet');
            return false;
        }

        prepareUi(gga);

        let skip = 3600;
        const time = gga.TimeAway && gga.TimeAway.h;
        if (time) {
            skip = candySkipSeconds(item);
            time.Player = (Number(time.GlobalTime) || 0) - skip;
        }

        let rewards = null;
        try {
            rewards = afkHolder._customBlock_AFKgains(String(definition.h.AFKtype), gga.DummyList);
            gga.DummyMap = rewards;
        } catch (error) {
            api.log(`Free Candy: AFK gains failed for ${gga.AFKtarget}/${definition.h.AFKtype}: ${error.message}`);
            return false;
        } finally {
            gga.AFKtarget = previousTarget;
        }

        consumeCandy(gga, item.index);

        if (!saveHolder) {
            saveHolder = findStaticHolder('_customBlock_SaveGamee');
        }
        if (saveHolder) {
            try {
                saveHolder._customBlock_SaveGamee();
            } catch {
                // Saving is cosmetic client-side; the gains screen is already built.
            }
        }

        const keys = rewards && rewards.h ? Object.keys(rewards.h) : [];
        api.log(`Free Candy: used ${item.name} for ${describeSkip(skip)} (${keys.length} reward types)`);
        return keys.length > 0;
    }

    function ensurePatch() {
        const holder = getHolder();
        const current = holder && holder[EVENT_NAME];
        if (!holder || typeof current !== 'function') {
            api.log('Candy item handler not available yet');
            return false;
        }
        if (current[PATCH_FLAG]) {
            return true;
        }

        original = current;
        patched = function (...args) {
            const item = enabled && this && isCandyClick(this) ? getCandyItem(this) : null;
            if (!item) {
                return original.apply(this, args);
            }

            const gga = api.getGGA();
            if (!gga) {
                return original.apply(this, args);
            }

            if (useCandy(gga, item)) {
                return undefined;
            }
            return original.apply(this, args);
        };
        patched[PATCH_FLAG] = true;
        holder[EVENT_NAME] = patched;
        return true;
    }

    function restorePatch() {
        const holder = getHolder();
        const current = holder && holder[EVENT_NAME];
        if (holder && original && (current === patched || (current && current[PATCH_FLAG]))) {
            holder[EVENT_NAME] = original;
        }
        original = null;
        patched = null;
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            restorePatch();
            api.log('Free Candy disabled');
            return;
        }
        if (!ensurePatch()) {
            return;
        }
        enabled = true;
        api.log(`Free Candy enabled: 1-hour candies give ${candyHours} hours on every map`);
    }

    function candyHoursCommand(args) {
        const text = String(args == null ? '' : args).trim();
        if (!text) {
            api.log(`Free Candy: 1-hour candy gives ${candyHours} hours (default ${DEFAULT_CANDY_HOURS})`);
            return;
        }
        const value = setCandyHours(text);
        api.log(`Free Candy: 1-hour candy now gives ${value} hours`);
    }

    api.command('freecandy', toggle, 'allow time candies on every map', { world: 'all' });
    api.command('freecandyhours', candyHoursCommand, 'set how many hours the 1-hour Time Candy gives', { world: 'all' });
    api.command('candyhours', (args) => candyHoursCommand(args), 'set how many hours the 1-hour Time Candy gives', { world: 'all' });
    api.menu('Free Candy', toggle, 'use Time Candies on any map', { world: 'all' });
    api.menu('Free Candy Hours', () => {
        api.log(`Free Candy: 1-hour candy gives ${candyHours} hours`);
    }, 'how many hours the 1-hour Time Candy gives (default 168)', {
        world: 'all',
        control: 'number',
        min: 1,
        max: MAX_CANDY_HOURS,
        step: 1,
        getValue: () => candyHours,
        setValue: setCandyHours,
        format: (value) => `${value} hours`,
    });
    api.feature({
        name: 'Free Candy',
        world: 'all',
        active: () => enabled,
        status() {
            const gga = api.getGGA();
            const player = gga && gga.TimeAway && gga.TimeAway.h && gga.TimeAway.h.Player;
            return [
                `Free Candy: ${enabled ? 'ON' : 'OFF'}`,
                `1-hour candy duration: ${candyHours} hours`,
                player === undefined ? '' : `Local AFK timer offset: ${Number(player) || 0}`,
                'Toggle via F8 menu > Free Candy; set hours via F8 menu > Free Candy Hours',
            ];
        },
    });

    api.onCleanup(() => {
        enabled = false;
        restorePatch();
    });
})();
