(function world7FreeFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] world 7 features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const OBS_HOLDER_KEY = 'scripts.ActorEvents_579';
    const MENA_HOLDER_KEY = 'scripts.ActorEvents_189';
    const THINGIES_HOLDER_KEY = 'scripts.ActorEvents_579';
    const MINE_HOLDER_KEY = 'scripts.ActorEvents_579';
    const SUSHI_HOLDER_KEY = 'scripts.ActorEvents_579';
    const JELLY_HOLDER_KEY = 'scripts.ActorEvents_189';
    const OBS_FLAG = '__idleonW7ObsGuaranteePatch';
    const MENA_FLAG = '__idleonW7MenagerieFreePatch';
    const THINGIES_FLAG = '__idleonW7FreeThingiesPatch';
    const MINE_FLAG = '__idleonW7FreeMinePatch';
    const SUSHI_FLAG = '__idleonW7FreeSushiPatch';
    const JELLY_FLAG = '__idleonW7FreeJellyPatch';
    const FORCED_ROLL = 1000000000;

    let observationsEnabled = false;
    let observationOriginal = null;
    let observationPatched = null;

    let menagerieEnabled = false;
    let menagerieOriginal = null;
    let menageriePatched = null;

    let mapFreeEnabled = false;
    let thingiesOriginal = null;
    let thingiesPatched = null;
    let mineOriginal = null;
    let minePatched = null;
    let sushiOriginal = null;
    let sushiPatched = null;
    let jellyOriginal = null;
    let jellyPatched = null;

    function currentMapId() {
        const id = Number(api.getCurrentMapId());
        return Number.isFinite(id) ? id : -1;
    }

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

    function forcedObservationRoll() {
        const gga = api.getGGA();
        if (!gga) {
            return null;
        }
        let value = FORCED_ROLL;
        const rows = gga.CustomLists && gga.CustomLists.h && gga.CustomLists.h.Occurrences;
        if (Array.isArray(rows)) {
            for (const row of rows) {
                if (Number(row && row[2]) === Number(gga.CurrentMap)) {
                    value = Math.max(value, Number(row[6]) + 1);
                }
            }
        }
        return value;
    }

    function ensureObservationPatch() {
        const holder = getHolder(OBS_HOLDER_KEY);
        const current = holder && holder._customBlock_ResearchStuff;
        if (!holder || typeof current !== 'function') {
            api.log('Observation roll function not available yet');
            return false;
        }
        if (current[OBS_FLAG]) {
            return true;
        }

        observationOriginal = current;
        observationPatched = function (...args) {
            const type = String(args[0]);
            if (observationsEnabled && (type === 'MinRoll' || type === 'MaxRoll')) {
                const forced = forcedObservationRoll();
                if (forced !== null) {
                    return forced;
                }
            }
            return observationOriginal.apply(this, args);
        };
        observationPatched[OBS_FLAG] = true;
        holder._customBlock_ResearchStuff = observationPatched;
        return true;
    }

    function restoreObservationPatch() {
        const holder = getHolder(OBS_HOLDER_KEY);
        const current = holder && holder._customBlock_ResearchStuff;
        if (holder && observationOriginal && (current === observationPatched || (current && current[OBS_FLAG]))) {
            holder._customBlock_ResearchStuff = observationOriginal;
        }
        observationOriginal = null;
        observationPatched = null;
    }

    function ensureMenageriePatch() {
        const holder = getHolder(MENA_HOLDER_KEY);
        const current = holder && holder._customBlock_MenagerieStuff;
        if (!holder || typeof current !== 'function') {
            api.log('Luminous Menagerie cost function not available yet');
            return false;
        }
        if (current[MENA_FLAG]) {
            return true;
        }

        menagerieOriginal = current;
        menageriePatched = function (...args) {
            const type = String(args[0]);
            if (menagerieEnabled && (type === 'Cost' || type === 'SilverJellyCosts' || type === 'PinkJellyCosts')) {
                return 0;
            }
            return menagerieOriginal.apply(this, args);
        };
        menageriePatched[MENA_FLAG] = true;
        holder._customBlock_MenagerieStuff = menageriePatched;
        return true;
    }

    function restoreMenageriePatch() {
        const holder = getHolder(MENA_HOLDER_KEY);
        const current = holder && holder._customBlock_MenagerieStuff;
        if (holder && menagerieOriginal && (current === menageriePatched || (current && current[MENA_FLAG]))) {
            holder._customBlock_MenagerieStuff = menagerieOriginal;
        }
        menagerieOriginal = null;
        menageriePatched = null;
    }

    function ensureThingiesPatch() {
        const holder = getHolder(THINGIES_HOLDER_KEY);
        const current = holder && holder._customBlock_Thingies;
        if (!holder || typeof current !== 'function') {
            api.log('World 7 Thingies cost function not available yet');
            return false;
        }
        if (current[THINGIES_FLAG]) {
            return true;
        }

        thingiesOriginal = current;
        thingiesPatched = function (...args) {
            if (mapFreeEnabled) {
                const type = String(args[0]);
                const map = currentMapId();
                if (map === 304 && (type === 'CoralKidUpgCost' || type === 'DancingCoralCOST')) {
                    return 0;
                }
                if (map === 306 && type === 'Clam_Cost' && (args[2] === undefined || Number(args[2]) === 0)) {
                    return 0;
                }
            }
            return thingiesOriginal.apply(this, args);
        };
        thingiesPatched[THINGIES_FLAG] = true;
        holder._customBlock_Thingies = thingiesPatched;
        return true;
    }

    function restoreThingiesPatch() {
        const holder = getHolder(THINGIES_HOLDER_KEY);
        const current = holder && holder._customBlock_Thingies;
        if (holder && thingiesOriginal && (current === thingiesPatched || (current && current[THINGIES_FLAG]))) {
            holder._customBlock_Thingies = thingiesOriginal;
        }
        thingiesOriginal = null;
        thingiesPatched = null;
    }

    function ensureMinePatch() {
        const holder = getHolder(MINE_HOLDER_KEY);
        const current = holder && holder._customBlock_Minehead;
        if (!holder || typeof current !== 'function') {
            api.log('World 7 Minehead cost function not available yet');
            return false;
        }
        if (current[MINE_FLAG]) {
            return true;
        }

        mineOriginal = current;
        minePatched = function (...args) {
            if (mapFreeEnabled) {
                const type = String(args[0]);
                const map = currentMapId();
                if (map === 316 && type === 'UpgCost') {
                    return 0;
                }
                if (map === 317 && type === 'Glimbo_Cost') {
                    return 0;
                }
                if (map === 317 && type === 'Glimbo_CanAfford') {
                    return 1;
                }
            }
            return mineOriginal.apply(this, args);
        };
        minePatched[MINE_FLAG] = true;
        holder._customBlock_Minehead = minePatched;
        return true;
    }

    function restoreMinePatch() {
        const holder = getHolder(MINE_HOLDER_KEY);
        const current = holder && holder._customBlock_Minehead;
        if (holder && mineOriginal && (current === minePatched || (current && current[MINE_FLAG]))) {
            holder._customBlock_Minehead = mineOriginal;
        }
        mineOriginal = null;
        minePatched = null;
    }

    function ensureSushiPatch() {
        const holder = getHolder(SUSHI_HOLDER_KEY);
        const current = holder && holder._customBlock_SushiStuff;
        if (!holder || typeof current !== 'function') {
            api.log('World 7 Sushi cost function not available yet');
            return false;
        }
        if (current[SUSHI_FLAG]) {
            return true;
        }

        sushiOriginal = current;
        sushiPatched = function (...args) {
            if (mapFreeEnabled && currentMapId() === 318 && String(args[0]) === 'UpgCost') {
                return 0;
            }
            return sushiOriginal.apply(this, args);
        };
        sushiPatched[SUSHI_FLAG] = true;
        holder._customBlock_SushiStuff = sushiPatched;
        return true;
    }

    function restoreSushiPatch() {
        const holder = getHolder(SUSHI_HOLDER_KEY);
        const current = holder && holder._customBlock_SushiStuff;
        if (holder && sushiOriginal && (current === sushiPatched || (current && current[SUSHI_FLAG]))) {
            holder._customBlock_SushiStuff = sushiOriginal;
        }
        sushiOriginal = null;
        sushiPatched = null;
    }

    const MOLTEN_EDGE_MAP = 324;
    let moltenJellyEnabled = false;

    function toggleMoltenJelly() {
        if (moltenJellyEnabled) {
            moltenJellyEnabled = false;
            restoreJellyPatch();
            api.log('Free Molten Jelly Upgrades disabled');
            return;
        }
        moltenJellyEnabled = true;
        if (!ensureJellyPatch()) {
            moltenJellyEnabled = false;
            return;
        }
        api.log('Free Molten Jelly Upgrades enabled: Jelly Operator upgrades are free on Molten Edge');
    }

    function ensureJellyPatch() {
        const holder = getHolder(JELLY_HOLDER_KEY);
        const current = holder && holder._customBlock_JellyOperation;
        if (!holder || typeof current !== 'function') {
            api.log('World 7 Jelly Operation cost function not available yet');
            return false;
        }
        if (current[JELLY_FLAG]) {
            return true;
        }

        jellyOriginal = current;
        jellyPatched = function (...args) {
            // One wrapper serves both settings so turning one off cannot
            // leave the other pointing at a restored function.
            const type = String(args[0]);
            const map = currentMapId();
            if ((mapFreeEnabled && map === 319) || (moltenJellyEnabled && map === MOLTEN_EDGE_MAP)) {
                if (type === 'UpgCost') {
                    return 0;
                }
                if (type === 'CanWeBuyUpg') {
                    return 1;
                }
                if (type === 'UpgLvREQ') {
                    return 0;
                }
            }
            return jellyOriginal.apply(this, args);
        };
        jellyPatched[JELLY_FLAG] = true;
        holder._customBlock_JellyOperation = jellyPatched;
        return true;
    }

    function restoreJellyPatch() {
        if (mapFreeEnabled || moltenJellyEnabled) {
            return;
        }
        const holder = getHolder(JELLY_HOLDER_KEY);
        const current = holder && holder._customBlock_JellyOperation;
        if (holder && jellyOriginal && (current === jellyPatched || (current && current[JELLY_FLAG]))) {
            holder._customBlock_JellyOperation = jellyOriginal;
        }
        jellyOriginal = null;
        jellyPatched = null;
    }

    function toggleMapFreebies() {
        if (mapFreeEnabled) {
            mapFreeEnabled = false;
            restoreThingiesPatch();
            restoreMinePatch();
            restoreSushiPatch();
            restoreJellyPatch();
            api.log('Free W7 Map Upgrades disabled');
            return;
        }
        mapFreeEnabled = true;
        const ready =
            ensureThingiesPatch() &&
            ensureMinePatch() &&
            ensureSushiPatch() &&
            ensureJellyPatch();
        if (!ready) {
            mapFreeEnabled = false;
            restoreThingiesPatch();
            restoreMinePatch();
            restoreSushiPatch();
            restoreJellyPatch();
            return;
        }
        api.log('Free W7 Map Upgrades enabled: map-specific upgrade costs are 0 on maps 304, 306, 316, 317, 318 and 319');
    }

    function toggleObservations() {
        if (observationsEnabled) {
            observationsEnabled = false;
            restoreObservationPatch();
            api.log('Guaranteed Observations disabled');
            return;
        }
        if (!ensureObservationPatch()) {
            return;
        }
        observationsEnabled = true;
        api.log('Guaranteed Observations enabled: observation rolls always succeed in every world');
    }

    function toggleMenagerie() {
        if (menagerieEnabled) {
            menagerieEnabled = false;
            restoreMenageriePatch();
            api.log('Free Luminous Menagerie disabled');
            return;
        }
        if (!ensureMenageriePatch()) {
            return;
        }
        menagerieEnabled = true;
        api.log('Free Luminous Menagerie enabled: all upgrade costs are 0');
    }

    api.command('freeobservations', toggleObservations, 'force observation rolls to succeed in every world', { world: 'all' });
    api.command('freeobs', toggleObservations, 'force observation rolls to succeed in every world', { world: 'all' });
    api.command('obs300', toggleObservations, 'force observation rolls to succeed in every world', { world: 'all' });
    api.menu('Guaranteed Observations', toggleObservations, 'observation rolls always succeed in every world', { world: 'all' });
    api.feature({
        name: 'Guaranteed Observations',
        world: 'all',
        active: () => observationsEnabled,
        status() {
            const holder = getHolder(OBS_HOLDER_KEY);
            const min = safeCall(holder, '_customBlock_ResearchStuff', ['MinRoll', 0, 0]);
            const max = safeCall(holder, '_customBlock_ResearchStuff', ['MaxRoll', 0, 0]);
            const gga = api.getGGA();
            const rolls = gga && gga.Research && gga.Research[7] && gga.Research[7][2];
            return [
                `Guaranteed Observations: ${observationsEnabled ? 'ON' : 'OFF'}`,
                min === null || max === null ? '' : `Roll range: ${min} / ${max}`,
                rolls === undefined ? '' : `Rolls left: ${rolls}`,
                'Toggle via F8 menu > Guaranteed Observations',
            ];
        },
    });

    api.command('freemena', toggleMenagerie, 'toggle free Luminous Menagerie upgrades', { world: 'W7' });
    api.command('freemenagerie', toggleMenagerie, 'toggle free Luminous Menagerie upgrades', { world: 'W7' });
    api.menu('Free Luminous Menagerie', toggleMenagerie, 'free World 7 Menagerie upgrade costs', { world: 'W7' });
    api.feature({
        name: 'Free Luminous Menagerie',
        world: 'W7',
        active: () => menagerieEnabled,
        status() {
            const holder = getHolder(MENA_HOLDER_KEY);
            const c0 = safeCall(holder, '_customBlock_MenagerieStuff', ['Cost', 0, 0]);
            const c1 = safeCall(holder, '_customBlock_MenagerieStuff', ['Cost', 1, 0]);
            const c2 = safeCall(holder, '_customBlock_MenagerieStuff', ['Cost', 2, 0]);
            return [
                `Free Luminous Menagerie: ${menagerieEnabled ? 'ON' : 'OFF'}`,
                c0 === null || c1 === null || c2 === null ? '' : `Upgrade 1 costs: ${c0} / ${c1} / ${c2}`,
                'Toggle via F8 menu > Free Luminous Menagerie',
            ];
        },
    });

    api.command('freew7maps', toggleMapFreebies, 'free map-specific W7 upgrade costs', { world: 'W7' });
    api.command('w7free', toggleMapFreebies, 'free map-specific W7 upgrade costs', { world: 'W7' });
    api.menu('Free W7 Map Upgrades', toggleMapFreebies, 'free upgrades on maps 304, 306, 316, 317, 318 and 319', { world: 'W7' });
    api.command('freemoltenjelly', toggleMoltenJelly, 'free Jelly Operator upgrades on Molten Edge', { world: 'W7' });
    api.command('moltenjelly', toggleMoltenJelly, 'free Jelly Operator upgrades on Molten Edge', { world: 'W7' });
    api.menu('Free Molten Jelly Upgrades', toggleMoltenJelly, 'free Jelly Operator upgrades on Molten Edge (map 324)', { world: 'W7' });
    api.feature({
        name: 'Free Molten Jelly Upgrades',
        world: 'W7',
        active: () => moltenJellyEnabled,
        status() {
            return [
                `Free Molten Jelly Upgrades: ${moltenJellyEnabled ? 'ON' : 'OFF'}`,
                `Current map: ${currentMapId()}`,
                'Toggle via F8 menu > Free Molten Jelly Upgrades',
            ];
        },
    });
    api.feature({
        name: 'Free W7 Map Upgrades',
        world: 'W7',
        active: () => mapFreeEnabled,
        status() {
            const map = currentMapId();
            const thingies = getHolder(THINGIES_HOLDER_KEY);
            const mine = getHolder(MINE_HOLDER_KEY);
            const sushi = getHolder(SUSHI_HOLDER_KEY);
            const jelly = getHolder(JELLY_HOLDER_KEY);
            let detail = 'Supported maps: 304 Coral / 306 Clamworks / 316 Minehead / 317 Glimbo / 318 Sushi / 319 Jelly';
            if (map === 304) {
                const kid = safeCall(thingies, '_customBlock_Thingies', ['CoralKidUpgCost', 1, 0]);
                const coral = safeCall(thingies, '_customBlock_Thingies', ['DancingCoralCOST', 0, 0]);
                detail = `Dancing Coral costs: ${kid} / ${coral}`;
            } else if (map === 306) {
                detail = `Clamworks cost: ${safeCall(thingies, '_customBlock_Thingies', ['Clam_Cost', 0, 0])}`;
            } else if (map === 316) {
                detail = `Minehead cost: ${safeCall(mine, '_customBlock_Minehead', ['UpgCost', 0, 0])}`;
            } else if (map === 317) {
                detail = `Glimbo cost: ${safeCall(mine, '_customBlock_Minehead', ['Glimbo_Cost', 0, 0])}`;
            } else if (map === 318) {
                detail = `Sushi Station cost: ${safeCall(sushi, '_customBlock_SushiStuff', ['UpgCost', 0, 0])}`;
            } else if (map === 319) {
                detail = `Jelly Operator cost: ${safeCall(jelly, '_customBlock_JellyOperation', ['UpgCost', 0, 0])}`;
            }
            return [
                `Free W7 Map Upgrades: ${mapFreeEnabled ? 'ON' : 'OFF'}`,
                detail,
                'Toggle via F8 menu > Free W7 Map Upgrades',
            ];
        },
    });

    api.feature({
        name: 'World 7 Freebies',
        world: 'W7',
        setup() {
            api.log('World 7 settings ready: F8 menu > Guaranteed Observations / Free Luminous Menagerie / Free W7 Map Upgrades');
        },
    });

    api.onCleanup(() => {
        if (observationsEnabled) {
            observationsEnabled = false;
        }
        restoreObservationPatch();
        if (menagerieEnabled) {
            menagerieEnabled = false;
        }
        restoreMenageriePatch();
        if (mapFreeEnabled) {
            mapFreeEnabled = false;
        }
        restoreThingiesPatch();
        restoreMinePatch();
        restoreSushiPatch();
        restoreJellyPatch();
        moltenJellyEnabled = false;
    });
})();
