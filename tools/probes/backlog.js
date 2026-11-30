(() => {
    const api = window.IdleonMod;
    const gga = api && api.getGGA();
    const lists = api && api.getCList();
    if (!gga || !lists) return { error: 'not ready' };
    const task = gga.GuildTasks && gga.GuildTasks[0];
    const bonuses = lists.GuildBonuses || [];
    const sampleBonus = (i) => {
        const r = bonuses[i];
        return Array.isArray(r) ? r.slice(0, 14) : r;
    };
    const statueIds = Object.keys(gga.ItemDefinitionsGET && gga.ItemDefinitionsGET.h || {}).filter((id) => /^EquipmentStatues/.test(id));
    return {
        map: api.getCurrentMapId(),
        guildTasks0len: Array.isArray(task) ? task.length : null,
        guildTasks0: Array.isArray(task) ? task.slice(0, 20) : task,
        guildTasksOuterLen: Array.isArray(gga.GuildTasks) ? gga.GuildTasks.length : null,
        bonusLen: bonuses.length,
        bonus0: sampleBonus(0),
        bonus1: sampleBonus(1),
        bonus2: sampleBonus(2),
        bonusLast: sampleBonus(bonuses.length - 1),
        dungUpgLen: Array.isArray(gga.DungUpg) ? gga.DungUpg.length : null,
        dungUpg5: gga.DungUpg && gga.DungUpg[5],
        arcadeShop: lists.ArcadeShopInfo && lists.ArcadeShopInfo.slice ? lists.ArcadeShopInfo.slice(0, 3) : null,
        statueIds,
        statueCount: statueIds.length,
        petsStoredLen: Array.isArray(gga.PetsStored) ? gga.PetsStored.length : null,
        petsTeam: gga.PetsStored && gga.PetsStored[0] && gga.PetsStored[0][0],
    };
})()
