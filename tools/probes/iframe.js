(() => {
    const f = document.querySelector('iframe');
    if (!f) return { noFrame: true };
    let w;
    try { w = f.contentWindow; } catch (e) { return { contentWindowError: String(e) }; }
    const out = { sameAccess: !!w };
    try {
        out.gameType = typeof w.__idleonGame;
        out.modType = typeof w.IdleonMod;
        out.gameKeys = w.__idleonGame ? Object.keys(w.__idleonGame).filter((k) => /^scripts\./.test(k)).length : 0;
        out.map = w.IdleonMod && w.IdleonMod.getCurrentMapId ? w.IdleonMod.getCurrentMapId() : null;
        out.href = w.location && w.location.href;
        out.documentReady = w.document && w.document.readyState;
        out.canvases = w.document ? w.document.querySelectorAll('canvas').length : -1;
    } catch (e) {
        out.accessError = String(e);
    }
    return out;
})()
