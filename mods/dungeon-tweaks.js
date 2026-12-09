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
                if (arcadeFree && String(args[0]) === 'ArcadeCost') {
                    return 0;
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
            restoreDungeonPatch();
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
    }, 1500);

    api.feature({
        name: 'Dungeon Tweaks',
        world: 'W4',
        setup() {
            api.log('Dungeon settings ready: F8 menu > Free Arcade Gold Ball Shop / Dungeon Star Talents Max Rank');
        },
    });

    api.onCleanup(() => {
        if (arcadeFree) {
            arcadeFree = false;
        }
        restoreDungeonPatch();
        if (starTalentsMaxed) {
            disableStarTalents();
        }
    });
})();

