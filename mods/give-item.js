(function giveItemFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] give item requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOLDER_KEYS = ['scripts.ActorEvents_124', 'scripts.ActorEvents_266'];
    const GIVE_FN = '_customBlock_GiveItem';
    const RENDER_LIMIT = 1000;
    const QUICK_AMOUNTS = [1, 10, 100, 1000, 10000, 100000, 1000000];
    const EXCLUDED_IDS = new Set(['Blank', 'null', 'LockedInvSpace']);
    const EXCLUDED_NAMES = new Set(['ERROR', 'NULL']);

    let root = null;
    let list = null;
    let searchInput = null;
    let qtyInput = null;
    let countLabel = null;
    let statusLabel = null;
    let visible = false;
    let allItems = [];

    function normalize(value) {
        return String(value == null ? '' : value).toLowerCase().replace(/[\s_]+/g, '');
    }

    function getItems() {
        const defs = api.getItemDefs();
        if (!defs) {
            return [];
        }
        const items = [];
        for (const id of Object.keys(defs)) {
            if (EXCLUDED_IDS.has(id)) {
                continue;
            }
            const def = defs[id] && defs[id].h;
            if (!def) {
                continue;
            }
            const rawName = String(def.displayName == null ? id : def.displayName);
            if (EXCLUDED_NAMES.has(rawName)) {
                continue;
            }
            items.push({
                id,
                rawName,
                display: rawName.replace(/_/g, ' '),
                internalId: def.ID == null ? '' : String(def.ID),
                type: def.typeGen == null ? '' : String(def.typeGen),
            });
        }
        items.sort((a, b) => a.display.localeCompare(b.display) || a.id.localeCompare(b.id));
        return items;
    }

    function getGiveFn() {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        for (const key of HOLDER_KEYS) {
            const holder = game[key];
            if (holder && typeof holder[GIVE_FN] === 'function') {
                return holder[GIVE_FN];
            }
        }
        return null;
    }

    function getQuantity() {
        const value = Number(qtyInput && qtyInput.value);
        if (!Number.isFinite(value) || value < 1) {
            return 1;
        }
        return Math.min(1000000000, Math.floor(value));
    }

    function setStatus(text, success) {
        if (!statusLabel) {
            return;
        }
        statusLabel.textContent = text;
        statusLabel.style.color = success ? '#7dffb0' : '#ffb0b0';
    }

    function grant(item) {
        const give = getGiveFn();
        if (!give) {
            setStatus('Give Item helper is unavailable in this game build.', false);
            api.log('Give Item function unavailable in this game build');
            return;
        }

        const quantity = getQuantity();
        const gga = api.getGGA();
        const saved = gga
            ? {
                dummyText2: gga.DummyText2,
                menuType2: gga.MenuType2,
            }
            : null;

        try {
            // Force the normal inventory route instead of a chest UI that happens to be open.
            if (gga) {
                gga.DummyText2 = '';
                gga.MenuType2 = 0;
            }
            give(item.id, quantity);
            setStatus(`Added ${quantity.toLocaleString('en-US')} × ${item.display}`, true);
            api.log(`Give Item: requested ${quantity} x ${item.display} (${item.id})`);
        } catch (error) {
            setStatus(`Give Item failed: ${error.message}`, false);
            api.log(`Give Item failed: ${error.message}`);
        } finally {
            if (gga && saved) {
                gga.DummyText2 = saved.dummyText2;
                gga.MenuType2 = saved.menuType2;
            }
        }
    }

    function makeTypeBadge(type) {
        const badge = document.createElement('span');
        badge.textContent = type;
        Object.assign(badge.style, {
            flexShrink: '0',
            padding: '1px 6px',
            color: '#9fb6e6',
            background: 'rgba(90, 130, 210, 0.14)',
            border: '1px solid rgba(140, 180, 255, 0.2)',
            borderRadius: '999px',
            fontSize: '9px',
            fontWeight: 'bold',
            letterSpacing: '0.3px',
        });
        return badge;
    }

    function addRow(item, index) {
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
        name.textContent = item.display;
        name.title = `${item.display} (${item.id})`;
        Object.assign(name.style, {
            flex: '1',
            minWidth: '0',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            color: '#e4ebff',
            fontWeight: 'bold',
        });

        const meta = document.createElement('span');
        Object.assign(meta.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '7px',
            color: '#7688ad',
            fontSize: '9px',
        });
        if (item.type) {
            meta.appendChild(makeTypeBadge(item.type));
        }
        const idLabel = document.createElement('span');
        idLabel.textContent = item.internalId ? `ID ${item.internalId}` : item.id;
        meta.appendChild(idLabel);

        const icon = api.makeItemIcon(item.id, 22);
        if (icon) {
            row.append(icon, name, meta);
        } else {
            row.append(name, meta);
        }
        row.addEventListener('mouseenter', () => {
            row.style.background = 'rgba(105, 150, 255, 0.16)';
        });
        row.addEventListener('mouseleave', () => {
            row.style.background = baseBackground;
        });
        row.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            grant(item);
            row.style.background = 'rgba(80, 220, 150, 0.28)';
            setTimeout(() => {
                row.style.background = baseBackground;
            }, 260);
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
        for (const item of allItems) {
            if (
                filter &&
                !normalize(item.display).includes(filter) &&
                !normalize(item.rawName).includes(filter) &&
                !normalize(item.id).includes(filter) &&
                !normalize(item.internalId).includes(filter) &&
                !normalize(item.type).includes(filter)
            ) {
                continue;
            }
            addRow(item, count);
            if (++count >= RENDER_LIMIT) {
                break;
            }
        }
        if (!count) {
            const empty = document.createElement('div');
            empty.textContent = allItems.length ? 'No items match that filter.' : 'Item definitions are not available yet.';
            Object.assign(empty.style, { padding: '22px 14px', color: '#9fb0d0', textAlign: 'center' });
            list.appendChild(empty);
            list.scrollTop = 0;
        } else {
            list.scrollTop = scrollTop;
        }
        if (countLabel) {
            countLabel.textContent = `Showing ${count} of ${allItems.length} items`;
        }
    }

    function refresh() {
        allItems = getItems();
        render();
    }

    function setQuantity(value) {
        if (!qtyInput) {
            return;
        }
        qtyInput.value = String(Math.max(1, Math.floor(Number(value) || 1)));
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
        // Stop menu keystrokes before the game sees them. Keyup is deliberately
        // left alone so a held movement key cannot stay "down" after closing.
        event.stopPropagation();
    }

    function show() {
        visible = true;
        if (root) {
            root.style.display = 'flex';
            refresh();
            setStatus('Click an item to add the chosen amount to your bags.', true);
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

    function makeAmountButton(label, value) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        Object.assign(button.style, {
            flexShrink: '0',
            minWidth: '30px',
            padding: '3px 7px',
            cursor: 'pointer',
            color: '#b9c9e8',
            background: 'rgba(70, 110, 190, 0.16)',
            border: '1px solid rgba(140, 180, 255, 0.24)',
            borderRadius: '4px',
            font: 'inherit',
            fontSize: '10px',
        });
        button.addEventListener('mouseenter', () => {
            button.style.background = 'rgba(105, 150, 255, 0.3)';
            button.style.color = '#e4ebff';
        });
        button.addEventListener('mouseleave', () => {
            button.style.background = 'rgba(70, 110, 190, 0.16)';
            button.style.color = '#b9c9e8';
        });
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            setQuantity(value);
            if (qtyInput && qtyInput.focus) {
                qtyInput.focus();
            }
        });
        return button;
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

    function build() {
        if (root || (!document.body && !document.documentElement)) {
            return;
        }

        root = document.createElement('div');
        root.id = 'idleon-mod-give-item';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '660px',
            maxWidth: 'calc(100vw - 24px)',
            height: '540px',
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
        title.textContent = 'Give Item';
        Object.assign(title.style, { color: '#a9c8ff', fontSize: '15px', fontWeight: 'bold', letterSpacing: '0.4px' });
        const subtitle = document.createElement('div');
        subtitle.textContent = 'Search any item, set an amount, then click to add it to your bags.';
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

        const back = document.createElement('span');
        back.textContent = '‹ Back';
        back.title = 'Back to mod menu (F8)';
        Object.assign(back.style, {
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
        back.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            api.showMainMenu();
        });

        header.append(titles, hotkey, back);

        const controls = document.createElement('div');
        Object.assign(controls.style, {
            flexShrink: '0',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            padding: '10px 14px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.15)',
        });

        const searchBox = document.createElement('div');
        Object.assign(searchBox.style, { position: 'relative', display: 'flex', alignItems: 'center' });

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
        searchInput.placeholder = 'Search by item name, ID, or type…';
        styleInput(searchInput);
        Object.assign(searchInput.style, { flex: '1', width: '100%', paddingLeft: '27px' });
        searchInput.addEventListener('input', () => {
            list.scrollTop = 0;
            render();
        });
        searchBox.append(searchGlyph, searchInput);

        const amountRow = document.createElement('div');
        Object.assign(amountRow.style, { display: 'flex', alignItems: 'center', gap: '7px' });

        const qtyLabel = document.createElement('span');
        qtyLabel.textContent = 'Amount';
        Object.assign(qtyLabel.style, { color: '#9fb0d0', fontSize: '10px', fontWeight: 'bold', letterSpacing: '0.4px' });

        qtyInput = document.createElement('input');
        qtyInput.type = 'number';
        qtyInput.min = '1';
        qtyInput.max = '1000000000';
        qtyInput.step = '1';
        qtyInput.value = '1';
        styleInput(qtyInput);
        Object.assign(qtyInput.style, { width: '118px', padding: '4px 7px', textAlign: 'right' });
        qtyInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                if (searchInput && searchInput.focus) {
                    searchInput.focus();
                }
            }
        });

        amountRow.append(qtyLabel, qtyInput);
        for (const value of QUICK_AMOUNTS) {
            const label = value >= 1000000 ? `${value / 1000000}M` : value >= 1000 ? `${value / 1000}K` : String(value);
            amountRow.appendChild(makeAmountButton(label, value));
        }
        const spacer = document.createElement('div');
        Object.assign(spacer.style, { flex: '1' });
        const hint = document.createElement('span');
        hint.textContent = 'Click a row to give that amount';
        Object.assign(hint.style, { color: '#7386ab', fontSize: '9px' });
        amountRow.append(spacer, hint);

        controls.append(searchBox, amountRow);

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

    api.registerOverlay('give-item', { hide, isVisible: () => visible });

    api.menu('Give Item', show, 'add any item to your bags', { world: 'all' });
    api.command('giveitem', show, 'open the Give Item menu', { world: 'all' });
    api.command('itemmenu', show, 'open the Give Item menu', { world: 'all' });

    api.feature({
        name: 'Give Item Browser',
        setup() {
            refresh();
            api.log('give item menu ready: open via F8 menu > Give Item');
        },
    });
})();
