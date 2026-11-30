(() => {
    const api = window.IdleonMod;
    const game = api.getGame();
    const S = game['scripts.ActorEvents_579'];
    function call(name, args) {
        if (!S || typeof S[name] !== 'function') return 'MISSING';
        try {
            return S[name](...args);
        } catch (error) {
            return 'ERR:' + (error && error.message || error);
        }
    }
    const read = () => call('_customBlock_Holes2', ['Cglunko_upgCost', 0, 0]);
    const before = read();
    api.runMenuItem('Free Cavern 16 Upgrades');
    const after = read();
    api.runMenuItem('Free Cavern 16 Upgrades');
    const restored = read();
    return { map: api.getCurrentMapId(), before, after, restored };
})()
