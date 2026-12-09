(function skillLevelsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] skill levels requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const LEVEL_HOLDER_KEY = 'scripts.ActorEvents_345';
    const LEVEL_FN = '_customBlock_LevelUp';
    const REQ_HOLDER_KEY = 'scripts.ActorEvents_189';
    const REQ_FN = '_customBlock_IncreaseExpREQ';
    const REQ_QTY_FN = '_customBlock_expReqQTY';
    const MAX_LEVEL_TYPE = 20;
    const ASSET_BASE = 'assets/data/';

    let root = null;
    let list = null;
    let searchInput = null;
    let visible = false;
    let entries = [];
    const iconCache = new Map();

    function normalize(value) {
        return String(value == null ? '' : value).toLowerCase().replace(/[\s_]+/g, '');
    }

    function formatName(value) {
        return String(value == null ? '' : value).replace(/_/g, ' ');
    }

    function formatNumber(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return '-';
        }
        if (Math.abs(number) >= 1000000) {
            return number.toExponential(2);
        }
        return String(Math.floor(number));
    }

    function resourceHolder() {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        return game['lime.utils.Assets'] || game['openfl.utils.Assets'] || null;
    }

    // Game graphics live inside the embedded asset bundle, not on disk, so a
    // normal <img src="assets/..."> cannot load them. Read the PNG bytes back
    // out of lime.Assets and hand the browser a blob URL instead.
    function iconUrl(fileName) {
        if (!fileName) {
            return null;
        }
        if (iconCache.has(fileName)) {
            return iconCache.get(fileName);
        }
        let url = null;
        try {
            const assets = resourceHolder();
            const data = assets && assets.getBytes ? assets.getBytes(ASSET_BASE + fileName) : null;
            if (data) {
                const bytes = data.b instanceof Uint8Array ? data.b : new Uint8Array(data.b || data);
                if (bytes && bytes.length) {
                    url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
                }
            }
        } catch (error) {
            url = null;
        }
        iconCache.set(fileName, url);
        return url;
    }

    function revokeIcons() {
        for (const url of iconCache.values()) {
            if (url) {
                try {
                    URL.revokeObjectURL(url);
                } catch (error) {
                    /* ignore */
                }
            }
        }
        iconCache.clear();
    }

    function getEntries() {
        const gga = api.getGGA();
        const lists = api.getCList();
        if (!gga || !Array.isArray(gga.Lv0)) {
            return [];
        }
        const skills = lists && lists.SkillNames ? Array.from(lists.SkillNames) : [];
        const classes = lists && lists.ClassNames ? Array.from(lists.ClassNames) : [];
        const classId = Number(gga.CharacterClass);
        const className = Number.isInteger(classId) && classes[classId] ? formatName(classes[classId]) : 'Class';
        const classIcon = Number.isInteger(classId) && classId >= 0 ? `ClassIcons${classId}.png` : null;

        const result = [{ type: 0, group: 'Class', name: className, icon: classIcon }];
        for (let index = 0; index < 20 && index < skills.length; index++) {
            const name = formatName(skills[index]);
            if (!name || /^\d+$/.test(name)) {
                continue;
            }
            const type = index + 1;
            // The in-game skill overview draws every skill with
            // ClassIcons<42 + skillIndex>.png (see _event_SkillsInfo).
            result.push({ type, group: 'Skill', name, icon: `ClassIcons${41 + type}.png` });
        }
        return result;
    }

    function fnFor(holderKey, name) {
        const game = api.getGame();
        const holder = game && game[holderKey];
        return holder && typeof holder[name] === 'function' ? holder[name] : null;
    }

    function level(entry, amount) {
        const gga = api.getGGA();
        if (!gga || !Array.isArray(gga.Lv0)) {
            api.log('Skill levels unavailable yet');
            return;
        }
        const type = Number(entry.type);
        if (!Number.isInteger(type) || type < 0 || type > MAX_LEVEL_TYPE) {
            return;
        }
        const current = Number(gga.Lv0[type]);
        if (!Number.isFinite(current) || current < 0) {
            api.log(`${entry.name} has no valid level`);
            return;
        }
        const steps = Math.max(1, Number(amount) || 1);
        const next = current + steps;

        const levelUp = fnFor(LEVEL_HOLDER_KEY, LEVEL_FN);
        const increaseReq = fnFor(REQ_HOLDER_KEY, REQ_FN);
        const reqQty = fnFor(REQ_HOLDER_KEY, REQ_QTY_FN);
        if (!increaseReq && !reqQty) {
            api.log('Skill level functions unavailable in this game build');
            return;
        }

        try {
            gga.Lv0[type] = next;
            if (increaseReq) {
                increaseReq(type);
            } else {
                gga.ExpReq0[type] = reqQty(type, next);
            }
            if (levelUp) {
                levelUp(type);
            }
            api.log(`${entry.group}: ${entry.name} leveled from ${current} to ${next}`);
        } catch (error) {
            gga.Lv0[type] = current;
            api.log(`${entry.name} level up failed: ${error.message}`);
        }
        render();
    }

    function fallbackIcon(entry) {
        const box = document.createElement('div');
        box.textContent = (entry.name || '?').slice(0, 1).toUpperCase();
        Object.assign(box.style, {
            width: '57px',
            height: '42px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 'bold',
            fontSize: '18px',
            color: '#cfe0ff',
            background: 'rgba(80, 120, 200, 0.25)',
            borderRadius: '4px',
        });
        return box;
    }

    function addTile(entry) {
        const gga = api.getGGA();
        const current = gga && Array.isArray(gga.Lv0) ? gga.Lv0[entry.type] : '-';
        const req = gga && Array.isArray(gga.ExpReq0) ? gga.ExpReq0[entry.type] : '-';

        const tile = document.createElement('div');
        // Keep a class hook so the smoke test can still find the rows.
        tile.className = 'idleon-skill-tile';
        Object.assign(tile.style, {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '2px',
            padding: '8px 4px 6px',
            borderRadius: '7px',
            border: '1px solid rgba(140, 180, 255, 0.14)',
            background: 'rgba(22, 32, 52, 0.55)',
            cursor: 'pointer',
            userSelect: 'none',
            minWidth: '0',
        });
        tile.title = `${entry.group}: ${entry.name}\nLevel ${formatNumber(current)}\nNext level needs ${formatNumber(req)} XP\nClick: +1 level   Shift+Click: +10 levels`;

        const url = iconUrl(entry.icon);
        if (url) {
            const img = document.createElement('img');
            img.src = url;
            img.alt = entry.name;
            img.draggable = false;
            Object.assign(img.style, {
                width: '57px',
                height: '42px',
                objectFit: 'contain',
                imageRendering: 'auto',
                pointerEvents: 'none',
            });
            tile.appendChild(img);
        } else {
            tile.appendChild(fallbackIcon(entry));
        }

        const name = document.createElement('div');
        name.textContent = entry.name;
        Object.assign(name.style, {
            width: '100%',
            textAlign: 'center',
            fontSize: '10px',
            lineHeight: '1.25',
            color: '#b9c8e6',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
        });

        const levelText = document.createElement('div');
        levelText.textContent = `Lv ${formatNumber(current)}`;
        Object.assign(levelText.style, {
            fontSize: '12px',
            fontWeight: 'bold',
            color: '#f2e6b8',
            letterSpacing: '0.3px',
        });

        tile.append(name, levelText);

        tile.addEventListener('mouseenter', () => {
            tile.style.background = 'rgba(70, 110, 200, 0.35)';
            tile.style.borderColor = 'rgba(150, 190, 255, 0.55)';
        });
        tile.addEventListener('mouseleave', () => {
            tile.style.background = 'rgba(22, 32, 52, 0.55)';
            tile.style.borderColor = 'rgba(140, 180, 255, 0.14)';
        });
        tile.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            level(entry, event.shiftKey ? 10 : 1);
        });

        list.appendChild(tile);
    }

    function render() {
        if (!list) {
            return;
        }
        const filter = normalize(searchInput ? searchInput.value : '');
        list.textContent = '';
        let count = 0;
        for (const entry of entries) {
            if (
                filter &&
                !normalize(entry.name).includes(filter) &&
                !normalize(entry.group).includes(filter) &&
                !String(entry.type).includes(filter)
            ) {
                continue;
            }
            addTile(entry);
            count++;
        }
        if (!count) {
            const empty = document.createElement('div');
            empty.textContent = 'No skills match that filter.';
            Object.assign(empty.style, { padding: '10px', color: '#9fb0d0' });
            list.appendChild(empty);
        }
    }

    function refresh() {
        entries = getEntries();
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
        // Stop menu keystrokes before the game sees them. Keyup is deliberately
        // left alone so a held movement key cannot stay "down" after closing.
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
        if (root || (!document.body && !document.documentElement)) {
            return;
        }

        root = document.createElement('div');
        root.id = 'idleon-mod-skill-levels';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '620px',
            height: '500px',
            maxWidth: '94vw',
            maxHeight: '90vh',
            zIndex: '2147483645',
            background: 'rgba(8, 12, 20, 0.97)',
            color: '#dfe8ff',
            font: '11px/1.5 Consolas, monospace',
            border: '1px solid rgba(140, 180, 255, 0.45)',
            borderRadius: '8px',
            display: 'none',
            flexDirection: 'column',
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.6)',
            overflow: 'hidden',
        });

        const header = document.createElement('div');
        Object.assign(header.style, {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 12px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.25)',
            color: '#8ab4ff',
            fontWeight: 'bold',
            fontSize: '13px',
            letterSpacing: '0.4px',
        });
        const headerText = document.createElement('div');
        headerText.textContent = 'Skill / Class Levels';
        const backButton = document.createElement('div');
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
        header.append(headerText, backButton);

        const searchWrap = document.createElement('div');
        Object.assign(searchWrap.style, { padding: '8px 12px', borderBottom: '1px solid rgba(140, 180, 255, 0.15)' });
        searchInput = document.createElement('input');
        searchInput.placeholder = 'Filter skills or class...';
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
            padding: '10px 12px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))',
            gap: '8px',
            alignContent: 'start',
        });

        const footer = document.createElement('div');
        footer.textContent = 'Click: +1 level   Shift+Click: +10 levels   Esc closes.';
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
            revokeIcons();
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

    api.registerOverlay('skill-levels', { hide, isVisible: () => visible });

    api.menu('Skill / Class Levels', show, 'click a skill or class: +1 level, Shift+Click: +10', { world: 'all' });
    api.command('skillmenu', show, 'open the Skill / Class Level menu', { world: 'all' });
    api.command('levels', show, 'open the Skill / Class Level menu', { world: 'all' });

    api.feature({
        name: 'Skill Level Menu',
        setup() {
            refresh();
            api.log('skill level menu ready: open via F8 menu > Skill / Class Levels');
        },
    });
})();
