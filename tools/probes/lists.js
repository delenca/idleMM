(() => {
    const api = window.IdleonMod;
    const lists = api && api.getCList();
    if (!lists) return { error: 'not ready' };
    const keys = Object.keys(lists);
    return {
        matches: keys.filter((k) => /poppy|fish|tar|owl|roo|menag|lumi/i.test(k)),
        allCount: keys.length,
        owlzRows: Array.isArray(lists.Owlz) ? lists.Owlz.length : null,
        owlz0: lists.Owlz && lists.Owlz[0],
        owlz9: lists.Owlz && lists.Owlz[9],
        owlz21: lists.Owlz && lists.Owlz[21],
        spelunky18: lists.Spelunky && lists.Spelunky[18] && lists.Spelunky[18].slice(0, 6),
        bubbaUpg0: lists.BubbaUpg && lists.BubbaUpg[0],
    };
})()
