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

    let fastSailingEnabled = false;
    let freeCrewEnabled = false;
    let freeGamingEnabled = false;
    let easyPaletteEnabled = false;
    let holeFreeEnabled = false;

    let sailingOriginal = null;
    let sailingPatched = null;
    let gamingOriginal = null;
    let gamingPatched = null;
    let holesOriginal = null;
    let holesPatched = null;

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
            return gamingOriginal.apply(this, args);
        };
        gamingPatched[GAMING_FLAG] = true;
        holder._customBlock_GamingStatType = gamingPatched;
        return true;
    }

    function restoreGamingPatch() {
        if (freeGamingEnabled || easyPaletteEnabled) {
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

    function ensureHolesPatch() {
        const holder = getHolder(HOLES_HOLDER_KEY);
        const current = holder && holder._customBlock_Holes2;
        if (!holder || typeof current !== 'function') {
            api.log('The_Hole upgrade function not available yet');
            return false;
        }
        if (current[HOLES_FLAG]) {
            return true;
        }

        holesOriginal = current;
        holesPatched = function (...args) {
            if (
                holeFreeEnabled &&
                String(args[0]) === 'Cglunko_upgCost' &&
                Number(api.getCurrentMapId()) === 216
            ) {
                return 0;
            }
            return holesOriginal.apply(this, args);
        };
        holesPatched[HOLES_FLAG] = true;
        holder._customBlock_Holes2 = holesPatched;
        return true;
    }

    function restoreHolesPatch() {
        const holder = getHolder(HOLES_HOLDER_KEY);
        const current = holder && holder._customBlock_Holes2;
        if (holder && holesOriginal && (current === holesPatched || (current && current[HOLES_FLAG]))) {
            holder._customBlock_Holes2 = holesOriginal;
        }
        holesOriginal = null;
        holesPatched = null;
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

    const stopFreeCavern16 = makeToggle({
        featureName: 'Free Cavern 16 Upgrades',
        commands: ['freecavern16', 'freeholeupg'],
        menuName: 'Free Cavern 16 Upgrades',
        description: 'free The_Hole Cavern 16 (Cglunko) upgrades while inside map 216',
        sample() {
            const cost = safeCall(getHolder(HOLES_HOLDER_KEY), '_customBlock_Holes2', ['Cglunko_upgCost', 0, 0]);
            return cost === null ? null : `Cavern 16 upgrade cost: ${cost}`;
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

    api.feature({
        name: 'World 5 Freebies',
        world: 'W5',
        setup() {
            api.log('World 5 settings ready: F8 menu > Fast Sailing / Free Crew Upgrades / Free Gaming Upgrades / Easy Palette Unlocks / Free Cavern 16 Upgrades');
        },
    });

    api.onCleanup(() => {
        stopFastSailing();
        stopFreeCrew();
        stopFreeGaming();
        stopEasyPalette();
        stopFreeCavern16();
        restoreSailingPatch();
        restoreGamingPatch();
        restoreHolesPatch();
    });
})();
