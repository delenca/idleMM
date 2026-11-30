(() => {
    const api = window.IdleonMod;
    const gga = api && api.getGGA();
    const lists = api && api.getCList();
    if (!gga || !lists) return { error: 'not ready' };
    const names = [];
    const details = lists.MapDetails || [];
    for (let i = 0; i < details.length; i += 1) {
        const row = details[i];
        const name = row && row[0] && row[0][3] ? String(row[0][3]) : '';
        if (name) names.push(`${i}: ${name}`);
    }
    return {
        map: api.getCurrentMapId(),
        total: names.length,
        names250to330: names.filter((n) => {
            const id = Number(n.split(':')[0]);
            return id >= 250 && id <= 335;
        }),
        listsKeys: Object.keys(lists).filter((k) => /Summon|Spelunk|Guild|Dung|Arcade|Statue|Bubba|Owl|Roo/i.test(k)),
    };
})()
