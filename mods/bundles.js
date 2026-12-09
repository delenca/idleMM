(function bundlesFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] paid bundles require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const RENDER_LIMIT = 500;

    let root = null;
    let list = null;
    let searchInput = null;
    let countLabel = null;
    let statusLabel = null;
    let visible = false;
    let entries = [];

    function normalize(value) {
        return String(value == null ? '' : value).toLowerCase().replace(/[\s_]+/g, '');
    }

    function getBundles() {
        const gga = api.getGGA();
        return (gga && gga.BundlesReceived && gga.BundlesReceived.h) || null;
    }

    function collectBundles() {
        const bundles = getBundles();
        if (!bundles) {
            return [];
        }
        const result = [];
        for (const key of Object.keys(bundles)) {
            result.push({ key, owned: Number(bundles[key]) === 1 });
        }
        result.sort((a, b) => Number(a.owned) - Number(b.owned) || a.key.localeCompare(b.key));
        return result;
    }

    function setStatus(text, success) {
        if (!statusLabel) {
            return;
        }
        statusLabel.textContent = text;
        statusLabel.style.color = success ? '#7dffb0' : '#ffb0b0';
    }

    function unlock(key, forceOff) {
        const bundles = getBundles();
        if (!bundles) {
            setStatus('Bundle data is not available yet.', false);
            return;
        }
        const next = forceOff ? 0 : 1;
        bundles[key] = next;
        setStatus(`${next ? 'Unlocked' : 'Locked'}: ${key}`, true);
        api.log(`Paid Bundles: ${next ? 'unlocked' : 'locked'} ${key} (local only)`);
        refresh();
    }

    function unlockAll() {
        const bundles = getBundles();
        if (!bundles) {
            setStatus('Bundle data is not available yet.', false);
            return;
        }
        const keys = Object.keys(bundles);
        for (const key of keys) {
            bundles[key] = 1;
        }
        setStatus(`Unlocked ${keys.length} bundle flags`, true);
        api.log(`Paid Bundles: unlocked all ${keys.length} bundle flags (local only)`);
        refresh();
    }

    function addRow(entry, index) {
        const baseBackground = index % 2 ? 'rgba(255, 255, 255, 0.018)' : 'transparent';
        const row = document.createElement('div');
        Object.assign(row.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '6px 14px',
            cursor: 'pointer',
            background: baseBackground,
            borderBottom: '1px solid rgba(140, 180, 255, 0.07)',
            whiteSpace: 'nowrap',
        });

        const name = document.createElement('span');
        name.textContent = entry.key;
        Object.assign(name.style, {
            flex: '1',
            minWidth: '0',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            color: entry.owned ? '#7dffb0' : '#e4ebff',
            fontWeight: 'bold',
        });

        const meta = document.createElement('span');
        meta.textContent = entry.owned ? 'owned' : 'not owned';
        Object.assign(meta.style, { flexShrink: '0', color: entry.owned ? '#5fae86' : '#7688ad', fontSize: '9px' });

        row.append(name, meta);
        row.addEventListener('mouseenter', () => {
            row.style.background = 'rgba(105, 150, 255, 0.16)';
        });
        row.addEventListener('mouseleave', () => {
            row.style.background = baseBackground;
        });
        row.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            unlock(entry.key, entry.owned);
        });
        list.appendChild(row);
    }

    function render() {
        if (!list) {
            return;
        }
        const filter = normalize(searchInput ? searchInput.value : '');
        const scrollTop = Number(list.scrollTop) || 0;
        list.textContent = '';
        let count = 0;
        for (const entry of entries) {
            if (filter && !normalize(entry.key).includes(filter)) {
                continue;
            }
            addRow(entry, count);
            if (++count >= RENDER_LIMIT) {
                break;
            }
        }
        if (!count) {
            const empty = document.createElement('div');
            empty.textContent = entries.length ? 'No bundles match that filter.' : 'Bundle data is not available yet.';
            Object.assign(empty.style, { padding: '22px 14px', color: '#9fb0d0', textAlign: 'center' });
            list.appendChild(empty);
            list.scrollTop = 0;
        } else {
            list.scrollTop = scrollTop;
        }
        if (countLabel) {
            const owned = entries.filter((entry) => entry.owned).length;
            countLabel.textContent = `Showing ${count} of ${entries.length} bundle flags (${owned} owned)`;
        }
    }

    function refresh() {
        entries = collectBundles();
        render();
    }

    function block(event) {
        event.stopPropagation();
    }

    function onCaptureKey(event) {
        if (!visible) {
            return;
        }
        if (event.key === 'Escape') {
            event.stopPropagation();
            event.preventDefault();
            hide();
            return;
        }
        event.stopPropagation();
    }

    function show() {
        visible = true;
        if (root) {
            root.style.display = 'flex';
            refresh();
            setTimeout(() => {
                if (searchInput && searchInput.focus) {
                    searchInput.focus();
                    if (searchInput.select) {
                        searchInput.select();
                    }
                }
            }, 0);
        }
    }

    function hide() {
        visible = false;
        if (root) {
            root.style.display = 'none';
        }
    }

    function styleInput(input) {
        Object.assign(input.style, {
            background: 'rgba(8, 14, 26, 0.85)',
            color: '#dfe8ff',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '5px',
            outline: 'none',
            font: 'inherit',
            padding: '6px 9px',
            boxSizing: 'border-box',
        });
        for (const type of ['click', 'mousedown', 'mouseup', 'keydown', 'wheel', 'input', 'change']) {
            input.addEventListener(type, (event) => {
                if (event && event.stopPropagation) {
                    event.stopPropagation();
                }
            });
        }
    }

    function makeButton(label, onClick) {
        const button = document.createElement('span');
        button.textContent = label;
        Object.assign(button.style, {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2px 9px',
            color: '#9fb0d0',
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(140, 180, 255, 0.2)',
            borderRadius: '5px',
            fontSize: '11px',
            fontWeight: 'bold',
            lineHeight: '1.4',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
        });
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            onClick();
        });
        return button;
    }

    function build() {
        if (root || (!document.body && !document.documentElement)) {
            return;
        }

        root = document.createElement('div');
        root.id = 'idleon-mod-bundles';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '560px',
            maxWidth: 'calc(100vw - 24px)',
            height: '480px',
            maxHeight: 'calc(100vh - 24px)',
            zIndex: '2147483645',
            background: 'linear-gradient(160deg, rgba(20, 32, 55, 0.98), rgba(8, 12, 20, 0.99))',
            color: '#dfe8ff',
            font: '12px/1.5 "Segoe UI", Tahoma, sans-serif',
            border: '1px solid rgba(140, 180, 255, 0.45)',
            borderRadius: '10px',
            display: 'none',
            flexDirection: 'column',
            overflow: 'hidden',
            backdropFilter: 'blur(10px)',
            boxShadow: '0 18px 60px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        });

        const header = document.createElement('div');
        Object.assign(header.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 14px 10px',
            background: 'linear-gradient(135deg, rgba(60, 100, 175, 0.35), rgba(12, 20, 36, 0.1))',
            borderBottom: '1px solid rgba(140, 180, 255, 0.22)',
        });

        const titles = document.createElement('div');
        Object.assign(titles.style, { flex: '1', minWidth: '0' });
        const title = document.createElement('div');
        title.textContent = 'Paid Bundles';
        Object.assign(title.style, { color: '#a9c8ff', fontSize: '15px', fontWeight: 'bold', letterSpacing: '0.4px' });
        const subtitle = document.createElement('div');
        subtitle.textContent = 'Click a bundle flag to unlock it locally. Server-verified purchases may resync.';
        Object.assign(subtitle.style, { marginTop: '2px', color: '#8798ba', fontSize: '10px' });
        titles.append(title, subtitle);

        const hotkey = document.createElement('span');
        hotkey.textContent = 'Esc';
        Object.assign(hotkey.style, {
            padding: '1px 7px',
            color: '#8ab4ff',
            background: 'rgba(80, 120, 210, 0.18)',
            border: '1px solid rgba(140, 180, 255, 0.32)',
            borderRadius: '999px',
            fontSize: '10px',
            fontWeight: 'bold',
        });

        const back = makeButton('‹ Back', () => api.showMainMenu());
        back.title = 'Back to mod menu (F8)';

        header.append(titles, hotkey, back);

        const controls = document.createElement('div');
        Object.assign(controls.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 14px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.15)',
        });

        const searchBox = document.createElement('div');
        Object.assign(searchBox.style, { position: 'relative', display: 'flex', alignItems: 'center', flex: '1' });

        const searchGlyph = document.createElement('span');
        searchGlyph.textContent = '⌕';
        Object.assign(searchGlyph.style, {
            position: 'absolute',
            left: '9px',
            color: '#7f90b3',
            fontSize: '15px',
            lineHeight: '1',
            pointerEvents: 'none',
        });

        searchInput = document.createElement('input');
        searchInput.placeholder = 'Search bundle flags…';
        styleInput(searchInput);
        Object.assign(searchInput.style, { flex: '1', width: '100%', paddingLeft: '27px' });
        searchInput.addEventListener('input', () => {
            list.scrollTop = 0;
            render();
        });
        searchBox.append(searchGlyph, searchInput);

        const unlockAllButton = makeButton('Unlock All', unlockAll);
        controls.append(searchBox, unlockAllButton);

        list = document.createElement('div');
        Object.assign(list.style, { flex: '1', minHeight: '0', overflowY: 'auto', scrollbarWidth: 'thin' });

        const footer = document.createElement('div');
        Object.assign(footer.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '7px 14px',
            borderTop: '1px solid rgba(140, 180, 255, 0.2)',
            background: 'rgba(8, 12, 20, 0.7)',
            fontSize: '9px',
        });
        statusLabel = document.createElement('span');
        Object.assign(statusLabel.style, {
            flex: '1',
            minWidth: '0',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            color: '#7dffb0',
        });
        countLabel = document.createElement('span');
        Object.assign(countLabel.style, { flexShrink: '0', color: '#8798ba' });
        footer.append(statusLabel, countLabel);

        root.append(header, controls, list, footer);
        (document.body || document.documentElement).appendChild(root);
        api.makeDraggable(root, header);

        for (const type of ['mousedown', 'mouseup', 'click', 'wheel']) {
            root.addEventListener(type, block);
        }
        window.addEventListener('keydown', onCaptureKey, true);

        api.onCleanup(() => {
            window.removeEventListener('keydown', onCaptureKey, true);
            root && root.remove();
            root = null;
            list = null;
        });
    }

    function buildWhenReady() {
        if (document.body || document.documentElement) {
            build();
            return;
        }
        const timer = setInterval(() => {
            if (document.body || document.documentElement) {
                clearInterval(timer);
                build();
            }
        }, 50);
        api.onCleanup(() => clearInterval(timer));
    }
    buildWhenReady();

    api.registerOverlay('paid-bundles', { hide, isVisible: () => visible });

    api.menu('Paid Bundles', show, 'unlock paid bundle flags locally', { world: 'all' });
    api.command('bundles', show, 'open the Paid Bundles page', { world: 'all' });

    api.feature({
        name: 'Paid Bundles',
        world: 'all',
        setup() {
            api.log('Paid Bundles ready: F8 menu > Paid Bundles');
        },
    });
})();
