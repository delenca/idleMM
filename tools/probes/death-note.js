(() => {
    const api = window.IdleonMod;
    const feature = api.features.find((f) => f.name === 'W3 Death Note HUD');
    const wasOn = feature && typeof feature.active === 'function' ? feature.active(api) : false;
    if (!wasOn) api.runMenuItem('W3 Death Note HUD');
    const root = document.getElementById('idleon-mod-death-note');
    const summary = root && root.children[1] ? root.children[1].textContent : null;
    const rowHost = root && root.children[2];
    const rows = rowHost ? Array.from(rowHost.children).map((row) => row.textContent) : [];
    const status = feature && typeof feature.status === 'function' ? feature.status() : null;
    const visibleOn = root ? root.style.display : 'missing';
    if (!wasOn) api.runMenuItem('W3 Death Note HUD');
    const visibleOff = root ? root.style.display : 'missing';
    return { map: api.getCurrentMapId(), wasOn, visibleOn, visibleOff, summary, rows: rows.slice(0, 5), rowCount: rows.length, status };
})()
