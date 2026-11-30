(() => {
    const api = window.IdleonMod;
    const lists = api && api.getCList();
    const gga = api && api.getGGA();
    if (!lists) return { error: 'not ready' };
    const md = lists.MapDetails || [];
    const sample = (i) => {
        const row = md[i];
        if (!row) return null;
        return {
            i,
            len: row.length,
            first: Array.isArray(row[0]) ? row[0].slice(0, 6) : row[0],
            flat: JSON.stringify(row).slice(0, 300),
        };
    };
    return {
        map: api.getCurrentMapId(),
        mdLen: md.length,
        s100: sample(100),
        s101: sample(101),
        s250: sample(250),
        s300: sample(300),
        mapNames: lists.MapNames ? Object.keys(lists.MapNames).slice(0, 5) : null,
        dictionaryNames: lists.DictionaryNames ? lists.DictionaryNames.slice(0, 5) : null,
    };
})()
