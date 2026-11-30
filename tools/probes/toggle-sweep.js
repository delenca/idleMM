(() => {
    const api = window.IdleonMod;
    const skip = new Set([
        'Teleport',
        'Give Item',
        'Skill / Class Levels',
        'Inventory Editor',
        'Double Money',
        'Give 20000 of Each Statue',
        'Free Candy Hours',
        '3D Printer Multiplier',
    ]);
    const names = api.getMenu().map((entry) => entry.name).filter((name) => !skip.has(name));
    const before = api.getLog().length;
    const results = [];
    for (const name of names) {
        const start = api.getLog().length;
        api.runMenuItem(name);
        api.runMenuItem(name);
        const lines = api.getLog().slice(start);
        const failed = lines.filter((line) => /failed/i.test(line));
        results.push({ name, failed });
    }
    const after = api.getLog().slice(before);
    return {
        map: api.getCurrentMapId(),
        toggled: results.length,
        failures: results.filter((entry) => entry.failed.length),
        leftoverEnabled: after.filter((line) => /enabled/i.test(line)).length,
        leftoverDisabled: after.filter((line) => /disabled/i.test(line)).length,
    };
})()
