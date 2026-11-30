(() => {
    const api = window.IdleonMod;
    const gga = api.getGGA();
    const lists = gga.CustomLists.h;
    const out = [];
    for (let id = 296; id <= 325; id += 1) {
        out.push({ id, internal: lists.MapName[id], display: lists.MapDispName[id] });
    }
    return { current: gga.CurrentMap, maps: out };
})()
