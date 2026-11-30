(() => {
    const api = window.IdleonMod;
    const D = api.getGame()['scripts.ActorEvents_345'];
    const real = D._customBlock_PetStuff;
    const stub = function (type, t, area) {
        if (String(type) === 'TotalHP') return 1000 + Number(area);
        return 'stub:' + type;
    };
    D._customBlock_PetStuff = stub;
    try {
        api.runMenuItem('Breeding Teams Share Health');
        const on = {
            area0: D._customBlock_PetStuff('TotalHP', '0', 0, 0),
            area1: D._customBlock_PetStuff('TotalHP', '0', 1, 0),
            area2: D._customBlock_PetStuff('TotalHP', '0', 2, 0),
        };
        const sameWrapper = D._customBlock_PetStuff !== stub;
        api.runMenuItem('Breeding Teams Share Health');
        const off = {
            area0: D._customBlock_PetStuff('TotalHP', '0', 0, 0),
            area1: D._customBlock_PetStuff('TotalHP', '0', 1, 0),
            area2: D._customBlock_PetStuff('TotalHP', '0', 2, 0),
        };
        const restored = D._customBlock_PetStuff === stub;
        return { sameWrapper, on, off, restored };
    } finally {
        D._customBlock_PetStuff = real;
    }
})()
