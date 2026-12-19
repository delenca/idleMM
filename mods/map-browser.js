(function mapBrowserFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] map browser requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const WORLDS = 7;
    const MAPS_PER_WORLD = 50;
    const FAVOURITES_KEY = 'idleon-mod-tp-favourites';
    let root = null;
    let list = null;
    let mapView = null;
    let listView = null;
    let searchInput = null;
    let tabMapButton = null;
    let tabListButton = null;
    let visible = false;
    let currentTab = 'map';
    let allMaps = [];
    let favourites = readFavourites();

    function readFavourites() {
        try {
            const raw = window.localStorage.getItem(FAVOURITES_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed.map(Number).filter((id) => Number.isFinite(id)) : [];
        } catch {
            return [];
        }
    }

    function saveFavourites() {
        try {
            window.localStorage.setItem(FAVOURITES_KEY, JSON.stringify(favourites));
        } catch {
            // Ignore storage failures.
        }
    }

    function toggleFavourite(id) {
        const index = favourites.indexOf(Number(id));
        if (index >= 0) {
            favourites.splice(index, 1);
        } else {
            favourites.push(Number(id));
        }
        saveFavourites();
        render();
    }

    function favouriteMaps() {
        const result = [];
        for (const id of favourites) {
            const map = allMaps.find((entry) => entry.id === id);
            if (map) {
                result.push(map);
            }
        }
        return result;
    }

    function normalize(value) {
        return String(value == null ? '' : value).toLowerCase().replace(/[\s_]+/g, '');
    }

    function getMaps() {
        const gga = api.getGGA();
        const lists = gga && gga.CustomLists && gga.CustomLists.h;
        if (!lists || !lists.MapName || !lists.MapDispName) {
            return [];
        }
        const internal = Array.from(lists.MapName);
        const display = Array.from(lists.MapDispName);
        const maps = [];
        for (let id = 0; id < internal.length; id++) {
            const name = internal[id];
            if (!name || name === 'Z' || name === 'NOTHINGLOL') {
                continue;
            }
            maps.push({ id, internal: name, display: display[id] || name });
        }
        return maps;
    }

    function getTeleportFn() {
        const game = api.getGame();
        const behavior = game && game['scripts.ActorEvents_189'];
        return behavior && behavior._customBlock_Teleport;
    }

    function teleport(map) {
        const fn = getTeleportFn();
        if (typeof fn !== 'function') {
            api.log('Teleport function unavailable');
            return;
        }
        try {
            fn(map.id);
            api.log(`Teleporting to ${map.display} (${map.internal}) [id ${map.id}]`);
            hide();
        } catch (error) {
            api.log(`Teleport failed: ${error.message}`);
        }
    }

    function worldOf(id) {
        return Math.max(1, Math.min(WORLDS, Math.floor(Number(id) / MAPS_PER_WORLD) + 1));
    }

    function currentMapId() {
        const gga = api.getGGA();
        return gga ? Number(gga.CurrentMap) : -1;
    }

    function addRow(map) {
        const row = document.createElement('div');
        const favourite = favourites.includes(map.id);
        row.textContent = `${favourite ? '★' : ' '} ${String(map.id).padStart(3, ' ')}  ${map.display}  (${map.internal})`;
        Object.assign(row.style, {
            padding: '3px 8px',
            cursor: 'pointer',
            borderBottom: '1px solid rgba(140, 180, 255, 0.08)',
            whiteSpace: 'nowrap',
            color: favourite ? '#ffd39b' : '',
        });
        row.addEventListener('mouseenter', () => {
            row.style.background = 'rgba(100, 150, 255, 0.18)';
        });
        row.addEventListener('mouseleave', () => {
            row.style.background = '';
        });
        row.addEventListener('contextmenu', (event) => {
            event.preventDefault();
            event.stopPropagation();
            toggleFavourite(map.id);
        });
        row.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            teleport(map);
        });
        list.appendChild(row);
    }

    function renderList() {
        if (!list) {
            return;
        }
        const filter = normalize(searchInput ? searchInput.value : '');
        list.textContent = '';
        const matchesFilter = (map) => !filter || normalize(map.internal).includes(filter) || normalize(map.display).includes(filter);
        const favouritesShown = favouriteMaps().filter(matchesFilter);
        if (favouritesShown.length) {
            const heading = document.createElement('div');
            heading.textContent = '★ FAVOURITES (right-click to send back)';
            Object.assign(heading.style, {
                padding: '3px 8px',
                color: '#ffd39b',
                fontSize: '9px',
                fontWeight: 'bold',
                letterSpacing: '1px',
            });
            list.appendChild(heading);
            for (const map of favouritesShown) {
                addRow(map);
            }
        }
        let count = 0;
        for (const map of allMaps) {
            if (favourites.includes(map.id) || !matchesFilter(map)) {
                continue;
            }
            addRow(map);
            if (++count >= 500) {
                break;
            }
        }
        if (!count && !favouritesShown.length) {
            const empty = document.createElement('div');
            empty.textContent = 'No maps match that filter.';
            Object.assign(empty.style, { padding: '10px', color: '#9fb0d0' });
            list.appendChild(empty);
        }
    }

    function makeMapTile(map, current) {
        const tile = document.createElement('div');
        Object.assign(tile.style, {
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '1px',
            minWidth: '0',
            minHeight: '38px',
            padding: '5px 8px',
            cursor: 'pointer',
            background: current ? 'rgba(80, 220, 150, 0.16)' : 'rgba(70, 110, 190, 0.14)',
            border: `1px solid ${current ? 'rgba(125, 255, 176, 0.5)' : 'rgba(140, 180, 255, 0.22)'}`,
            borderRadius: '5px',
        });
        const name = document.createElement('div');
        const favourite = favourites.includes(map.id);
        name.textContent = favourite ? `★ ${map.display}` : map.display;
        Object.assign(name.style, {
            fontWeight: 'bold',
            fontSize: '10px',
            color: current ? '#c9ffe1' : '#e4ebff',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
        });
        const meta = document.createElement('div');
        meta.textContent = `${map.internal} · ${map.id}`;
        Object.assign(meta.style, {
            color: '#7688ad',
            fontSize: '8px',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
        });
        tile.title = `${map.display} (${map.internal}) [id ${map.id}]`;
        tile.append(name, meta);
        tile.addEventListener('mouseenter', () => {
            tile.style.background = 'rgba(105, 150, 255, 0.3)';
        });
        tile.addEventListener('mouseleave', () => {
            tile.style.background = current ? 'rgba(80, 220, 150, 0.16)' : 'rgba(70, 110, 190, 0.14)';
        });
        tile.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            teleport(map);
        });
        tile.addEventListener('contextmenu', (event) => {
            event.preventDefault();
            event.stopPropagation();
            toggleFavourite(map.id);
        });
        return tile;
    }

    function renderMap() {
        if (!mapView) {
            return;
        }
        const scrollTop = Number(mapView.scrollTop) || 0;
        mapView.textContent = '';
        const current = currentMapId();
        const favouritesList = favouriteMaps();
        if (favouritesList.length) {
            const section = document.createElement('div');
            Object.assign(section.style, { padding: '6px 10px 10px' });
            const heading = document.createElement('div');
            heading.textContent = '★ FAVOURITES (right-click to send back)';
            Object.assign(heading.style, {
                padding: '4px 0 6px',
                color: '#ffd39b',
                fontSize: '10px',
                fontWeight: 'bold',
                letterSpacing: '1px',
            });
            const grid = document.createElement('div');
            Object.assign(grid.style, {
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                gridAutoRows: 'min-content',
                alignContent: 'start',
                gap: '4px',
            });
            for (const map of favouritesList) {
                grid.appendChild(makeMapTile(map, map.id === current));
            }
            section.append(heading, grid);
            mapView.appendChild(section);
        }
        for (let world = 1; world <= WORLDS; world++) {
            const maps = allMaps.filter((map) => worldOf(map.id) === world && !favourites.includes(map.id));
            if (!maps.length) {
                continue;
            }
            const section = document.createElement('div');
            Object.assign(section.style, { padding: '6px 10px 10px' });
            const heading = document.createElement('div');
            heading.textContent = `WORLD ${world}  ·  ${maps.length} map${maps.length === 1 ? '' : 's'}`;
            Object.assign(heading.style, {
                padding: '4px 0 6px',
                color: '#8aa9ee',
                fontSize: '10px',
                fontWeight: 'bold',
                letterSpacing: '1px',
            });
            const grid = document.createElement('div');
            Object.assign(grid.style, {
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                gridAutoRows: 'min-content',
                alignContent: 'start',
                gap: '4px',
            });
            for (const map of maps) {
                grid.appendChild(makeMapTile(map, map.id === current));
            }
            section.append(heading, grid);
            mapView.appendChild(section);
        }
    }

    function render() {
        allMaps = getMaps();
        renderList();
        renderMap();
    }

    function selectTab(tab) {
        currentTab = tab;
        if (mapView && listView) {
            mapView.style.display = tab === 'map' ? 'block' : 'none';
            listView.style.display = tab === 'list' ? 'flex' : 'none';
        }
        if (tabMapButton && tabListButton) {
            for (const [button, value] of [[tabMapButton, 'map'], [tabListButton, 'list']]) {
                button.style.background = value === tab ? 'rgba(80, 220, 150, 0.16)' : 'rgba(255, 255, 255, 0.05)';
                button.style.color = value === tab ? '#c9ffe1' : '#9fb0d0';
                button.style.borderColor = value === tab ? 'rgba(125, 255, 176, 0.45)' : 'rgba(140, 180, 255, 0.22)';
            }
        }
        if (tab === 'list' && searchInput && searchInput.focus) {
            searchInput.focus();
        }
    }

    function refresh() {
        render();
        selectTab(currentTab);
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
            setTimeout(() => currentTab === 'list' && searchInput && searchInput.focus(), 0);
        }
    }

    function hide() {
        visible = false;
        if (root) {
            root.style.display = 'none';
        }
    }

    function makeTabButton(label) {
        const button = document.createElement('span');
        button.textContent = label;
        Object.assign(button.style, {
            padding: '2px 10px',
            color: '#9fb0d0',
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(140, 180, 255, 0.22)',
            borderRadius: '5px',
            fontSize: '10px',
            fontWeight: 'bold',
            cursor: 'pointer',
            userSelect: 'none',
        });
        return button;
    }

    function build() {
        if (root) {
            return;
        }

        root = document.createElement('div');
        root.id = 'idleon-mod-map-browser';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '520px',
            height: '420px',
            zIndex: '2147483645',
            background: 'rgba(8, 12, 20, 0.96)',
            color: '#dfe8ff',
            font: '11px/1.5 Consolas, monospace',
            border: '1px solid rgba(140, 180, 255, 0.45)',
            borderRadius: '8px',
            display: 'none',
            flexDirection: 'column',
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.6)',
        });

        const header = document.createElement('div');
        Object.assign(header.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 12px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.25)',
            color: '#8ab4ff',
            fontWeight: 'bold',
        });
        const headerTitle = document.createElement('div');
        headerTitle.textContent = 'Map Teleporter';
        Object.assign(headerTitle.style, { flex: '1', minWidth: '0' });
        tabMapButton = makeTabButton('Map');
        tabListButton = makeTabButton('List');
        tabMapButton.addEventListener('click', (event) => {
            event.stopPropagation();
            selectTab('map');
        });
        tabListButton.addEventListener('click', (event) => {
            event.stopPropagation();
            selectTab('list');
        });
        const backButton = document.createElement('span');
        backButton.textContent = '‹ Back';
        backButton.title = 'Back to mod menu (F8)';
        Object.assign(backButton.style, {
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
        backButton.addEventListener('click', (event) => {
            event.stopPropagation();
            api.showMainMenu();
        });
        header.append(headerTitle, tabMapButton, tabListButton, backButton);

        mapView = document.createElement('div');
        Object.assign(mapView.style, { flex: '1', overflowY: 'auto', padding: '2px 0' });

        listView = document.createElement('div');
        Object.assign(listView.style, { flex: '1', minHeight: '0', flexDirection: 'column', display: 'none' });

        const searchWrap = document.createElement('div');
        Object.assign(searchWrap.style, { padding: '8px 12px', borderBottom: '1px solid rgba(140, 180, 255, 0.15)' });
        searchInput = document.createElement('input');
        searchInput.placeholder = 'Filter maps by name...';
        Object.assign(searchInput.style, {
            width: '100%',
            boxSizing: 'border-box',
            background: 'rgba(20, 28, 44, 0.9)',
            color: '#dfe8ff',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '4px',
            outline: 'none',
            font: 'inherit',
            padding: '5px 8px',
        });
        searchInput.addEventListener('input', renderList);
        searchWrap.appendChild(searchInput);

        list = document.createElement('div');
        Object.assign(list.style, {
            flex: '1',
            overflowY: 'auto',
            padding: '4px 0',
        });
        listView.append(searchWrap, list);

        const footer = document.createElement('div');
        footer.textContent = 'Click a map to teleport. Back returns to the menu.';
        Object.assign(footer.style, {
            padding: '6px 12px',
            borderTop: '1px solid rgba(140, 180, 255, 0.25)',
            color: '#9fb0d0',
        });

        root.append(header, mapView, listView, footer);
        (document.body || document.documentElement).appendChild(root);
        api.makeDraggable(root, header);

        for (const type of ['mousedown', 'mouseup', 'click', 'wheel']) {
            root.addEventListener(type, block);
        }
        window.addEventListener('keydown', onCaptureKey, true);

        api.onCleanup(() => {
            window.removeEventListener('keydown', onCaptureKey, true);
            root && root.remove();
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

    api.registerOverlay('map-browser', { hide, isVisible: () => visible });

    api.menu('Teleport', show, 'Open the map teleporter');

    api.feature({
        name: 'Map Browser',
        setup() {
            refresh();
            api.log('map browser ready: open via F8 menu > Teleport');
        },
    });
})();
