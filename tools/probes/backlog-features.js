(() => {
    const api = window.IdleonMod;
    if (!api) return { error: 'no api' };
    const game = api.getGame();
    return {
        map: api.getCurrentMapId(),
        world: api.getCurrentWorld(),
        features: api.features.map((f) => f.name),
        featureCount: api.features.length,
        menu: api.getMenu().map((item) => item.name),
        holders: {
            summoning: !!(game && game['scripts.ActorEvents_579'] && game['scripts.ActorEvents_579']._customBlock_Summoning),
            bubba: !!(game && game['scripts.ActorEvents_579'] && game['scripts.ActorEvents_579']._customBlock_Bubbastuff),
            spelunk: !!(game && game['scripts.ActorEvents_579'] && game['scripts.ActorEvents_579']._customBlock_Spelunk),
            dungeon: !!(game && game['scripts.ActorEvents_345'] && game['scripts.ActorEvents_345']._customBlock_DungeonCalc),
            arbitrary: !!(game && game['scripts.ActorEvents_12'] && game['scripts.ActorEvents_12']._customBlock_ArbitraryCode),
            pet: !!(game && game['scripts.ActorEvents_345'] && game['scripts.ActorEvents_345']._customBlock_PetStuff),
            workbench: !!(game && game['scripts.ActorEvents_345'] && game['scripts.ActorEvents_345']._customBlock_WorkbenchStuff),
        },
    };
})()
