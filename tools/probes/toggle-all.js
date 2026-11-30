(() => {
    const api = window.IdleonMod;
    const results = [];
    const features = api.features.filter((f) => f && f.menuToggle && typeof f.toggle === 'function');
    for (const feature of features) {
        const name = feature.name || 'Feature';
        const entry = { name, on: null, off: null, activeAfterOn: null, activeAfterOff: null };
        try {
            feature.toggle(api);
            entry.on = 'ok';
            entry.activeAfterOn = typeof feature.active === 'function' ? !!feature.active(api) : null;
        } catch (error) {
            entry.on = String(error && error.message ? error.message : error);
        }
        try {
            if (typeof feature.active === 'function' ? !!feature.active(api) : true) {
                feature.toggle(api);
            }
            entry.off = 'ok';
            entry.activeAfterOff = typeof feature.active === 'function' ? !!feature.active(api) : null;
        } catch (error) {
            entry.off = String(error && error.message ? error.message : error);
        }
        results.push(entry);
    }
    return {
        map: api.getCurrentMapId(),
        checked: results.length,
        failures: results.filter((r) => r.on !== 'ok' || r.off !== 'ok'),
        stuckOn: results.filter((r) => r.activeAfterOff === true),
        results,
    };
})()
