(() => {
    const api = window.IdleonMod;
    const game = api && api.getGame();
    const gga = api && api.getGGA();
    const call = (holderKey, fnName, args) => {
        try {
            const holder = game && game[holderKey];
            const fn = holder && holder[fnName];
            if (typeof fn !== 'function') return { missing: true };
            return fn.apply(holder, args);
        } catch (e) {
            return { error: String(e && e.message || e) };
        }
    };
    const C = 'scripts.ActorEvents_579';
    const P = 'scripts.ActorEvents_345';
    return {
        map: api && api.getCurrentMapId(),
        summoningHolder: !!(game && game[C] && game[C]._customBlock_Summoning),
        hasSpelunk: !!call(C, '_customBlock_Spelunk', ['NoSuchKey']),
        hasThingies: !!(game && game[C] && game[C]._customBlock_Thingies),
        hasBubbastuff: !!(game && game[C] && game[C]._customBlock_Bubbastuff),
        hasDungeonCalc: !!(game && game[P] && game[P]._customBlock_DungeonCalc),
        hasPetStuff: !!(game && game[P] && game[P]._customBlock_PetStuff),
        summonValueSamples: {
            grimNolock: call(C, '_customBlock_Summoning', ['NoSuchKey']),
            vaultUnlocked: call(C, '_customBlock_Summoning', ['VaultUpgUNLOCKED', 0, 0]),
            grimUnlocked: call(C, '_customBlock_Summoning', ['GrimoireUpgUNLOCKED', 0, 0]),
            grimCost0: call(C, '_customBlock_Summoning', ['GrimoireUpgCost', 0, 0]),
            vaultCost0: call(C, '_customBlock_Summoning', ['VaultUpgCost', 0, 0]),
            rooCost0: call(C, '_customBlock_Summoning', ['RooCost', 0, 0]),
            owlCost0: call(C, '_customBlock_Summoning', ['OwlCost', 0, 0]),
            rooNext0: call(C, '_customBlock_Summoning', ['RooNextUpgReq', 0, 0]),
        },
        bubbaCost0: call(C, '_customBlock_Bubbastuff', ['UpgCost', 0, 0]),
        spelunkCost0: call(C, '_customBlock_Spelunk', ['ShopUpgCost', 0, 0]),
        arcadeCost0: call(P, '_customBlock_DungeonCalc', ['ArcadeCost', 0, 0]),
        petTotalHP0: call(P, '_customBlock_PetStuff', ['TotalHP', '0', 0, 0]),
        petTotalHP1: call(P, '_customBlock_PetStuff', ['TotalHP', '0', 1, 0]),
        dungUpg5: gga && gga.DungUpg ? gga.DungUpg[5] : null,
        upgVaultLen: gga && gga.UpgVault ? gga.UpgVault.length : null,
        upgVault: gga && gga.UpgVault ? gga.UpgVault.slice(0, 8) : null,
        grimoire: gga && gga.Grimoire ? gga.Grimoire.slice(0, 8) : null,
        bubba: gga && gga.Bubba ? { rows: gga.Bubba.length, row0: gga.Bubba[0] && gga.Bubba[0].slice(0, 8), row1: gga.Bubba[1] && gga.Bubba[1].slice(0, 8) } : null,
        spelunk4: gga && gga.Spelunk ? gga.Spelunk[4] : null,
        arcadeUpg: gga && gga.ArcadeUpg ? gga.ArcadeUpg.slice(0, 8) : null,
        options258to275: gga && gga.OptionsListAccount ? gga.OptionsListAccount.slice(250, 310) : null,
    };
})()
