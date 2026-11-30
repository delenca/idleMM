(() => {
    const api = window.IdleonMod;
    const game = api.getGame();
    const holders = ['scripts.ActorEvents_579', 'scripts.ActorEvents_189', 'scripts.ActorEvents_345', 'scripts.ActorEvents_12', 'scripts.ActorEvents_124', 'scripts.ActorEvents_266'];
    const patches = [];
    for (const key of holders) {
        const holder = game[key];
        if (!holder) continue;
        for (const name of Object.keys(holder)) {
            const fn = holder[name];
            if (typeof fn !== 'function') continue;
            for (const flag of Object.keys(fn)) {
                if (/^__idleon/.test(flag)) patches.push({ key, name, flag, value: fn[flag] });
            }
        }
    }
    const loot = api.getGGA();
    // Count toggles reporting active via each feature's own active() when available.
    const statusMenu = api.getOpenOverlays ? api.getOpenOverlays() : null;
    return {
        map: api.getCurrentMapId(),
        world: api.getCurrentWorld(),
        leftoverPatches: patches,
        openOverlays: statusMenu,
        money: loot.Money,
        eventCosts: loot.CustomLists.h.NinjaInfo[39].slice(1, 4),
        guildRanks: Array.from(loot.GuildTasks[0]).slice(0, 6),
        dung: Array.from(loot.DungUpg[5] || []).slice(0, 8),
    };
})()
