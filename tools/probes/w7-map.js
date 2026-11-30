(() => {
    const api = window.IdleonMod;
    const game = api.getGame();
    const holders = {
        thingies: game['scripts.ActorEvents_579'],
        mine: game['scripts.ActorEvents_579'],
        sushi: game['scripts.ActorEvents_579'],
        jelly: game['scripts.ActorEvents_189'],
        summon: game['scripts.ActorEvents_579'],
    };
    function call(holder, name, args) {
        if (!holder || typeof holder[name] !== 'function') return 'MISSING';
        try {
            return holder[name](...args);
        } catch (error) {
            return 'ERR:' + (error && error.message || error);
        }
    }
    const map = api.getCurrentMapId();
    let read;
    if (map === 304) read = () => ({
        coralKid: call(holders.thingies, '_customBlock_Thingies', ['CoralKidUpgCost', 1, 0]),
        dancingCoral: call(holders.thingies, '_customBlock_Thingies', ['DancingCoralCOST', 0, 0]),
    });
    else if (map === 306) read = () => ({
        clam: call(holders.thingies, '_customBlock_Thingies', ['Clam_Cost', 0, 0]),
        sushi: call(holders.sushi, '_customBlock_SushiStuff', ['UpgCost', 0, 0]),
    });
    else if (map === 316) read = () => ({
        mine: call(holders.mine, '_customBlock_Minehead', ['UpgCost', 0, 0]),
    });
    else if (map === 317) read = () => ({
        glimbo: call(holders.mine, '_customBlock_Minehead', ['Glimbo_Cost', 0, 0]),
        jelly: call(holders.jelly, '_customBlock_JellyOperation', ['UpgCost', 0, 0]),
    });
    else if (map === 318) read = () => ({
        sushi: call(holders.sushi, '_customBlock_SushiStuff', ['UpgCost', 0, 0]),
    });
    else if (map === 319) read = () => ({
        jelly: call(holders.jelly, '_customBlock_JellyOperation', ['UpgCost', 0, 0]),
    });
    else read = () => ({ unsupported: true });

    const before = read();
    api.runMenuItem('Free W7 Map Upgrades');
    const after = read();
    api.runMenuItem('Free W7 Map Upgrades');
    const restored = read();
    return { map, before, after, restored };
})()
