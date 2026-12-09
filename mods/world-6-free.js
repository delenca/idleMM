(function world6FreeFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] world 6 features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const NINJA_HOLDER_KEY = 'scripts.ActorEvents_579';
    const FARM_HOLDER_KEY = 'scripts.ActorEvents_579';
    const NINJA_FLAG = '__idleonFreeW6NinjaPatch';
    const FARM_FLAG = '__idleonFreeW6FarmingPatch';
    const FREE_EXOTIC_PURCHASES = 1000000;

    let emporiumFree = false;
    let sneakingFree = false;
    let marketFree = false;

    let ninjaOriginal = null;
    let ninjaPatched = null;
    let farmOriginal = null;
    let farmPatched = null;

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

    function ensureNinjaPatch() {
        const holder = getHolder(NINJA_HOLDER_KEY);
        const current = holder && holder._customBlock_Ninja;
        if (!holder || typeof current !== 'function') {
            api.log('Jade/Sneaking cost function not available yet');
            return false;
        }
        if (current[NINJA_FLAG]) {
            return true;
        }

        ninjaOriginal = current;
        ninjaPatched = function (...args) {
            const type = String(args[0]);
            if (emporiumFree && type === 'EmporiumCost') {
                return 0;
            }
            if (sneakingFree && type === 'JadeUpgCost') {
                return 0;
            }
            return ninjaOriginal.apply(this, args);
        };
        ninjaPatched[NINJA_FLAG] = true;
        holder._customBlock_Ninja = ninjaPatched;
        return true;
    }

    function restoreNinjaPatch() {
        if (emporiumFree || sneakingFree) {
            return;
        }
        const holder = getHolder(NINJA_HOLDER_KEY);
        const current = holder && holder._customBlock_Ninja;
        if (holder && ninjaOriginal && (current === ninjaPatched || (current && current[NINJA_FLAG]))) {
            holder._customBlock_Ninja = ninjaOriginal;
        }
        ninjaOriginal = null;
        ninjaPatched = null;
    }

    function ensureFarmPatch() {
        const holder = getHolder(FARM_HOLDER_KEY);
        const current = holder && holder._customBlock_FarmingStuffs;
        if (!holder || typeof current !== 'function') {
            api.log('Farming Market cost function not available yet');
            return false;
        }
        if (current[FARM_FLAG]) {
            return true;
        }

        farmOriginal = current;
        farmPatched = function (...args) {
            if (marketFree) {
                const type = String(args[0]);
                if (type === 'MarketCostQTY') {
                    return 0;
                }
                if (type === 'ExoticPurchasesAllowed') {
                    return FREE_EXOTIC_PURCHASES;
                }
                if (type === 'PCTofExoticPurchasesFREE') {
                    // The game refunds the cost when purchases / allowed >= this
                    // percentage. Zero makes every Exotic purchase free.
                    return 0;
                }
            }
            return farmOriginal.apply(this, args);
        };
        farmPatched[FARM_FLAG] = true;
        holder._customBlock_FarmingStuffs = farmPatched;
        return true;
    }

    function restoreFarmPatch() {
        if (marketFree) {
            return;
        }
        const holder = getHolder(FARM_HOLDER_KEY);
        const current = holder && holder._customBlock_FarmingStuffs;
        if (holder && farmOriginal && (current === farmPatched || (current && current[FARM_FLAG]))) {
            holder._customBlock_FarmingStuffs = farmOriginal;
        }
        farmOriginal = null;
        farmPatched = null;
    }

    function sampleNinja(type, args = []) {
        return safeCall(getHolder(NINJA_HOLDER_KEY), '_customBlock_Ninja', [type, ...args]);
    }

    function sampleFarm(type, args = []) {
        return safeCall(getHolder(FARM_HOLDER_KEY), '_customBlock_FarmingStuffs', [type, ...args]);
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
            api.command(command, toggle, description, { world: 'W6' });
        }
        api.menu(menuName, toggle, description, { world: 'W6' });
        api.feature({
            name: featureName,
            world: 'W6',
            active: () => enabled,
            status() {
                const value = sample();
                const lines = Array.isArray(value) ? value : [value == null ? '' : String(value)];
                return [
                    `${featureName}: ${enabled ? 'ON' : 'OFF'}`,
                    ...lines,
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

    const stopJade = makeToggle({
        featureName: 'Free Jade Emporium',
        commands: ['freejade', 'freeemporium'],
        menuName: 'Free Jade Emporium',
        description: 'free World 6 Jade Emporium purchases',
        sample() {
            const cost = sampleNinja('EmporiumCost', [0, 0]);
            return cost === null ? null : `Emporium slot 1 cost: ${cost}`;
        },
        apply(on) {
            if (on) {
                emporiumFree = true;
                if (!ensureNinjaPatch()) {
                    emporiumFree = false;
                    return false;
                }
                return true;
            }
            emporiumFree = false;
            restoreNinjaPatch();
            return true;
        },
    });

    const stopSneaking = makeToggle({
        featureName: 'Free Sneaking Building Upgrades',
        commands: ['freesneak', 'freesneaking', 'freeninjaknowledge'],
        menuName: 'Free Sneaking Building Upgrades',
        description: 'free Sneaking/Ninja Knowledge building upgrades',
        sample() {
            const cost = sampleNinja('JadeUpgCost', [0, 0]);
            return cost === null ? null : `Sneaking upgrade 1 cost: ${cost}`;
        },
        apply(on) {
            if (on) {
                sneakingFree = true;
                if (!ensureNinjaPatch()) {
                    sneakingFree = false;
                    return false;
                }
                return true;
            }
            sneakingFree = false;
            restoreNinjaPatch();
            return true;
        },
    });

    const stopMarket = makeToggle({
        featureName: 'Free Farming Market Upgrades',
        commands: ['freemarket', 'freefarmmarket', 'freeexotic', 'freeexoticmarket'],
        menuName: 'Free Farming Market Upgrades',
        description: 'free World 6 Farming Market and Exotic Market upgrades',
        sample() {
            const qty = sampleFarm('MarketCostQTY', [0, 0]);
            const allowed = sampleFarm('ExoticPurchasesAllowed');
            const freePct = sampleFarm('PCTofExoticPurchasesFREE');
            return [
                qty === null ? '' : `Market tab 1 slot 1 quantity: ${qty}`,
                allowed === null ? '' : `Exotic purchases allowed: ${allowed}`,
                freePct === null ? '' : `Exotic purchases free at: ${freePct}%`,
            ];
        },
        apply(on) {
            if (on) {
                marketFree = true;
                if (!ensureFarmPatch()) {
                    marketFree = false;
                    return false;
                }
                return true;
            }
            marketFree = false;
            restoreFarmPatch();
            return true;
        },
    });

    const FARM_TIERS = [
        { label: 'Basic', tier: 0 },
        { label: 'Earthy', tier: 1 },
        { label: 'Bulbo', tier: 2 },
        { label: 'Sushi', tier: 3 },
        { label: 'Mushie', tier: 4 },
        { label: 'Glassy', tier: 5 },
        { label: 'Medal', tier: 6 },
    ];
    const CROPS_PER_TIER_CLICK = 1000000;

    function addCropsForTier(tierIndex) {
        const gga = api.getGGA();
        const lists = api.getCList();
        const seedInfo = lists && lists.SeedInfo;
        const crop = gga && gga.FarmCrop && gga.FarmCrop.h;
        if (!Array.isArray(seedInfo) || !crop) {
            api.log('Farm crops not available yet');
            return;
        }
        let crops = 0;
        for (const row of seedInfo) {
            if (Number(row && row[1]) !== tierIndex) {
                continue;
            }
            const first = Number(row[2]);
            const last = Number(row[3]);
            for (let id = first; id <= last; id++) {
                crop[id] = Number(crop[id] || 0) + CROPS_PER_TIER_CLICK;
                crops++;
            }
        }
        api.log(`Added ${CROPS_PER_TIER_CLICK.toLocaleString()} to each of ${crops} crops in the ${FARM_TIERS[tierIndex] ? FARM_TIERS[tierIndex].label : tierIndex} tier`);
    }

    for (const { label, tier } of FARM_TIERS) {
        api.menu(
            `Farm: ${label} +1M`,
            () => addCropsForTier(tier),
            `add 1,000,000 of every ${label} tier crop`,
            { world: 'W6', keepOpen: true },
        );
    }

    api.feature({
        name: 'World 6 Freebies',
        world: 'W6',
        setup() {
            api.log('World 6 settings ready: F8 menu > Free Jade Emporium / Free Sneaking Building Upgrades / Free Farming Market Upgrades');
        },
    });

    api.onCleanup(() => {
        stopJade();
        stopSneaking();
        stopMarket();
        restoreNinjaPatch();
        restoreFarmPatch();
    });
})();
