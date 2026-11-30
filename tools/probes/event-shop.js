(() => {
    const api = window.IdleonMod;
    const lists = api.getCList();
    const rows = lists.NinjaInfo[39];
    const snapshot = Array.from(rows);
    const pick = () => rows.slice(0, 12);
    const before = pick();
    api.runMenuItem('Free Event Shop Upgrades');
    const on = pick();
    api.runMenuItem('Free Event Shop Upgrades');
    const off = pick();
    return {
        before,
        on,
        off,
        restored: off.every((value, index) => value === snapshot[index]),
    };
})()
