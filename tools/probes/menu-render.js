(() => {
    const root = document.getElementById('idleon-mod-menu');
    if (!root) return { error: 'menu root missing' };
    const isOpen = () => root.style.display !== 'none' && root.style.visibility !== 'hidden';
    if (!isOpen()) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8', code: 'F8', bubbles: true }));
    }
    const text = root.innerText || root.textContent || '';
    const tickRows = Array.from(root.querySelectorAll('*')).filter((el) => {
        const own = Array.from(el.childNodes).filter((node) => node.nodeType === 3).map((node) => node.textContent).join('');
        return /☑|☐/.test(own);
    }).map((el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim());
    const headings = text.split('\n').map((line) => line.trim()).filter((line) => /^(GLOBAL|WORLD \d)/.test(line));
    const result = {
        open: isOpen(),
        headings,
        tickCount: tickRows.length,
        tickSample: tickRows.filter((row) => /^(Free W7|Free Guild|Crystal|Giant|W3 Death|Free Arcade|Dungeon Star|Free Vault|Free Codex|Free Bubba|Free Spelunking|Breeding Teams)/.test(row)).slice(0, 20),
    };
    if (isOpen()) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8', code: 'F8', bubbles: true }));
    }
    result.closedAfter = !isOpen();
    return result;
})()
