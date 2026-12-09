(function modMenuFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] mod menu requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOTKEY = 'f8';
    let root = null;
    let list = null;
    let searchInput = null;
    let searchText = '';
    let visible = false;
    let geometry = null;
    let activePointerCleanup = null;
    let pointerInsideMenu = false;
    let lastRenderKey = null;
    let groupsInitialized = false;
    let trackingLoadShift = true;
    let shiftHeldDuringLoad = window.__idleonLoadShift === true;
    let loadShiftAutoShown = false;
    const GEOMETRY_KEY = 'idleon-mod-menu-geometry';
    const COLLAPSED_KEY = 'idleon-mod-menu-collapsed';
    const collapsedGroups = new Set();

    function block(event) {
        event.stopPropagation();
    }

    function stopInputEvents(input) {
        for (const type of ['click', 'mousedown', 'mouseup', 'keydown', 'wheel', 'input', 'change']) {
            input.addEventListener(type, (event) => {
                if (event && event.stopPropagation) {
                    event.stopPropagation();
                }
            });
        }
    }

    function viewportSize() {
        const width = Number(window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 0);
        const height = Number(window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0);
        return {
            width: width > 0 ? width : 1280,
            height: height > 0 ? height : 720,
        };
    }

    function clampGeometry(next) {
        const view = viewportSize();
        const width = Math.max(320, Math.min(Number(next.width) || 470, view.width - 16));
        const height = Math.max(240, Math.min(Number(next.height) || 520, view.height - 16));
        return {
            width,
            height,
            left: Math.max(0, Math.min(Number(next.left) || 0, view.width - width)),
            top: Math.max(0, Math.min(Number(next.top) || 0, view.height - height)),
        };
    }

    function defaultGeometry() {
        const view = viewportSize();
        return clampGeometry({
            width: 470,
            height: Math.min(620, Math.max(300, view.height * 0.78)),
            left: (view.width - 470) / 2,
            top: (view.height - Math.min(620, Math.max(300, view.height * 0.78))) / 2,
        });
    }

    function loadGeometry() {
        try {
            const storage = window.localStorage;
            const saved = storage && storage.getItem(GEOMETRY_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed && Number.isFinite(parsed.left) && Number.isFinite(parsed.top)) {
                    return clampGeometry(parsed);
                }
            }
        } catch {
            // Storage can be unavailable in embedded contexts; use defaults.
        }
        return defaultGeometry();
    }

    function saveGeometry() {
        if (!geometry) {
            return;
        }
        try {
            const storage = window.localStorage;
            if (storage) {
                storage.setItem(GEOMETRY_KEY, JSON.stringify(geometry));
            }
        } catch {
            // Ignore storage failures; the current session still keeps the size.
        }
    }

    function loadCollapsed() {
        // Every reload starts with every category minimized. Expanded headings
        // are kept only for the current page session.
        collapsedGroups.clear();
        try {
            const storage = window.localStorage;
            if (storage) {
                storage.removeItem(COLLAPSED_KEY);
            }
        } catch {
            // Storage can be unavailable in embedded contexts; session state
            // still starts collapsed.
        }
    }

    function saveCollapsed() {
        try {
            const storage = window.localStorage;
            if (storage) {
                storage.setItem(COLLAPSED_KEY, JSON.stringify([...collapsedGroups]));
            }
        } catch {
            // Ignore storage failures; the current session still keeps the state.
        }
    }

    function onLoadShiftKey(event) {
        if (!trackingLoadShift) {
            return;
        }
        if (event.type === 'keydown' && (event.key === 'Shift' || event.shiftKey)) {
            shiftHeldDuringLoad = true;
        } else if (event.type === 'keyup' && event.key === 'Shift') {
            shiftHeldDuringLoad = false;
        }
    }

    function onLoadBlur() {
        if (trackingLoadShift) {
            shiftHeldDuringLoad = false;
        }
    }

    function startLoadShiftTracking() {
        window.addEventListener('keydown', onLoadShiftKey, true);
        window.addEventListener('keyup', onLoadShiftKey, true);
        window.addEventListener('blur', onLoadBlur, true);
        api.onCleanup(() => {
            trackingLoadShift = false;
            window.removeEventListener('keydown', onLoadShiftKey, true);
            window.removeEventListener('keyup', onLoadShiftKey, true);
            window.removeEventListener('blur', onLoadBlur, true);
        });
    }

    function finishLoadShiftTracking() {
        if (!trackingLoadShift) {
            return;
        }
        trackingLoadShift = false;
        window.removeEventListener('keydown', onLoadShiftKey, true);
        window.removeEventListener('keyup', onLoadShiftKey, true);
        window.removeEventListener('blur', onLoadBlur, true);
        // Holding Shift during loading is the opt-in to auto-open the menu.
        // Without it the menu stays hidden until F8 is pressed.
        if (shiftHeldDuringLoad && !loadShiftAutoShown && window.IdleonMod === api && root) {
            loadShiftAutoShown = true;
            show();
        }
    }

    function hookAppCloseButton() {
        if ((window.top && window.top !== window) || window.__idleonCloseHooked) {
            return;
        }
        const topWindow = window.top || window;
        const topDocument = topWindow.document;
        if (!topDocument || !topDocument.addEventListener) {
            return;
        }
        window.__idleonCloseHooked = true;
        const onClick = (event) => {
            const target = event.target;
            const button = target && target.closest ? target.closest('.closeButton') : null;
            if (!button) {
                return;
            }
            // The game's frameless window ignores WM_CLOSE/Browser.close in
            // this session. Ask the launcher to close the process directly.
            try {
                if (typeof topWindow.__idleonCloseRequest === 'function') {
                    topWindow.__idleonCloseRequest();
                }
            } catch {
                // Fall back to the console marker below.
            }
            try {
                console.log('[idleon-mod] close requested');
            } catch {
                // Ignore console failures.
            }
        };
        topDocument.addEventListener('click', onClick, true);
        api.onCleanup(() => {
            topDocument.removeEventListener('click', onClick, true);
            window.__idleonCloseHooked = false;
        });
    }

    function applyGeometry() {
        if (!root || !geometry) {
            return;
        }
        root.style.transform = 'none';
        root.style.maxWidth = 'none';
        root.style.maxHeight = 'none';
        root.style.left = `${Math.round(geometry.left)}px`;
        root.style.top = `${Math.round(geometry.top)}px`;
        root.style.width = `${Math.round(geometry.width)}px`;
        root.style.height = `${Math.round(geometry.height)}px`;
    }

    function onWindowResize() {
        if (!geometry) {
            return;
        }
        geometry = clampGeometry(geometry);
        applyGeometry();
    }

    function startPointerDrag(event, mode) {
        if (!geometry || !event || event.button !== 0) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();

        const dragWindow = window;
        const startX = Number(event.clientX) || 0;
        const startY = Number(event.clientY) || 0;
        const start = { ...geometry };

        function onMove(moveEvent) {
            const dx = (Number(moveEvent.clientX) || 0) - startX;
            const dy = (Number(moveEvent.clientY) || 0) - startY;
            geometry = mode === 'resize'
                ? clampGeometry({
                    left: start.left,
                    top: start.top,
                    width: start.width + dx,
                    height: start.height + dy,
                })
                : clampGeometry({
                    left: start.left + dx,
                    top: start.top + dy,
                    width: start.width,
                    height: start.height,
                });
            applyGeometry();
        }

        function onEnd() {
            if (activePointerCleanup) {
                activePointerCleanup();
            }
            saveGeometry();
        }

        activePointerCleanup = () => {
            dragWindow.removeEventListener('mousemove', onMove, true);
            dragWindow.removeEventListener('mouseup', onEnd, true);
            activePointerCleanup = null;
        };
        dragWindow.addEventListener('mousemove', onMove, true);
        dragWindow.addEventListener('mouseup', onEnd, true);
    }

    function onKeyDown(event) {
        const key = String(event.key || '').toLowerCase();
        if (key !== HOTKEY) {
            return;
        }
        event.stopPropagation();
        event.preventDefault();
        // F8 always belongs to this menu. Close any open submenu first and
        // bring the main menu back rather than stacking a second window.
        if (typeof event.stopImmediatePropagation === 'function') {
            event.stopImmediatePropagation();
        }
        const open = typeof api.getOpenOverlays === 'function' ? api.getOpenOverlays() : [];
        if (open.length) {
            api.hideOverlays();
            if (!visible) {
                show();
            }
            return;
        }
        toggle();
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
        // Never let menu keystrokes start game movement, including keys typed
        // into the numeric or search inputs. Stopping propagation still allows
        // normal input editing; only game listeners are kept from seeing it.
        event.stopPropagation();
    }

    function declaredWorld(item) {
        const raw = item && (item.worlds !== undefined ? item.worlds : item.world);
        const values = Array.isArray(raw) ? raw : [raw];
        for (const value of values) {
            const world = api.normalizeWorld ? api.normalizeWorld(value) : null;
            if (world && world !== 'all') {
                return world;
            }
        }
        return 'Global';
    }

    function worldSortKey(group) {
        if (group === 'Global') {
            return 0;
        }
        const match = /^W(\d+)$/.exec(group);
        return match ? 100 + Number(match[1]) : 999;
    }

    // Global settings are shown in a deliberate order so related entries sit
    // together (windows, then item actions, guild, Gem Shop family, general
    // cheats). Anything not listed falls back to alphabetical order.
    const GLOBAL_ITEM_ORDER = [
        'Teleport',
        'Give Item',
        'Quest Log',
        'Skill / Class Levels',
        'Inventory Editor',
        'Death Note HUD',
        'Double Money',
        'Give Statues',
        'Statue Amount',
        'Slab: Next Missing Item',
        'Easy Guild Tasks',
        'Guild Point Multiplier',
        'Guild Point Multiplier Value',
        'Free Gem Shop',
        'Limited Specials 99 Stock',
        'Mystery Stone Stat',
        '100% Upgrade Stone Success',
        '6* Cardifier Universal Upgrade',
        'Free Candy',
        'Free Candy Hours',
        'Free Crafting',
        'Free Shops',
        'Easy Kills',
        'Guaranteed Observations',
        'Crystal Mobs 100% Spawn',
        'Free Arcade Gold Ball Shop',
    ];
    const GLOBAL_ITEM_RANK = new Map(GLOBAL_ITEM_ORDER.map((name, index) => [name, index]));

    function compareGlobalItems(a, b) {
        const rankA = GLOBAL_ITEM_RANK.has(a.name) ? GLOBAL_ITEM_RANK.get(a.name) : GLOBAL_ITEM_ORDER.length;
        const rankB = GLOBAL_ITEM_RANK.has(b.name) ? GLOBAL_ITEM_RANK.get(b.name) : GLOBAL_ITEM_ORDER.length;
        return rankA - rankB || a.name.localeCompare(b.name);
    }

    function worldLabel(group) {
        if (group === 'Global') {
            return 'GLOBAL';
        }
        const match = /^W(\d+)$/.exec(group);
        if (!match) {
            return String(group).toUpperCase();
        }
        const current = api.getCurrentWorld ? api.getCurrentWorld() : null;
        return `WORLD ${match[1]}${current === group ? '  (current)' : ''}`;
    }

    function toggleFeatureFor(item) {
        const features = api.features || [];
        return features.find((feature) => feature.name === item.name && typeof feature.active === 'function') || null;
    }

    function isChecked(feature) {
        if (!feature) {
            return false;
        }
        try {
            return !!feature.active(api);
        } catch {
            return false;
        }
    }

    function matchesSearch(item, group) {
        if (!searchText) {
            return true;
        }
        const haystack = [item.name, item.description, worldLabel(group), group]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
        return haystack.includes(searchText);
    }

    function makeTickbox(checked) {
        const box = document.createElement('span');
        box.textContent = checked ? '☑' : '☐';
        Object.assign(box.style, {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '18px',
            height: '18px',
            flexShrink: '0',
            marginRight: '2px',
            color: checked ? '#07130f' : '#8a98b8',
            background: checked ? 'linear-gradient(135deg, #7dffb0, #35c47c)' : 'rgba(20, 30, 50, 0.9)',
            border: checked ? '1px solid #7dffb0' : '1px solid rgba(140, 180, 255, 0.35)',
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: 'bold',
            lineHeight: '1',
        });
        return box;
    }

    function makeActionIcon(numberControl) {
        const icon = document.createElement('span');
        icon.textContent = numberControl ? '#' : '›';
        Object.assign(icon.style, {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '18px',
            height: '18px',
            flexShrink: '0',
            marginRight: '2px',
            color: '#8ab4ff',
            background: 'rgba(70, 110, 190, 0.18)',
            border: '1px solid rgba(140, 180, 255, 0.28)',
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: 'bold',
            lineHeight: '1',
        });
        return icon;
    }

    function makeBadge(text, checked) {
        const badge = document.createElement('span');
        badge.textContent = text;
        Object.assign(badge.style, {
            flexShrink: '0',
            padding: '2px 7px',
            color: checked ? '#7dffb0' : '#8a98b8',
            background: checked ? 'rgba(60, 220, 140, 0.12)' : 'rgba(140, 160, 200, 0.08)',
            border: `1px solid ${checked ? 'rgba(125, 255, 176, 0.35)' : 'rgba(140, 180, 255, 0.18)'}`,
            borderRadius: '999px',
            fontSize: '9px',
            fontWeight: 'bold',
            letterSpacing: '0.7px',
        });
        return badge;
    }

    function makeRow(item, feature, checked, index) {
        const numberControl = item.control === 'number' && typeof item.setValue === 'function';
        const selectControl = item.control === 'select' && Array.isArray(item.options) && typeof item.setValue === 'function';
        const row = document.createElement('div');
        const baseBackground = checked ? 'rgba(80, 220, 150, 0.055)' : index % 2 ? 'rgba(255, 255, 255, 0.015)' : 'transparent';
        Object.assign(row.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '7px 12px',
            background: baseBackground,
            borderBottom: '1px solid rgba(140, 180, 255, 0.09)',
            cursor: numberControl || selectControl ? 'default' : 'pointer',
        });

        row.appendChild(feature ? makeTickbox(checked) : makeActionIcon(numberControl || selectControl));

        const content = document.createElement('div');
        Object.assign(content.style, { flex: '1', minWidth: '0' });

        const title = document.createElement('div');
        title.textContent = item.name;
        Object.assign(title.style, {
            color: checked ? '#c9ffe1' : '#e4ebff',
            fontWeight: 'bold',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
        });

        content.appendChild(title);
        row.appendChild(content);

        if (feature) {
            row.appendChild(makeBadge(checked ? 'ON' : 'OFF', checked));
        }

        if (selectControl) {
            const select = document.createElement('select');
            const initial = typeof item.getValue === 'function' ? item.getValue() : '';
            for (const choice of item.options) {
                const option = document.createElement('option');
                option.value = String(choice.value);
                option.textContent = String(choice.label);
                option.selected = option.value === String(initial);
                select.appendChild(option);
            }
            Object.assign(select.style, {
                width: '132px',
                flexShrink: '0',
                background: 'rgba(20, 30, 50, 0.9)',
                color: '#dfe8ff',
                border: '1px solid rgba(140, 180, 255, 0.35)',
                borderRadius: '5px',
                font: 'inherit',
                padding: '3px 5px',
            });
            stopInputEvents(select);
            select.addEventListener('change', () => {
                const value = select.value;
                item.setValue(value);
                api.log(`${item.name}: ${item.format ? item.format(value) : value}`);
            });
            row.appendChild(select);
        } else if (numberControl) {
            const input = document.createElement('input');
            input.type = 'number';
            if (item.min !== undefined) input.min = String(item.min);
            if (item.max !== undefined) input.max = String(item.max);
            if (item.step !== undefined) input.step = String(item.step);
            const initial = typeof item.getValue === 'function' ? item.getValue() : 1;
            input.value = String(initial);
            Object.assign(input.style, {
                width: '72px',
                flexShrink: '0',
                background: 'rgba(20, 30, 50, 0.9)',
                color: '#dfe8ff',
                border: '1px solid rgba(140, 180, 255, 0.35)',
                borderRadius: '5px',
                font: 'inherit',
                padding: '3px 6px',
                textAlign: 'right',
            });
            stopInputEvents(input);
            input.addEventListener('change', () => {
                let value = Number(input.value);
                if (!Number.isFinite(value)) {
                    value = Number(initial) || 1;
                }
                if (item.min !== undefined) {
                    value = Math.max(Number(item.min), value);
                }
                if (item.max !== undefined) {
                    value = Math.min(Number(item.max), value);
                }
                item.setValue(value);
                input.value = String(value);
                api.log(`${item.name}: ${item.format ? item.format(value) : value}`);
            });
            row.appendChild(input);
        } else {
            row.addEventListener('mouseenter', () => {
                row.style.background = 'rgba(105, 150, 255, 0.18)';
            });
            row.addEventListener('mouseleave', () => {
                row.style.background = baseBackground;
            });
            row.addEventListener('click', (event) => {
                event.stopPropagation();
                event.preventDefault();
                if (!feature) {
                    if (!item.keepOpen) {
                        hide();
                    }
                    api.runMenuItem(item.name);
                    return;
                }
                api.runMenuItem(item.name);
                render();
            });
        }
        return row;
    }

    function renderKey(items, current) {
        const collapsed = [...collapsedGroups].sort();
        const rows = items.map((item) => {
            const feature = toggleFeatureFor(item);
            let value = null;
            try {
                value = typeof item.getValue === 'function' ? item.getValue() : null;
            } catch {
                value = null;
            }
            return [
                item.name,
                item.control || '',
                item.worlds !== undefined ? item.worlds : item.world !== undefined ? item.world : null,
                feature ? isChecked(feature) : null,
                value,
            ];
        });
        return JSON.stringify([searchText, current, collapsed, rows]);
    }

    function render() {
        if (!list) {
            return;
        }
        const scrollTop = Number(list.scrollTop) || 0;
        const items = api.getMenu ? api.getMenu() : [];
        const current = api.getCurrentWorld ? api.getCurrentWorld() : null;
        const groups = new Map();
        for (const item of items) {
            const group = declaredWorld(item);
            if (!matchesSearch(item, group)) {
                continue;
            }
            if (!groups.has(group)) {
                groups.set(group, []);
            }
            groups.get(group).push(item);
        }

        const orderedGroups = [...groups.keys()].sort((a, b) => worldSortKey(a) - worldSortKey(b) || a.localeCompare(b));
        if (!groupsInitialized && orderedGroups.length) {
            // All categories start minimized on every reload.
            for (const group of orderedGroups) {
                collapsedGroups.add(group);
            }
            groupsInitialized = true;
            saveCollapsed();
        }

        // Refresh at most when something actually changed. Rebuilding hundreds
        // of rows every tick made clicks (including the close button) feel
        // laggy while the game loop was busy.
        const key = renderKey(items, current);
        if (key === lastRenderKey) {
            return;
        }
        lastRenderKey = key;
        list.textContent = '';
        if (!items.length) {
            const empty = document.createElement('div');
            empty.textContent = 'No menu items registered.';
            Object.assign(empty.style, { padding: '18px 12px', color: '#9fb0d0', textAlign: 'center' });
            list.appendChild(empty);
            return;
        }
        if (!orderedGroups.length) {
            const empty = document.createElement('div');
            empty.textContent = `No settings match "${String(searchInput && searchInput.value ? searchInput.value : searchText)}".`;
            Object.assign(empty.style, { padding: '18px 12px', color: '#9fb0d0', textAlign: 'center' });
            list.appendChild(empty);
            return;
        }

        const collapsible = !searchText;
        let rowIndex = 0;
        for (const group of orderedGroups) {
            const groupItems = groups.get(group).slice().sort(
                group === 'Global' ? compareGlobalItems : (a, b) => a.name.localeCompare(b.name),
            );
            const isCurrent = group === current;
            const collapsed = collapsible && collapsedGroups.has(group);
            const heading = document.createElement('div');
            const marker = collapsed ? '▸' : '▾';
            heading.textContent = `${marker} ${worldLabel(group)}   ·   ${groupItems.length} setting${groupItems.length === 1 ? '' : 's'}${collapsed ? '   (collapsed)' : ''}`;
            Object.assign(heading.style, {
                position: 'sticky',
                top: '0px',
                zIndex: '1',
                padding: '7px 12px',
                color: isCurrent ? '#7dffb0' : '#8aa9ee',
                background: 'rgba(10, 16, 29, 0.97)',
                borderBottom: '1px solid rgba(140, 180, 255, 0.18)',
                borderLeft: `3px solid ${isCurrent ? '#7dffb0' : group === 'Global' ? '#8ab4ff' : 'rgba(110, 145, 220, 0.6)'}`,
                fontSize: '10px',
                fontWeight: 'bold',
                letterSpacing: '1px',
                cursor: collapsible ? 'pointer' : 'default',
                userSelect: 'none',
            });
            if (collapsible) {
                heading.title = collapsed ? 'Click to expand this category' : 'Click to collapse this category';
                heading.setAttribute('role', 'button');
                heading.addEventListener('mousedown', (event) => {
                    event.stopPropagation();
                });
                heading.addEventListener('click', (event) => {
                    event.stopPropagation();
                    event.preventDefault();
                    if (collapsedGroups.has(group)) {
                        collapsedGroups.delete(group);
                    } else {
                        collapsedGroups.add(group);
                    }
                    saveCollapsed();
                    render();
                });
            }
            list.appendChild(heading);

            if (collapsed) {
                continue;
            }

            for (const item of groupItems) {
                const feature = toggleFeatureFor(item);
                const checked = isChecked(feature);
                list.appendChild(makeRow(item, feature, checked, rowIndex++));
            }
        }
        list.scrollTop = scrollTop;
    }

    function show() {
        visible = true;
        if (root) {
            root.style.display = 'flex';
            render();
            if (searchInput && searchInput.focus) {
                searchInput.focus();
            }
        }
    }

    function swallowPointerEvents() {
        let done = false;
        const swallow = (event) => {
            event.stopPropagation();
            event.preventDefault();
            if (event.type === 'click') {
                cleanup();
            }
        };
        const cleanup = () => {
            if (done) {
                return;
            }
            done = true;
            clearTimeout(timer);
            window.removeEventListener('pointerup', swallow, true);
            window.removeEventListener('mouseup', swallow, true);
            window.removeEventListener('mousedown', swallow, true);
            window.removeEventListener('click', swallow, true);
        };
        window.addEventListener('pointerup', swallow, true);
        window.addEventListener('mouseup', swallow, true);
        window.addEventListener('mousedown', swallow, true);
        window.addEventListener('click', swallow, true);
        const timer = setTimeout(cleanup, 500);
    }

    function hideFromPointer(event) {
        if (!visible) {
            if (event) {
                event.stopPropagation();
                event.preventDefault();
            }
            return;
        }
        if (event) {
            event.stopPropagation();
            event.preventDefault();
        }
        // The menu disappears on press instead of waiting for the full
        // click cycle, so it feels immediate even when the game loop is busy.
        // Swallow the matching mouseup/click so the game does not receive a
        // stray input where the menu used to be.
        if (!event || event.type === 'pointerdown' || event.type === 'mousedown') {
            swallowPointerEvents();
        }
        hide();
    }

    function hide() {
        visible = false;
        pointerInsideMenu = false;
        if (root) {
            root.style.display = 'none';
        }
    }

    function toggle() {
        if (visible) {
            hide();
        } else {
            show();
        }
    }

    function build() {
        if (root) {
            return;
        }
        root = document.createElement('div');
        root.id = 'idleon-mod-menu';
        geometry = loadGeometry();
        Object.assign(root.style, {
            position: 'fixed',
            top: `${Math.round(geometry.top)}px`,
            left: `${Math.round(geometry.left)}px`,
            width: `${Math.round(geometry.width)}px`,
            height: `${Math.round(geometry.height)}px`,
            maxWidth: 'none',
            maxHeight: 'none',
            transform: 'none',
            zIndex: '2147483644',
            background: 'linear-gradient(160deg, rgba(20, 32, 55, 0.98), rgba(8, 12, 20, 0.98))',
            color: '#dfe8ff',
            font: '12px/1.5 "Segoe UI", Tahoma, sans-serif',
            border: '1px solid rgba(140, 180, 255, 0.42)',
            borderRadius: '10px',
            display: 'none',
            flexDirection: 'column',
            overflow: 'hidden',
            backdropFilter: 'blur(10px)',
            boxShadow: '0 18px 60px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        });

        const top = document.createElement('div');
        Object.assign(top.style, {
            flexShrink: '0',
            padding: '12px 14px 10px',
            background: 'linear-gradient(135deg, rgba(60, 100, 175, 0.35), rgba(12, 20, 36, 0.1))',
            borderBottom: '1px solid rgba(140, 180, 255, 0.22)',
        });

        const titleRow = document.createElement('div');
        Object.assign(titleRow.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            cursor: 'move',
            userSelect: 'none',
        });
        titleRow.addEventListener('mousedown', (event) => {
            if (event.target === close || event.target === hotkey) {
                return;
            }
            startPointerDrag(event, 'move');
        });

        const title = document.createElement('div');
        title.textContent = 'IdleOn Mod Menu';
        Object.assign(title.style, { flex: '1', color: '#a9c8ff', fontSize: '15px', fontWeight: 'bold', letterSpacing: '0.4px' });

        const hotkey = document.createElement('span');
        hotkey.textContent = 'F8';
        Object.assign(hotkey.style, {
            padding: '1px 7px',
            color: '#8ab4ff',
            background: 'rgba(80, 120, 210, 0.18)',
            border: '1px solid rgba(140, 180, 255, 0.32)',
            borderRadius: '999px',
            fontSize: '10px',
            fontWeight: 'bold',
        });

        const close = document.createElement('span');
        close.textContent = '×';
        close.title = 'Close (Esc or F8)';
        Object.assign(close.style, {
            width: '26px',
            height: '26px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: '0',
            color: '#cfdcff',
            background: 'rgba(255, 255, 255, 0.07)',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '5px',
            fontSize: '19px',
            lineHeight: '1',
            cursor: 'pointer',
        });
        close.addEventListener('pointerdown', (event) => {
            if (event.button !== 0) {
                return;
            }
            hideFromPointer(event);
        });
        close.addEventListener('mousedown', (event) => {
            if (event.button !== 0) {
                return;
            }
            hideFromPointer(event);
        });
        close.addEventListener('click', (event) => {
            hideFromPointer(event);
        });
        stopInputEvents(close);

        titleRow.append(title, hotkey, close);

        const subtitle = document.createElement('div');
        subtitle.textContent = 'Every setting, grouped by world. Click a row to toggle or open it.';
        Object.assign(subtitle.style, { marginTop: '5px', color: '#8798ba', fontSize: '10px' });

        searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.placeholder = 'Search settings, worlds, or commands…';
        Object.assign(searchInput.style, {
            width: '100%',
            boxSizing: 'border-box',
            marginTop: '10px',
            padding: '6px 9px',
            color: '#dfe8ff',
            background: 'rgba(8, 14, 26, 0.85)',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '6px',
            font: 'inherit',
            outline: 'none',
        });
        stopInputEvents(searchInput);
        searchInput.addEventListener('input', () => {
            searchText = String(searchInput.value || '').toLowerCase().trim();
            if (list) {
                list.scrollTop = 0;
            }
            render();
        });

        top.append(titleRow, subtitle, searchInput);

        list = document.createElement('div');
        list.id = 'idleon-mod-menu-list';
        Object.assign(list.style, {
            flex: '1',
            minHeight: '0',
            overflowY: 'auto',
            scrollbarWidth: 'thin',
        });

        const footer = document.createElement('div');
        Object.assign(footer.style, {
            flexShrink: '0',
            display: 'flex',
            gap: '12px',
            padding: '6px 14px',
            color: '#8798ba',
            background: 'rgba(8, 12, 20, 0.7)',
            borderTop: '1px solid rgba(140, 180, 255, 0.2)',
            fontSize: '10px',
        });
        footer.textContent = '☑ toggle    › open    # value    click a category to collapse    drag title to move    Esc / F8 close';

        const resize = document.createElement('div');
        resize.id = 'idleon-mod-menu-resize';
        resize.title = 'Drag to resize';
        Object.assign(resize.style, {
            position: 'absolute',
            right: '0px',
            bottom: '0px',
            width: '18px',
            height: '18px',
            cursor: 'nwse-resize',
            zIndex: '2',
            background: 'linear-gradient(135deg, transparent 48%, rgba(140, 180, 255, 0.55) 50%, transparent 54%, transparent 68%, rgba(140, 180, 255, 0.55) 70%, transparent 74%)',
        });
        resize.addEventListener('mousedown', (event) => startPointerDrag(event, 'resize'));

        root.append(top, list, footer, resize);
        (document.body || document.documentElement).appendChild(root);

        root.addEventListener('mouseenter', () => {
            pointerInsideMenu = true;
        });
        root.addEventListener('mouseleave', () => {
            pointerInsideMenu = false;
        });

        for (const type of ['mousedown', 'mouseup', 'click', 'wheel']) {
            root.addEventListener(type, block);
        }
        window.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('keydown', onCaptureKey, true);
        window.addEventListener('resize', onWindowResize);
        applyGeometry();

        api.onCleanup(() => {
            window.removeEventListener('keydown', onKeyDown, true);
            window.removeEventListener('keydown', onCaptureKey, true);
            window.removeEventListener('resize', onWindowResize);
            if (activePointerCleanup) {
                activePointerCleanup();
            }
            root && root.remove();
        });
    }

    function buildWhenReady() {
        const finish = () => {
            build();
            if (shiftHeldDuringLoad) {
                show();
            }
            // Give keys pressed while the page was still loading a moment to
            // arrive, then stop listening. Game readiness is not required: the
            // menu is usable before the first map finishes loading.
            const timer = setTimeout(finishLoadShiftTracking, 1000);
            api.onCleanup(() => clearTimeout(timer));
        };
        if (document.body || document.documentElement) {
            finish();
            return;
        }
        const timer = setInterval(() => {
            if (document.body || document.documentElement) {
                clearInterval(timer);
                finish();
            }
        }, 50);
        api.onCleanup(() => clearInterval(timer));
    }
    hookAppCloseButton();
    startLoadShiftTracking();
    loadCollapsed();
    buildWhenReady();

    api.registerMainMenu({
        show,
        hide,
        isVisible: () => visible,
    });

    api.onTick(() => {
        // Rebuilding rows while the pointer is over the menu can swallow a
        // click (the pressed element is replaced before mouseup), so refresh
        // only when the pointer is elsewhere. render() also skips unchanged
        // state, so a still menu does no DOM work.
        if (visible && !pointerInsideMenu) {
            render();
        }
    }, 1000);

    api.feature({
        name: 'Mod Menu',
        setup() {
            api.log('mod menu ready: F8 to open');
        },
    });
})();
