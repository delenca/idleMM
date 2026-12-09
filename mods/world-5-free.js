(function world5FreeFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] world 5 features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const SAIL_HOLDER_KEY = 'scripts.ActorEvents_579';
    const GAMING_HOLDER_KEY = 'scripts.ActorEvents_579';
    const HOLES_HOLDER_KEY = 'scripts.ActorEvents_579';
    const SAIL_FLAG = '__idleonW5SailingPatch';
    const GAMING_FLAG = '__idleonW5GamingPatch';
    const HOLES_FLAG = '__idleonW5HoleFreePatch';
    const FAST_TRAVEL_MINUTES = 1;
    const PALETTE_LUCK = 1000000000;
    const FREE_CREW_COST_TYPES = new Set([
        'BoatUpgCostQty',
        'NewCaptBoatSlot',
        'BuyCaptainCost',
    ]);
    const FREE_GAMING_COST_TYPES = new Set([
        'SuperbitCost',
        'FertilizerUpgCosts',
        'MutateUpgCosts',
        'BoxCost',
        'ImportItemCOST',
        'RatShopCost',
        'AcornShopCost',
    ]);
    // Every currency cost returned by _customBlock_Holes / _customBlock_Holes2
    // (buildings, measurements, the well, bells, harp, jars, temple torches,
    // fountain, marbleizing, lamp wishes and the Cglunko cavern).
    const FREE_HOLES_COST_TYPES = new Set([
        'BuildCost',
        'MeasurementCost',
        'WellOpal_cost',
        'BellCosts',
        'HarpNewNote_Cost',
        'JarNewJar_Cost',
        'TempleTorchCost',
        'Fountain_OpalCost',
        'Cost_FountainUPG',
        'LampWishCost',
        'Cglunko_upgCost',
        'Fount_MarbleizeCost',
    ]);
    // Matching "can I afford it" checks so every upgrade button is enabled.
    const FREE_HOLES_AFFORD_TYPES = new Set([
        'CanWeAffordCreate',
        'CanWeAffordMeasurement',
        'BellUpgAfford',
        'CanWeAfford_Harp',
        'CanWeAfford_Jar',
        'CanWeAfford_Well',
        'CanWeAffordTemple',
        'CanWeAfford_Fountain',
        'CanWeAfford_FountainUPG',
        'CanWeAfford_Marbleize',
    ]);

    let fastSailingEnabled = false;
    let freeCrewEnabled = false;
    let freeGamingEnabled = false;
    let easyPaletteEnabled = false;
    let snailAlwaysEnabled = false;
    let holeFreeEnabled = false;
    let roomBoostEnabled = false;

    let sailingOriginal = null;
    let sailingPatched = null;
    let gamingOriginal = null;
    let gamingPatched = null;
    let holesOriginal = null;
    let holesPatched = null;
    let holesMainOriginal = null;
    let holesMainPatched = null;

    function getHolder(key) {
        const game = api.getGame();
        return (game && game[key]) || null;
    }

    function safeCall(holder, name, args) {
        if (!holder || typeof holder[name] !== 'function') {
            return null;
        }
        try {
            return holder[name](...args);
        } catch {
            return null;
        }
    }

    function fastTravelSpeed(...originalArgs) {
        const originalSpeed = Number(sailingOriginal.apply(this, originalArgs));
        if (!Number.isFinite(originalSpeed)) {
            return originalSpeed;
        }

        // Active trips are already capped at 60 * distance / Minimumtraveltime.
        // Return trips and cloud discovery skip that cap and can still take
        // hours on long routes, so give them the same minimum speed.
        const boatIndex = Number(originalArgs[1]);
        const boats = api.getGGA() && api.getGGA().Boats;
        const islandIndex = boats && Number(boats[boatIndex] && boats[boatIndex][1]);
        if (!Number.isFinite(islandIndex) || islandIndex < 0) {
            return originalSpeed;
        }
        const distance = Number(sailingOriginal.call(this, 'IslandDistance', islandIndex, 0));
        if (!Number.isFinite(distance) || distance <= 0) {
            return originalSpeed;
        }
        return Math.max(originalSpeed, (60 * distance) / FAST_TRAVEL_MINUTES);
    }

    function ensureSailingPatch() {
        const holder = getHolder(SAIL_HOLDER_KEY);
        const current = holder && holder._customBlock_Sailing;
        if (!holder || typeof current !== 'function') {
            api.log('Sailing function not available yet');
            return false;
        }
        if (current[SAIL_FLAG]) {
            return true;
        }

        sailingOriginal = current;
        sailingPatched = function (...args) {
            const type = String(args[0]);
            if (fastSailingEnabled && type === 'Minimumtraveltime') {
                return FAST_TRAVEL_MINUTES;
            }
            if (
                fastSailingEnabled &&
                type === 'BoatSpeed' &&
                (args[2] === undefined || Number(args[2]) === 0)
            ) {
                return fastTravelSpeed.apply(this, args);
            }
            if (freeCrewEnabled && FREE_CREW_COST_TYPES.has(type)) {
                return 0;
            }
            return sailingOriginal.apply(this, args);
        };
        sailingPatched[SAIL_FLAG] = true;
        holder._customBlock_Sailing = sailingPatched;
        return true;
    }

    function restoreSailingPatch() {
        if (fastSailingEnabled || freeCrewEnabled) {
            return;
        }
        const holder = getHolder(SAIL_HOLDER_KEY);
        const current = holder && holder._customBlock_Sailing;
        if (holder && sailingOriginal && (current === sailingPatched || (current && current[SAIL_FLAG]))) {
            holder._customBlock_Sailing = sailingOriginal;
        }
        sailingOriginal = null;
        sailingPatched = null;
    }

    function ensureGamingPatch() {
        const holder = getHolder(GAMING_HOLDER_KEY);
        const current = holder && holder._customBlock_GamingStatType;
        if (!holder || typeof current !== 'function') {
            api.log('Gaming stat function not available yet');
            return false;
        }
        if (current[GAMING_FLAG]) {
            return true;
        }

        gamingOriginal = current;
        gamingPatched = function (...args) {
            const type = String(args[0]);
            if (freeGamingEnabled && FREE_GAMING_COST_TYPES.has(type)) {
                return 0;
            }
            if (easyPaletteEnabled && type === 'PaletteLuck') {
                return PALETTE_LUCK;
            }
            if (snailAlwaysEnabled && type === 'SnailStuff' && Number(args[1]) === 0) {
                // SnailStuff 0 is the Snail upgrade success chance, rolled as
                // randomFloat() < chance. 1 always succeeds.
                return 1;
            }
            return gamingOriginal.apply(this, args);
        };
        gamingPatched[GAMING_FLAG] = true;
        holder._customBlock_GamingStatType = gamingPatched;
        return true;
    }

    function restoreGamingPatch() {
        if (freeGamingEnabled || easyPaletteEnabled || snailAlwaysEnabled) {
            return;
        }
        const holder = getHolder(GAMING_HOLDER_KEY);
        const current = holder && holder._customBlock_GamingStatType;
        if (holder && gamingOriginal && (current === gamingPatched || (current && current[GAMING_FLAG]))) {
            holder._customBlock_GamingStatType = gamingOriginal;
        }
        gamingOriginal = null;
        gamingPatched = null;
    }

    function holesCostOverride(type) {
        if (FREE_HOLES_COST_TYPES.has(type)) {
            return 0;
        }
        if (FREE_HOLES_AFFORD_TYPES.has(type)) {
            return 1;
        }
        return null;
    }

    function ensureHolesPatch() {
        const holder = getHolder(HOLES_HOLDER_KEY);
        const current = holder && holder._customBlock_Holes2;
        const currentMain = holder && holder._customBlock_Holes;
        if (!holder || typeof current !== 'function' || typeof currentMain !== 'function') {
            api.log('The_Hole upgrade function not available yet');
            return false;
        }
        if (current[HOLES_FLAG] && currentMain[HOLES_FLAG]) {
            return true;
        }

        holesOriginal = current;
        holesPatched = function (...args) {
            if (holeFreeEnabled) {
                const override = holesCostOverride(String(args[0]));
                if (override !== null) {
                    return override;
                }
            }
            return holesOriginal.apply(this, args);
        };
        holesPatched[HOLES_FLAG] = true;
        holder._customBlock_Holes2 = holesPatched;

        holesMainOriginal = currentMain;
        holesMainPatched = function (...args) {
            if (roomBoostEnabled && String(args[0]) === 'MotherlodeEffBase') {
                // The cavern room monsters (Motherlode, Bug14, MotherlodeTREE,
                // MotherlodeFISH) use this as their Defence. A tiny value lets
                // any hit connect and kill them while keeping the ore-value
                // formula finite.
                return 1;
            }
            if (holeFreeEnabled) {
                const override = holesCostOverride(String(args[0]));
                if (override !== null) {
                    return override;
                }
            }
            return holesMainOriginal.apply(this, args);
        };
        holesMainPatched[HOLES_FLAG] = true;
        holder._customBlock_Holes = holesMainPatched;
        return true;
    }

    function restoreHolesPatch() {
        if (holeFreeEnabled || roomBoostEnabled) {
            return;
        }
        const holder = getHolder(HOLES_HOLDER_KEY);
        const current = holder && holder._customBlock_Holes2;
        if (holder && holesOriginal && (current === holesPatched || (current && current[HOLES_FLAG]))) {
            holder._customBlock_Holes2 = holesOriginal;
        }
        const currentMain = holder && holder._customBlock_Holes;
        if (holder && holesMainOriginal && (currentMain === holesMainPatched || (currentMain && currentMain[HOLES_FLAG]))) {
            holder._customBlock_Holes = holesMainOriginal;
        }
        holesOriginal = null;
        holesPatched = null;
        holesMainOriginal = null;
        holesMainPatched = null;
    }

    function sampleSailing(type, args = []) {
        return safeCall(getHolder(SAIL_HOLDER_KEY), '_customBlock_Sailing', [type, ...args]);
    }

    function sampleGaming(type, args = []) {
        return safeCall(getHolder(GAMING_HOLDER_KEY), '_customBlock_GamingStatType', [type, ...args]);
    }

    function makeToggle({ featureName, commands, menuName, description, sample, apply }) {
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
            api.command(command, toggle, description, { world: 'W5' });
        }
        api.menu(menuName, toggle, description, { world: 'W5' });
        api.feature({
            name: featureName,
            world: 'W5',
            active: () => enabled,
            status() {
                const value = sample();
                return [
                    `${featureName}: ${enabled ? 'ON' : 'OFF'}`,
                    value === null ? '' : value,
                    `Toggle via F8 menu > ${menuName}`,
                ];
            },
        });

        return () => {
            if (enabled) {
                apply(false);
                enabled = false;
            }
        };
    }

    const stopFastSailing = makeToggle({
        featureName: 'Fast Sailing',
        commands: ['fastsailing', 'fastsail'],
        menuName: 'Fast Sailing',
        description: 'make every Sailing trip, including return and cloud trips, take about a minute',
        sample() {
            const min = sampleSailing('Minimumtraveltime');
            const speed = sampleSailing('BoatSpeed', [0, 0]);
            if (min === null) {
                return null;
            }
            return `Minimum time: ${min} min${speed === null ? '' : `, boat 1 speed: ${speed}`}`;
        },
        apply(on) {
            if (on) {
                fastSailingEnabled = true;
                if (!ensureSailingPatch()) {
                    fastSailingEnabled = false;
                    return false;
                }
                return true;
            }
            fastSailingEnabled = false;
            restoreSailingPatch();
            return true;
        },
    });

    const stopFreeCrew = makeToggle({
        featureName: 'Free Crew Upgrades',
        commands: ['freecrew', 'freecaptains'],
        menuName: 'Free Crew Upgrades',
        description: 'free Sailing boat/captain upgrades',
        sample() {
            const boat = sampleSailing('BoatUpgCostQty', [0, 0]);
            const slot = sampleSailing('NewCaptBoatSlot', [0, 1]);
            const captain = sampleSailing('BuyCaptainCost', [0, 0]);
            if (boat === null || slot === null || captain === null) {
                return null;
            }
            return `Boat / slot / captain: ${boat} / ${slot} / ${captain}`;
        },
        apply(on) {
            if (on) {
                freeCrewEnabled = true;
                if (!ensureSailingPatch()) {
                    freeCrewEnabled = false;
                    return false;
                }
                return true;
            }
            freeCrewEnabled = false;
            restoreSailingPatch();
            return true;
        },
    });

    const stopFreeGaming = makeToggle({
        featureName: 'Free Gaming Upgrades',
        commands: ['freegaming', 'freegamingupg'],
        menuName: 'Free Gaming Upgrades',
        description: 'free all Gaming upgrade costs',
        sample() {
            const superbit = sampleGaming('SuperbitCost', [1, 0]);
            const fertilizer = sampleGaming('FertilizerUpgCosts', [0, 0]);
            const mutate = sampleGaming('MutateUpgCosts', [0, 0]);
            const rat = sampleGaming('RatShopCost', [0, 0]);
            const acorn = sampleGaming('AcornShopCost', [0, 0]);
            if (superbit === null || fertilizer === null || mutate === null || rat === null || acorn === null) {
                return null;
            }
            return `Bits / fertilizer / mutate / rat / acorn: ${superbit} / ${fertilizer} / ${mutate} / ${rat} / ${acorn}`;
        },
        apply(on) {
            if (on) {
                freeGamingEnabled = true;
                if (!ensureGamingPatch()) {
                    freeGamingEnabled = false;
                    return false;
                }
                return true;
            }
            freeGamingEnabled = false;
            restoreGamingPatch();
            return true;
        },
    });

    const stopEasyPalette = makeToggle({
        featureName: 'Easy Palette Unlocks',
        commands: ['easypalette', 'freepalette'],
        menuName: 'Easy Palette Unlocks',
        description: 'make Gaming Palette colour unlocks and levels easy',
        sample() {
            const luck = sampleGaming('PaletteLuck');
            const levelUp = sampleGaming('LVupChance', [0, 0]);
            const unlock = sampleGaming('PalUnlockChance', [1, 0]);
            if (luck === null) {
                return null;
            }
            return `Luck: ${luck}${levelUp === null || unlock === null ? '' : `, level/unlock chance: ${levelUp} / ${unlock}`}`;
        },
        apply(on) {
            if (on) {
                easyPaletteEnabled = true;
                if (!ensureGamingPatch()) {
                    easyPaletteEnabled = false;
                    return false;
                }
                return true;
            }
            easyPaletteEnabled = false;
            restoreGamingPatch();
            return true;
        },
    });

    const stopSnail = makeToggle({
        featureName: 'Gaming Snail Always Succeeds',
        commands: ['snailwin', 'easysnail', 'snailsuccess'],
        menuName: 'Gaming Snail Always Succeeds',
        description: 'every Gaming Snail upgrade succeeds',
        sample() {
            const success = sampleGaming('SnailStuff', [0, 0]);
            const reset = sampleGaming('SnailStuff', [1, 0]);
            if (success === null) {
                return null;
            }
            return `Success / reset chance: ${success} / ${reset}`;
        },
        apply(on) {
            snailAlwaysEnabled = on;
            if (on) {
                if (!ensureGamingPatch()) {
                    snailAlwaysEnabled = false;
                    return false;
                }
                return true;
            }
            restoreGamingPatch();
            return true;
        },
    });

    let logNoSkullEnabled = false;
    let logReadyEnabled = false;

    const stopNoSkullCards = makeToggle({
        featureName: 'Gaming Log No Skull Cards',
        commands: ['noskullcards', 'logwin', 'easylog'],
        menuName: 'Gaming Log No Skull Cards',
        description: 'no skull cards for rounds 1-10; turns itself off after round 10',
        sample() {
            return `No skull cards: ${logNoSkullEnabled ? 'on' : 'off'}`;
        },
        apply(on) {
            logNoSkullEnabled = on;
            window.__idleonModNoSkullCards = on;
            return true;
        },
    });

    api.onTick(() => {
        // The N.js hook clears the flag after round 10; switch the toggle off
        // so the menu reflects it.
        if (logNoSkullEnabled && !window.__idleonModNoSkullCards) {
            stopNoSkullCards();
        }
    }, 1000);

    const LOG_CHARGE_READY = 80000;

    function fillLogCharge() {
        // GamingSprout[30][1] is the Log charge; the Log opens once it is full.
        const gga = api.getGGA();
        const row = gga && gga.GamingSprout && gga.GamingSprout[30];
        if (!row || typeof row.length !== 'number' || row.length < 2) {
            return false;
        }
        if (Number(row[1]) < LOG_CHARGE_READY) {
            row[1] = LOG_CHARGE_READY;
        }
        return true;
    }

    const stopLogReady = makeToggle({
        featureName: 'Gaming Log Always Ready',
        commands: ['logready'],
        menuName: 'Gaming Log Always Ready',
        description: 'keep the Gaming Log charge full so it can always be opened',
        sample() {
            const gga = api.getGGA();
            const row = gga && gga.GamingSprout && gga.GamingSprout[30];
            return row ? `Log charge: ${row[1]} / ${LOG_CHARGE_READY}` : null;
        },
        apply(on) {
            logReadyEnabled = on;
            if (on) {
                fillLogCharge();
            }
            return true;
        },
    });

    api.onTick(() => {
        if (logReadyEnabled) {
            fillLogCharge();
        }
    }, 1000);

    const stopFreeCavern = makeToggle({
        featureName: 'Free Cavern Upgrades',
        commands: ['freecavern', 'freecavern16', 'freeholeupg'],
        menuName: 'Free Cavern Upgrades',
        description: 'free every upgrade inside The Hole / Cavern',
        sample() {
            const build = safeCall(getHolder(HOLES_HOLDER_KEY), '_customBlock_Holes', ['BuildCost', 0, 0]);
            const measure = safeCall(getHolder(HOLES_HOLDER_KEY), '_customBlock_Holes', ['MeasurementCost', 0, 0]);
            const cglunko = safeCall(getHolder(HOLES_HOLDER_KEY), '_customBlock_Holes2', ['Cglunko_upgCost', 0, 0]);
            if (build === null) {
                return null;
            }
            return `Build / measurement / Cglunko: ${build} / ${measure} / ${cglunko}`;
        },
        apply(on) {
            if (on) {
                holeFreeEnabled = true;
                if (!ensureHolesPatch()) {
                    holeFreeEnabled = false;
                    return false;
                }
                return true;
            }
            holeFreeEnabled = false;
            restoreHolesPatch();
            return true;
        },
    });

    const stopInstantRooms = makeToggle({
        featureName: 'Instant Cavern Rooms',
        commands: ['cavernrooms', 'instantcavern'],
        menuName: 'Instant Cavern Rooms',
        description: 'fill the Mining/Logging/Fishing/Catching cavern rooms so one click completes them',
        sample() {
            const holder = getHolder(HOLES_HOLDER_KEY);
            const mining = safeCall(holder, '_customBlock_Holes', ['TotalOreREQ', 0, 0]);
            const catching = safeCall(holder, '_customBlock_Holes', ['TotalOreREQ', 1, 0]);
            if (mining === null) {
                return null;
            }
            return `Ore needed (Mining/Catching): ${mining} / ${catching}`;
        },
        apply(on) {
            roomBoostEnabled = on;
            if (on) {
                if (!ensureHolesPatch()) {
                    roomBoostEnabled = false;
                    return false;
                }
                return true;
            }
            restoreHolesPatch();
            return true;
        },
    });

    api.onTick(() => {
        if (!roomBoostEnabled) {
            return;
        }
        const gga = api.getGGA();
        const holder = getHolder(HOLES_HOLDER_KEY);
        if (!gga || Number(gga.CurrentMap) !== 216 || !Array.isArray(gga.Holes)) {
            return;
        }
        const ore = gga.Holes[11];
        if (!Array.isArray(ore)) {
            return;
        }
        for (let room = 0; room < 4; room++) {
            const required = safeCall(holder, '_customBlock_Holes', ['TotalOreREQ', room, 0]);
            if (required !== null && Number(ore[2 * room]) < Number(required)) {
                ore[2 * room] = Number(required);
            }
        }
    }, 1000);

    const GIVE_HOLDER_KEYS = ['scripts.ActorEvents_124', 'scripts.ActorEvents_266'];
    const GIVE_FN = '_customBlock_GiveItem';
    const SLAB_STACK_QUANTITY = 1000000;

    function getGiveFn() {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        for (const key of GIVE_HOLDER_KEYS) {
            const holder = game[key];
            if (holder && typeof holder[GIVE_FN] === 'function') {
                return holder[GIVE_FN];
            }
        }
        return null;
    }

    function nextMissingSlabItem() {
        const gga = api.getGGA();
        const lists = api.getCList();
        const order = lists && lists.SlabItemSort;
        const owned = gga && gga.Cards && gga.Cards[1];
        if (!order || typeof order.length !== 'number' || !owned || typeof owned.length !== 'number') {
            return null;
        }
        const have = new Set();
        for (let i = 0; i < owned.length; i++) {
            have.add(String(owned[i]));
        }
        for (let i = 0; i < order.length; i++) {
            const name = String(order[i]);
            if (!have.has(name)) {
                return name;
            }
        }
        return '';
    }

    function giveNextSlabItem() {
        const item = nextMissingSlabItem();
        if (item === null) {
            api.log('Slab: item data not available yet');
            return;
        }
        if (item === '') {
            api.log('Slab: every item is already collected');
            return;
        }
        const give = getGiveFn();
        if (!give) {
            api.log('Slab: Give Item helper is unavailable in this game build');
            return;
        }
        const defs = api.getItemDefs();
        const def = defs && defs[item] && defs[item].h;
        const typeGen = def ? String(def.typeGen == null ? '' : def.typeGen) : '';
        // "a" types (equipment, obols, ...) cap at 1 per slot, everything else stacks.
        const quantity = typeGen.charAt(0) === 'a' ? 1 : SLAB_STACK_QUANTITY;
        const gga = api.getGGA();
        const saved = gga ? { dummyText2: gga.DummyText2, menuType2: gga.MenuType2 } : null;
        try {
            if (gga) {
                gga.DummyText2 = '';
                gga.MenuType2 = 0;
            }
            give(item, quantity);
            api.log(`Slab: added ${quantity.toLocaleString('en-US')} x ${item}`);
        } catch (error) {
            api.log(`Slab: failed to add ${item}: ${error.message}`);
        } finally {
            if (gga && saved) {
                gga.DummyText2 = saved.dummyText2;
                gga.MenuType2 = saved.menuType2;
            }
        }
    }

    api.command('slabnext', giveNextSlabItem, 'give the next missing Slab item', { world: 'W5' });
    api.command('nextslab', giveNextSlabItem, 'give the next missing Slab item', { world: 'W5' });
    api.menu('Slab: Next Missing Item', giveNextSlabItem, 'give the next missing Slab item (1M if stackable)', { world: 'W5', keepOpen: true });

    api.feature({
        name: 'World 5 Freebies',
        world: 'W5',
        setup() {
            api.log('World 5 settings ready: F8 menu > Fast Sailing / Free Crew Upgrades / Free Gaming Upgrades / Easy Palette Unlocks / Gaming Snail Always Succeeds / Gaming Log No Skull Cards / Gaming Log Always Ready / Free Cavern Upgrades / Instant Cavern Rooms');
        },
    });

    api.onCleanup(() => {
        stopFastSailing();
        stopFreeCrew();
        stopFreeGaming();
        stopEasyPalette();
        stopSnail();
        stopNoSkullCards();
        stopLogReady();
        stopFreeCavern();
        stopInstantRooms();
        restoreSailingPatch();
        restoreGamingPatch();
        restoreHolesPatch();
    });
})();
