(function dungeonTweaksFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] dungeon tweaks require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const DUNGEON_FN = '_customBlock_DungeonCalc';
    const DUNGEON_FLAG = '__idleonFreeArcadePatch';
    const GOLD_BALLS_INDEX = 75;
    const GOLD_BALLS_AMOUNT = 1000000000;
    const STAR_TALENTS = 5;
    const STAR_TALENT_MAX = 50;

    let arcadeFree = false;
    let freeItemsEnabled = false;
    let freeShopsEnabled = false;
    let infiniteHpEnabled = false;
    let oneHpEnemiesEnabled = false;
    let gearMaxEnabled = false;
    let lootDiceEnabled = false;
    let starPurchaseEnabled = false;
    let instantWaveEnabled = false;
    let enemyHpOriginals = new Map();
    let enemyBehaviorOriginals = new Map();
    let starTalentsMaxed = false;
    let dungeonHooks = [];
    let starSnapshot = null;

    function getGame() {
        return api.getGame() || null;
    }

    function findDungeonHolders() {
        const game = getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[DUNGEON_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function safeCall(fn, args) {
        if (typeof fn !== 'function') {
            return null;
        }
        try {
            return fn(...args);
        } catch {
            return null;
        }
    }

    function getStarRow() {
        const gga = api.getGGA();
        const rows = gga && gga.DungUpg;
        const row = Array.isArray(rows) ? rows[STAR_TALENTS] : null;
        return Array.isArray(row) ? row : null;
    }

    function ensureDungeonPatch() {
        const holders = findDungeonHolders();
        if (!holders.length) {
            api.log('Arcade cost function not available yet');
            return false;
        }
        for (const holder of holders) {
            const current = holder[DUNGEON_FN];
            if (typeof current !== 'function' || current[DUNGEON_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                const type = String(args[0]);
                if (arcadeFree && type === 'ArcadeCost') {
                    return 0;
                }
                if (freeItemsEnabled && type === 'NpcShopCost') {
                    return 0;
                }
                if (freeShopsEnabled && (type === 'PassiveStatCost' || type === 'PassiveStatCost2')) {
                    return 0;
                }
                if (gearMaxEnabled && type === 'EquipRarityUPchance') {
                    return 1;
                }
                return original.apply(this, args);
            };
            patched[DUNGEON_FLAG] = true;
            holder[DUNGEON_FN] = patched;
            dungeonHooks.push({ holder, original, patched });
        }
        return dungeonHooks.length > 0;
    }

    function restoreDungeonPatch() {
        for (const { holder, original, patched } of dungeonHooks) {
            const current = holder && holder[DUNGEON_FN];
            if (holder && (current === patched || (current && current[DUNGEON_FLAG]))) {
                holder[DUNGEON_FN] = original;
            }
        }
        dungeonHooks = [];
    }

    function maybeRestoreDungeonPatch() {
        if (!arcadeFree && !freeItemsEnabled && !freeShopsEnabled && !gearMaxEnabled) {
            restoreDungeonPatch();
        }
    }

    function sampleArcade(index = 0) {
        const holder = findDungeonHolders()[0];
        return safeCall(holder && holder[DUNGEON_FN], ['ArcadeCost', index]);
    }

    function topUpGoldBalls() {
        const gga = api.getGGA();
        const account = gga && gga.OptionsListAccount;
        if (!Array.isArray(account)) {
            return;
        }
        if (Number(account[GOLD_BALLS_INDEX]) < GOLD_BALLS_AMOUNT) {
            account[GOLD_BALLS_INDEX] = GOLD_BALLS_AMOUNT;
        }
    }

    function inDungeon() {
        const holder = findDungeonHolders()[0];
        if (!holder || typeof holder._customBlock_Dungon !== 'function') {
            return true;
        }
        try {
            return Number(holder._customBlock_Dungon()) !== -1;
        } catch {
            return true;
        }
    }

    function refillHpMana() {
        const gga = api.getGGA();
        const holder = findDungeonHolders()[0];
        if (!gga || !holder || typeof holder._customBlock_DungeonStat !== 'function') {
            return;
        }
        try {
            const maxHp = Number(holder._customBlock_DungeonStat('HP'));
            const maxMp = Number(holder._customBlock_DungeonStat('MP'));
            if (Number.isFinite(maxHp) && maxHp > 0) {
                gga.PlayerHP = maxHp;
            }
            if (Number.isFinite(maxMp) && maxMp > 0) {
                gga.PlayerMP = maxMp;
            }
        } catch {
            // Stats are not ready yet.
        }
    }

    function weakenEnemies() {
        const gga = api.getGGA();
        if (!gga) {
            return;
        }
        const hp = gga.MonsterHP;
        if (Array.isArray(hp)) {
            for (let index = 0; index < hp.length; index += 1) {
                if (Number(hp[index]) > 1) {
                    if (!enemyHpOriginals.has(index)) {
                        enemyHpOriginals.set(index, hp[index]);
                    }
                    hp[index] = 1;
                }
            }
        }
        const monsters = gga.MapMonstersList;
        if (Array.isArray(monsters)) {
            for (const actor of monsters) {
                const behavior = actor && actor.behaviors && typeof actor.behaviors.getBehavior === 'function'
                    ? actor.behaviors.getBehavior('ActorEvents_1')
                    : null;
                if (!behavior) {
                    continue;
                }
                if (!enemyBehaviorOriginals.has(behavior)) {
                    enemyBehaviorOriginals.set(behavior, {
                        _MonsterHPtot: behavior._MonsterHPtot,
                        _MonsterHPtotal: behavior._MonsterHPtotal,
                        _MonsterHPtotal2: behavior._MonsterHPtotal2,
                    });
                }
                behavior._MonsterHPtot = 1;
                behavior._MonsterHPtotal = 1;
                behavior._MonsterHPtotal2 = 1;
            }
        }
    }

    function restoreEnemyHp() {
        const gga = api.getGGA();
        const hp = gga && gga.MonsterHP;
        if (Array.isArray(hp)) {
            for (const [index, value] of enemyHpOriginals) {
                if (index < hp.length) {
                    hp[index] = value;
                }
            }
        }
        for (const [behavior, original] of enemyBehaviorOriginals) {
            behavior._MonsterHPtot = original._MonsterHPtot;
            behavior._MonsterHPtotal = original._MonsterHPtotal;
            behavior._MonsterHPtotal2 = original._MonsterHPtotal2;
        }
        enemyHpOriginals = new Map();
        enemyBehaviorOriginals = new Map();
    }

    function toggleOneHpEnemies() {
        oneHpEnemiesEnabled = !oneHpEnemiesEnabled;
        if (oneHpEnemiesEnabled) {
            weakenEnemies();
        } else {
            restoreEnemyHp();
        }
        api.log(`Dungeon Enemies 1 HP ${oneHpEnemiesEnabled ? 'enabled' : 'disabled'}`);
    }

    function applyStarTalents() {
        const row = getStarRow();
        if (!row) {
            return false;
        }
        for (let index = 0; index < row.length; index += 1) {
            if (Number(row[index]) < STAR_TALENT_MAX) {
                row[index] = STAR_TALENT_MAX;
            }
        }
        return true;
    }

    function enableStarTalents() {
        const row = getStarRow();
        if (!row) {
            api.log('Dungeon star talents are not available yet');
            return;
        }
        starSnapshot = row.slice();
        starTalentsMaxed = true;
        applyStarTalents();
        api.log('Dungeon Star Talents Max Rank enabled: every star talent is rank 50');
    }

    function disableStarTalents() {
        starTalentsMaxed = false;
        const row = getStarRow();
        if (row && Array.isArray(starSnapshot)) {
            for (let index = 0; index < row.length; index += 1) {
                if (index < starSnapshot.length) {
                    row[index] = starSnapshot[index];
                }
            }
        }
        starSnapshot = null;
        api.log('Dungeon Star Talents Max Rank disabled');
    }

    function toggleStarTalents() {
        if (starTalentsMaxed) {
            disableStarTalents();
        } else {
            enableStarTalents();
        }
    }

    function toggleArcade() {
        if (arcadeFree) {
            arcadeFree = false;
            maybeRestoreDungeonPatch();
            api.log('Free Arcade Gold Ball Shop disabled');
            return;
        }
        arcadeFree = true;
        if (!ensureDungeonPatch()) {
            arcadeFree = false;
            return;
        }
        topUpGoldBalls();
        api.log('Free Arcade Gold Ball Shop enabled: every arcade upgrade costs 0 gold balls and gold balls are kept topped up');
    }

    function toggleFreeItems() {
        if (freeItemsEnabled) {
            freeItemsEnabled = false;
            maybeRestoreDungeonPatch();
            api.log('Free Dungeon Items disabled');
            return;
        }
        freeItemsEnabled = true;
        if (!ensureDungeonPatch()) {
            freeItemsEnabled = false;
            return;
        }
        api.log('Free Dungeon Items enabled: the in-dungeon NPC shop costs nothing');
    }

    function toggleFreeShops() {
        if (freeShopsEnabled) {
            freeShopsEnabled = false;
            maybeRestoreDungeonPatch();
            api.log('Free Dungeon Shops disabled');
            return;
        }
        freeShopsEnabled = true;
        if (!ensureDungeonPatch()) {
            freeShopsEnabled = false;
            return;
        }
        api.log('Free Dungeon Shops enabled: Credit and Flurbo shop upgrades cost nothing');
    }

    function toggleGearMax() {
        if (gearMaxEnabled) {
            gearMaxEnabled = false;
            window.__idleonModDungGearMax = false;
            maybeRestoreDungeonPatch();
            api.log('Dungeon Gear Max Stats disabled');
            return;
        }
        gearMaxEnabled = true;
        window.__idleonModDungGearMax = true;
        if (!ensureDungeonPatch()) {
            gearMaxEnabled = false;
            window.__idleonModDungGearMax = false;
            return;
        }
        api.log('Dungeon Gear Max Stats enabled: weapon rarity upgrades always reach the maximum');
    }

    function toggleLootDice() {
        lootDiceEnabled = !lootDiceEnabled;
        window.__idleonModLootDiceMax = lootDiceEnabled;
        api.log(`Loot Dice Best Reward ${lootDiceEnabled ? 'enabled' : 'disabled'}`);
    }

    function toggleStarPurchase() {
        starPurchaseEnabled = !starPurchaseEnabled;
        window.__idleonModDungStarMax = starPurchaseEnabled;
        api.log(`Flurbo Star Talents Max on Purchase ${starPurchaseEnabled ? 'enabled' : 'disabled'}`);
    }

    function toggleInstantWave() {
        instantWaveEnabled = !instantWaveEnabled;
        window.__idleonModTdInstantWave = instantWaveEnabled;
        api.log(`TD Instant Waves ${instantWaveEnabled ? 'enabled' : 'disabled'}`);
    }

    function toggleInfiniteHp() {
        infiniteHpEnabled = !infiniteHpEnabled;
        if (infiniteHpEnabled) {
            refillHpMana();
        }
        api.log(`Infinite Dungeon HP & Mana ${infiniteHpEnabled ? 'enabled' : 'disabled'}`);
    }

    api.command('freearcade', toggleArcade, 'free Dungeon/Arcade Gold Ball purchases', { world: 'all' });
    api.command('freegoldball', toggleArcade, 'free Dungeon/Arcade Gold Ball purchases', { world: 'all' });
    api.menu('Free Arcade Gold Ball Shop', toggleArcade, 'every Arcade upgrade costs 0 gold balls', { world: 'all' });
    api.feature({
        name: 'Free Arcade Gold Ball Shop',
        world: 'all',
        active: () => arcadeFree,
        status() {
            const cost = sampleArcade(0);
            return [
                `Free Arcade Gold Ball Shop: ${arcadeFree ? 'ON' : 'OFF'}`,
                cost === null ? '' : `Arcade upgrade 1 cost: ${cost}`,
                'Toggle via F8 menu > Free Arcade Gold Ball Shop',
            ];
        },
    });

    api.command('freedungitems', toggleFreeItems, 'free items in the in-dungeon NPC shop', { world: 'W4' });
    api.command('freedungeonitems', toggleFreeItems, 'free items in the in-dungeon NPC shop', { world: 'W4' });
    api.menu('Free Dungeon Items', toggleFreeItems, 'the in-dungeon NPC shop costs nothing', { world: 'W4' });
    api.feature({
        name: 'Free Dungeon Items',
        world: 'W4',
        active: () => freeItemsEnabled,
        status() {
            return [
                `Free Dungeon Items: ${freeItemsEnabled ? 'ON' : 'OFF'}`,
                'In-dungeon NPC shop prices return 0',
                'Toggle via F8 menu > Free Dungeon Items',
            ];
        },
    });

    api.command('dungshops', toggleFreeShops, 'free Credit and Flurbo shop upgrades', { world: 'W4' });
    api.command('freedungshops', toggleFreeShops, 'free Credit and Flurbo shop upgrades', { world: 'W4' });
    api.menu('Free Dungeon Shops', toggleFreeShops, 'Credit and Flurbo shop upgrades cost nothing', { world: 'W4' });
    api.feature({
        name: 'Free Dungeon Shops',
        world: 'W4',
        active: () => freeShopsEnabled,
        status() {
            return [
                `Free Dungeon Shops: ${freeShopsEnabled ? 'ON' : 'OFF'}`,
                'Credit shop (PassiveStatCost) and Flurbo shop (PassiveStatCost2) return 0',
                'Toggle via F8 menu > Free Dungeon Shops',
            ];
        },
    });

    api.command('dunginfinite', toggleInfiniteHp, 'keep Dungeon HP and Mana full', { world: 'W4' });
    api.command('infinitedung', toggleInfiniteHp, 'keep Dungeon HP and Mana full', { world: 'W4' });
    api.menu('Infinite Dungeon HP & Mana', toggleInfiniteHp, 'your Dungeon HP and Mana are always full', { world: 'W4' });
    api.feature({
        name: 'Infinite Dungeon HP & Mana',
        world: 'W4',
        active: () => infiniteHpEnabled,
        status() {
            const gga = api.getGGA();
            return [
                `Infinite Dungeon HP & Mana: ${infiniteHpEnabled ? 'ON' : 'OFF'}`,
                gga ? `HP / MP: ${Math.round(Number(gga.PlayerHP) || 0)} / ${Math.round(Number(gga.PlayerMP) || 0)}` : '',
                'Toggle via F8 menu > Infinite Dungeon HP & Mana',
            ];
        },
    });

    api.command('dungenemy1', toggleOneHpEnemies, 'every Dungeon enemy has 1 HP', { world: 'W4' });
    api.command('dung1hp', toggleOneHpEnemies, 'every Dungeon enemy has 1 HP', { world: 'W4' });
    api.menu('Dungeon Enemies 1 HP', toggleOneHpEnemies, 'every enemy in a Dungeon has 1 HP', { world: 'W4' });
    api.feature({
        name: 'Dungeon Enemies 1 HP',
        world: 'W4',
        active: () => oneHpEnemiesEnabled,
        status() {
            const gga = api.getGGA();
            const live = gga && Array.isArray(gga.MonsterHP) ? gga.MonsterHP.filter((value) => Number(value) > 0).length : 0;
            return [
                `Dungeon Enemies 1 HP: ${oneHpEnemiesEnabled ? 'ON' : 'OFF'}`,
                `Live monsters at 1 HP: ${live}`,
                'Toggle via F8 menu > Dungeon Enemies 1 HP',
            ];
        },
    });

    api.command('dunggear', toggleGearMax, 'dungeon weapon rarity always maxes', { world: 'W4' });
    api.command('dungmaxgear', toggleGearMax, 'dungeon weapon rarity always maxes', { world: 'W4' });
    api.menu('Dungeon Gear Max Stats', toggleGearMax, 'dungeon weapon rarity upgrades always max', { world: 'W4' });
    api.feature({
        name: 'Dungeon Gear Max Stats',
        world: 'W4',
        active: () => gearMaxEnabled,
        status() {
            return [
                `Dungeon Gear Max Stats: ${gearMaxEnabled ? 'ON' : 'OFF'}`,
                'Weapon rarity rolls always reach the shop cap',
                'Toggle via F8 menu > Dungeon Gear Max Stats',
            ];
        },
    });

    api.command('lootdice', toggleLootDice, 'Loot Dice always drops its best face', { world: 'W4' });
    api.command('dungdice', toggleLootDice, 'Loot Dice always drops its best face', { world: 'W4' });
    api.menu('Loot Dice Best Reward', toggleLootDice, 'Loot Dice always rolls its highest face', { world: 'W4' });
    api.feature({
        name: 'Loot Dice Best Reward',
        world: 'W4',
        active: () => lootDiceEnabled,
        status() {
            return [
                `Loot Dice Best Reward: ${lootDiceEnabled ? 'ON' : 'OFF'}`,
                'Loot Dice drops always use face 4 (the highest)',
                'Toggle via F8 menu > Loot Dice Best Reward',
            ];
        },
    });

    api.command('dungstars', toggleStarPurchase, 'Flurbo shop star talents jump to max on purchase', { world: 'W4' });
    api.command('flurbostars', toggleStarPurchase, 'Flurbo shop star talents jump to max on purchase', { world: 'W4' });
    api.menu('Flurbo Star Talents Max on Purchase', toggleStarPurchase, 'each Flurbo shop star talent purchase jumps to rank 50', { world: 'W4' });
    api.feature({
        name: 'Flurbo Star Talents Max on Purchase',
        world: 'W4',
        active: () => starPurchaseEnabled,
        status() {
            return [
                `Flurbo Star Talents Max on Purchase: ${starPurchaseEnabled ? 'ON' : 'OFF'}`,
                'A purchase sets that talent to rank 50',
                'Toggle via F8 menu > Flurbo Star Talents Max on Purchase',
            ];
        },
    });

    api.command('tdinstant', toggleInstantWave, 'spawn the whole Tower Defence wave at once', { world: 'W4' });
    api.command('instantwaves', toggleInstantWave, 'spawn the whole Tower Defence wave at once', { world: 'W4' });
    api.menu('TD Instant Waves', toggleInstantWave, 'spawn the whole Tower Defence wave instantly', { world: 'W4' });
    api.feature({
        name: 'TD Instant Waves',
        world: 'W4',
        active: () => instantWaveEnabled,
        status() {
            return [
                `TD Instant Waves: ${instantWaveEnabled ? 'ON' : 'OFF'}`,
                'New Tower Defence waves spawn all their enemies at once',
                'Toggle via F8 menu > TD Instant Waves',
            ];
        },
    });

    api.command('maxstartalents', toggleStarTalents, 'set every Dungeon star talent to rank 50', { world: 'W4' });
    api.command('dungeontalents', toggleStarTalents, 'set every Dungeon star talent to rank 50', { world: 'W4' });
    api.menu('Dungeon Star Talents Max Rank', toggleStarTalents, 'keep every Dungeon star talent at rank 50', { world: 'W4' });
    api.feature({
        name: 'Dungeon Star Talents Max Rank',
        world: 'W4',
        active: () => starTalentsMaxed,
        status() {
            const row = getStarRow();
            return [
                `Dungeon Star Talents Max Rank: ${starTalentsMaxed ? 'ON' : 'OFF'}`,
                row ? `Ranks: ${row.join(' / ')}` : '',
                'Toggle via F8 menu > Dungeon Star Talents Max Rank',
            ];
        },
    });

    api.onTick(() => {
        if (starTalentsMaxed) {
            applyStarTalents();
        }
        if (arcadeFree) {
            ensureDungeonPatch();
            topUpGoldBalls();
        }
        if (freeItemsEnabled) {
            ensureDungeonPatch();
        }
        if (freeShopsEnabled) {
            ensureDungeonPatch();
        }
        if (gearMaxEnabled) {
            ensureDungeonPatch();
        }
        if (infiniteHpEnabled && inDungeon()) {
            refillHpMana();
        }
        if (oneHpEnemiesEnabled && inDungeon()) {
            weakenEnemies();
        }
    }, 1500);

    api.feature({
        name: 'Dungeon Tweaks',
        world: 'W4',
        setup() {
            api.log('Dungeon settings ready: F8 menu > Free Arcade Gold Ball Shop / Free Dungeon Items / Free Dungeon Shops / Infinite Dungeon HP & Mana / Dungeon Enemies 1 HP / Dungeon Gear Max Stats / Loot Dice Best Reward / Flurbo Star Talents Max on Purchase / Dungeon Star Talents Max Rank');
        },
    });

    api.onCleanup(() => {
        if (arcadeFree) {
            arcadeFree = false;
        }
        freeItemsEnabled = false;
        freeShopsEnabled = false;
        gearMaxEnabled = false;
        window.__idleonModDungGearMax = false;
        window.__idleonModLootDiceMax = false;
        window.__idleonModDungStarMax = false;
        window.__idleonModTdInstantWave = false;
        lootDiceEnabled = false;
        starPurchaseEnabled = false;
        instantWaveEnabled = false;
        infiniteHpEnabled = false;
        oneHpEnemiesEnabled = false;
        restoreEnemyHp();
        restoreDungeonPatch();
        if (starTalentsMaxed) {
            disableStarTalents();
        }
    });
})();


