(function mapBrowserFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] map browser requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    let root = null;
    let list = null;
    let searchInput = null;
    let visible = false;
    let allMaps = [];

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

    function addRow(map) {
        const row = document.createElement('div');
        row.textContent = `${String(map.id).padStart(3, ' ')}  ${map.display}  (${map.internal})`;
        Object.assign(row.style, {
            padding: '3px 8px',
            cursor: 'pointer',
            borderBottom: '1px solid rgba(140, 180, 255, 0.08)',
            whiteSpace: 'nowrap',
        });
        row.addEventListener('mouseenter', () => {
            row.style.background = 'rgba(100, 150, 255, 0.18)';
        });
        row.addEventListener('mouseleave', () => {
            row.style.background = '';
        });
        row.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            teleport(map);
        });
        list.appendChild(row);
    }

    function render() {
        if (!list) {
            return;
        }
        const filter = normalize(searchInput ? searchInput.value : '');
        list.textContent = '';
        let count = 0;
        for (const map of allMaps) {
            if (
                filter &&
                !normalize(map.internal).includes(filter) &&
                !normalize(map.display).includes(filter)
            ) {
                continue;
            }
            addRow(map);
            if (++count >= 500) {
                break;
            }
        }
        if (!count) {
            const empty = document.createElement('div');
            empty.textContent = 'No maps match that filter.';
            Object.assign(empty.style, { padding: '10px', color: '#9fb0d0' });
            list.appendChild(empty);
        }
    }

    function refresh() {
        allMaps = getMaps();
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
        // Keep menu keys out of the game, but leave keyup alone so movement
        // keys cannot get stuck if a menu was opened while one was held.
        event.stopPropagation();
    }

    function show() {
        visible = true;
        if (root) {
            root.style.display = 'flex';
            refresh();
            setTimeout(() => searchInput && searchInput.focus(), 0);
        }
    }

    function hide() {
        visible = false;
        if (root) {
            root.style.display = 'none';
        }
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
            gap: '10px',
            padding: '8px 12px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.25)',
            color: '#8ab4ff',
            fontWeight: 'bold',
        });
        const headerTitle = document.createElement('div');
        headerTitle.textContent = 'Map Teleporter';
        Object.assign(headerTitle.style, { flex: '1', minWidth: '0' });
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
        header.append(headerTitle, backButton);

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
        searchInput.addEventListener('input', render);
        searchWrap.appendChild(searchInput);

        list = document.createElement('div');
        Object.assign(list.style, {
            flex: '1',
            overflowY: 'auto',
            padding: '4px 0',
        });

        const footer = document.createElement('div');
        footer.textContent = 'Click a map to teleport. Back returns to the menu.';
        Object.assign(footer.style, {
            padding: '6px 12px',
            borderTop: '1px solid rgba(140, 180, 255, 0.25)',
            color: '#9fb0d0',
        });

        root.append(header, searchWrap, list, footer);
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
