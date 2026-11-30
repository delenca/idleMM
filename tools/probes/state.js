(() => {
    const api = window.IdleonMod;
    const game = window.__idleonGame;
    const engine = api && api.getEngine && api.getEngine();
    const gga = engine && engine.gameAttributes && engine.gameAttributes.h;
    return {
        hasApi: !!api,
        hasGame: !!game,
        gameKeys: game ? Object.keys(game).filter((k) => /^scripts\./.test(k)).slice(0, 20) : [],
        gameKeyCount: game ? Object.keys(game).length : 0,
        engine: !!engine,
        scene: engine && engine.sceneInitialized,
        currentScene: engine && engine.getCurrentSceneName && engine.getCurrentSceneName(),
        map: api && api.getCurrentMapId ? api.getCurrentMapId() : null,
        ggaKeys: gga ? Object.keys(gga).slice(0, 40) : [],
        ggaCount: gga ? Object.keys(gga).length : 0,
        logTail: api && api.getLog ? api.getLog().slice(-6) : [],
        features: api && api.features ? api.features.length : 0,
        menuCount: api && api.getMenu ? api.getMenu().length : 0,
    };
})()
