(() => {
    const ids = ['__idleonGame', 'IdleonMod', '__idleonMod'];
    return {
        href: location.href,
        readyState: document.readyState,
        title: document.title,
        bodyChildren: document.body ? document.body.children.length : -1,
        canvases: Array.from(document.querySelectorAll('canvas')).map((c) => ({ w: c.width, h: c.height, id: c.id })),
        globals: Object.fromEntries(ids.map((id) => [id, typeof window[id]])),
        scripts: Array.from(document.scripts).map((s) => s.src).filter(Boolean).slice(0, 15),
        bodyText: (document.body && document.body.innerText || '').slice(0, 300),
        hasStencyl: !!window.com,
        iframes: Array.from(document.querySelectorAll('iframe')).map((f) => f.src),
    };
})()
