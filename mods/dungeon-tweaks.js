(function dungeonTweaksFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] dungeon tweaks require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOLDER_KEY = 'scripts.ActorEvents_345';
    const DUNGEON_FLAG = '__idleonFreeArcadePatch';
    const STAR_TALENTS = 5;
    const STAR_TALENT_MAX = 50;

    let arcadeFree = false;
    let starTalentsMaxed = false;
    let dungeonOriginal = null;
    let dungeonPatched = null;
    let starSnapshot = null;

    function getHolder() {
        const game = api.getGame();
        return (game && game[HOLDER_KEY]) || null;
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
        const holder = getHolder();
        const current = holder && holder._customBlock_DungeonCalc;
        if (!holder || typeof current !== 'function') {
            api.log('Arcade cost function not available yet');
            return false;
        }
        if (current[DUNGEON_FLAG]) {
            return true;
        }

        dungeonOriginal = current;
        dungeonPatched = function (...args) {
            if (arcadeFree && String(args[0]) === 'ArcadeCost') {
                return 0;
            }
            return dungeonOriginal.apply(this, args);
        };
        dungeonPatched[DUNGEON_FLAG] = true;
        holder._customBlock_DungeonCalc = dungeonPatched;
        return true;
    }

    function restoreDungeonPatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_DungeonCalc;
        if (holder && dungeonOriginal && (current === dungeonPatched || (current && current[DUNGEON_FLAG]))) {
            holder._customBlock_DungeonCalc = dungeonOriginal;
        }
        dungeonOriginal = null;
        dungeonPatched = null;
    }

    function sampleArcade(index = 0) {
        return safeCall(getHolder() && getHolder()._customBlock_DungeonCalc, ['ArcadeCost', index]);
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
        api.log('Free Arcade Gold Ball Shop enabled: every arcade upgrade costs 0 gold balls');
    }

    api.command('freearcade', toggleArcade, 'free Dungeon/Arcade Gold Ball purchases', { world: 'W4' });
    api.command('freegoldball', toggleArcade, 'free Dungeon/Arcade Gold Ball purchases', { world: 'W4' });
    api.menu('Free Arcade Gold Ball Shop', toggleArcade, 'every Arcade upgrade costs 0 gold balls', { world: 'W4' });
    api.feature({
        name: 'Free Arcade Gold Ball Shop',
        world: 'W4',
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
