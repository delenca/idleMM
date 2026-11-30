(() => {
    const api = window.IdleonMod;
    const game = api.getGame();
    const S = game['scripts.ActorEvents_579'];
    const D = game['scripts.ActorEvents_345'];
    const A = game['scripts.ActorEvents_12'];
    const gga = api.getGGA();

    function call(fn, ...args) {
        if (typeof fn !== 'function') return 'MISSING';
        try {
            return fn(...args);
        } catch (error) {
            return 'ERR:' + (error && error.message || error);
        }
    }
    function toggle(name) {
        api.runMenuItem(name);
    }
    function testMenu(name, read) {
        const before = read();
        toggle(name);
        const after = read();
        toggle(name);
        const restored = read();
        return { before, after, restored };
    }

    const report = {
        map: api.getCurrentMapId(),
        summoning: {
            vault: testMenu('Free Vault Upgrades', () => call(S._customBlock_Summoning, 'VaultUpgCost', 0, 0)),
            codex: testMenu('Free Codex Upgrades', () => call(S._customBlock_Summoning, 'GrimoireUpgCost', 0, 0)),
            orion: testMenu('Free Orion Upgrades', () => call(S._customBlock_Summoning, 'OwlCost', 0, 0)),
            roo: testMenu('Free Roo Upgrades', () => call(S._customBlock_Summoning, 'RooCost', 0, 0)),
            poppy: testMenu('Free Poppy Upgrades', () => call(S._customBlock_Summoning, 'RooCost_T', 0, 0)),
        },
        bubba: testMenu('Free Bubba Upgrades', () => call(S._customBlock_Bubbastuff, 'UpgCost', 0, 0)),
        spelunk: testMenu('Free Spelunking Upgrades', () => call(S._customBlock_Spelunk, 'ShopUpgCost', 0, 0)),
        arcade: testMenu('Free Arcade Gold Ball Shop', () => call(D._customBlock_DungeonCalc, 'ArcadeCost', 0)),
        crystals: testMenu('Crystal Mobs 100% Spawn', () => ({
            spawn: call(A._customBlock_ArbitraryCode, 'CrystalSpawn'),
            cap: call(A._customBlock_ArbitraryCode, 'CrystalSpawnCAP'),
        })),
        giants: testMenu('Giant Monsters Always Spawn', () => call(A._customBlock_ArbitraryCode, 'GiantMob')),
    };

    // Pet health patch: area 1 should mirror area 0 while enabled.
    const petRead = () => ({
        area0: call(D._customBlock_PetStuff, 'TotalHP', '0', 0, 0),
        area1: call(D._customBlock_PetStuff, 'TotalHP', '0', 1, 0),
        area2: call(D._customBlock_PetStuff, 'TotalHP', '0', 2, 0),
    });
    report.petHealth = testMenu('Breeding Teams Share Health', petRead);

    // Dungeon star talents: temporarily lower rank 0 so the restore path is visible.
    const starRead = () => (gga.DungUpg && gga.DungUpg[5] ? gga.DungUpg[5].slice(0, 3) : null);
    const starBefore = starRead();
    if (gga.DungUpg && gga.DungUpg[5]) gga.DungUpg[5][0] = 7;
    toggle('Dungeon Star Talents Max Rank');
    const starOn = starRead();
    toggle('Dungeon Star Talents Max Rank');
    const starOff = starRead();
    if (gga.DungUpg && gga.DungUpg[5]) gga.DungUpg[5][0] = 50;
    report.starTalents = { resetTo: 7, on: starOn, off: starOff, final: starRead(), original: starBefore };

    // Guild ranks: snapshot, enable, disable, confirm restoration.
    const ranks = gga.GuildTasks && gga.GuildTasks[0];
    const guildBefore = ranks ? ranks.slice(0, 6) : null;
    toggle('Free Guild Bonuses');
    const guildOn = ranks ? ranks.slice(0, 6) : null;
    toggle('Free Guild Bonuses');
    const guildOff = ranks ? ranks.slice(0, 6) : null;
    report.guild = { before: guildBefore, on: guildOn, off: guildOff };

    report.afterActive = api.features
        .filter((f) => typeof f.active === 'function' && /Free |Crystal|Giant|Star|Share|Vault|Codex|Orion|Roo|Poppy|Bubba|Spelunk|Arcade|Guild/.test(f.name))
        .map((f) => `${f.name}=${f.active(api)}`);

    return report;
})()
