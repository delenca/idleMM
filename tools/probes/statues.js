(() => {
    const api = window.IdleonMod;
    const gga = api.getGGA();
    const order = gga.InventoryOrder;
    const quantities = gga.ItemQuantity;
    const itemMap = gga.ItemMap;
    const snapshot = {
        order: Array.from(order),
        quantities: Array.from(quantities),
        maps: itemMap.map((map) => (map && map.h ? { ...map.h } : null)),
    };
    try {
        api.runMenuItem('Give 20000 of Each Statue');
        const changed = [];
        const total = Math.min(order.length, quantities.length);
        for (let slot = 0; slot < total; slot += 1) {
            if (order[slot] !== snapshot.order[slot] || quantities[slot] !== snapshot.quantities[slot]) {
                changed.push({
                    slot,
                    from: { id: snapshot.order[slot], qty: snapshot.quantities[slot] },
                    to: { id: order[slot], qty: quantities[slot] },
                });
            }
        }
        return {
            changedCount: changed.length,
            sample: changed.slice(0, 4),
            statueIds: changed.map((entry) => entry.to.id).filter((id) => /^EquipmentStatues/.test(String(id))).length,
        };
    } finally {
        for (let slot = 0; slot < order.length; slot += 1) {
            order[slot] = snapshot.order[slot];
            quantities[slot] = snapshot.quantities[slot];
            const map = itemMap[slot];
            const saved = snapshot.maps[slot];
            if (map && map.h) {
                for (const key of Object.keys(map.h)) {
                    if (!saved || !(key in saved)) delete map.h[key];
                }
                if (saved) Object.assign(map.h, saved);
            }
        }
    }
})()
