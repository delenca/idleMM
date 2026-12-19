(function achievementsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] achievements require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const GRANT_FN = '_customBlock_Reg_ach_add_status';
    const RENDER_LIMIT = 1000;

    let root = null;
    let list = null;
    let grid = null;
    let searchInput = null;
    let countLabel = null;
    let statusLabel = null;
    let visible = false;

    function normalize(value) {
        return String(value == null ? '' : value).toLowerCase().replace(/[\s_]+/g, '');
    }

    function getDefinitions() {
        const lists = api.getCList();
        const definitions = lists && lists.RegAchieves;
        return Array.isArray(definitions) ? definitions : null;
    }

    function getProgress() {
        const gga = api.getGGA();
        const progress = gga && gga.AchieveReg;
        return Array.isArray(progress) ? progress : null;
    }

    function findGrantHolder() {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[GRANT_FN] === 'function') {
                return holder;
            }
        }
        return null;
    }

    function setStatus(text, success) {
        if (!statusLabel) {
            return;
        }
        statusLabel.textContent = text;
        statusLabel.style.color = success ? '#7dffb0' : '#ffb0b0';
    }

    function grant(index, amount) {
        const holder = findGrantHolder();
        if (!holder) {
            setStatus('Achievement helper not available yet.', false);
            return false;
        }
        const progress = getProgress();
        const definitions = getDefinitions();
        if (progress && Number(progress[index]) === -1) {
            setStatus(`Achievement ${index} is already complete.`, true);
            return false;
        }
        const requirement = definitions && definitions[index] ? Number(definitions[index][1]) || 1 : 1;
        const value = Number(amount) > 0 ? Number(amount) : requirement;
        try {
            holder[GRANT_FN](index, value);
            setStatus(`Granted achievement ${index} (+${value}).`, true);
            return true;
        } catch (error) {
            setStatus(`Achievement ${index} failed: ${error.message}`, false);
            return false;
        }
    }

    function achieveIcon(index) {
        // The game draws TaskAch<letter><n>.png, 70 achievements per letter.
        const gga = api.getGGA();
        const number2Letter = gga && gga.Number2Letter;
        const page = Math.floor(index / 70);
        const letter = number2Letter && number2Letter[page + 27] != null ? String(number2Letter[page + 27]) : 'a';
        const number = index - 70 * page + 1;
        return `TaskAch${letter}${number}`;
    }

    function addTile(index, definition, progressValue) {
        const complete = Number(progressValue) === -1;
        const requirement = Number(definition && definition[1]) || 1;
        const tile = document.createElement('div');
        const baseBackground = complete ? 'rgba(80, 220, 150, 0.22)' : 'rgba(70, 110, 190, 0.14)';
        Object.assign(tile.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 8px',
            borderRadius: '6px',
            background: baseBackground,
            border: `1px solid ${complete ? 'rgba(125, 255, 176, 0.55)' : 'rgba(140, 180, 255, 0.22)'}`,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            cursor: complete ? 'default' : 'pointer',
        });
        const icon = api.makeItemIcon(achieveIcon(index), 24);
        const textBox = document.createElement('div');
        Object.assign(textBox.style, { display: 'flex', flexDirection: 'column', minWidth: '0', flex: '1' });
        const name = document.createElement('span');
        name.textContent = String(definition && definition[0] ? definition[0] : `Achievement ${index}`).replace(/_/g, ' ');
        Object.assign(name.style, { overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 'bold', color: complete ? '#c9ffe1' : '#e4ebff', fontSize: '10px' });
        const description = String(definition && definition[2] ? definition[2] : '').replace(/_/g, ' ');
        tile.title = description || name.textContent;
        const meta = document.createElement('span');
        meta.textContent = complete ? 'complete ✓' : `${Math.max(0, Number(progressValue) || 0)} / ${requirement} - click to grant`;
        Object.assign(meta.style, { color: complete ? '#7dffb0' : '#9fb0d0', fontSize: '9px', overflow: 'hidden', textOverflow: 'ellipsis' });
        textBox.append(name, meta);
        if (icon) {
            tile.append(icon, textBox);
        } else {
            tile.append(textBox);
        }
        if (!complete) {
            tile.addEventListener('mouseenter', () => {
                tile.style.background = 'rgba(105, 150, 255, 0.3)';
            });
            tile.addEventListener('mouseleave', () => {
                tile.style.background = baseBackground;
            });
            tile.addEventListener('click', (event) => {
                event.stopPropagation();
                event.preventDefault();
                grant(index, requirement);
                render();
            });
        }
        grid.appendChild(tile);
    }

    function render() {
        if (!list) {
            return;
        }
        const definitions = getDefinitions();
        const progress = getProgress();
        if (!definitions || !progress) {
            list.textContent = '';
            const empty = document.createElement('div');
            empty.textContent = 'Achievement data is not available yet.';
            Object.assign(empty.style, { padding: '22px 14px', color: '#9fb0d0', textAlign: 'center' });
            list.appendChild(empty);
            return;
        }
        const filter = normalize(searchInput ? searchInput.value : '');
        const scrollTop = Number(list.scrollTop) || 0;
        list.textContent = '';
        grid = document.createElement('div');
        Object.assign(grid.style, {
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
            gap: '4px',
            padding: '6px 8px',
        });
        let count = 0;
        let done = 0;
        for (let index = 0; index < definitions.length; index += 1) {
            const definition = definitions[index];
            if (!Array.isArray(definition)) {
                continue;
            }
            if (Number(progress[index]) === -1) {
                done++;
            }
            if (filter && !normalize(definition[0]).includes(filter) && !normalize(definition[2]).includes(filter)) {
                continue;
            }
            addTile(index, definition, progress[index]);
            if (++count >= RENDER_LIMIT) {
                break;
            }
        }
        if (!count) {
            const empty = document.createElement('div');
            empty.textContent = 'No achievements match that filter.';
            Object.assign(empty.style, { padding: '22px 14px', color: '#9fb0d0', textAlign: 'center' });
            list.appendChild(empty);
        } else {
            list.appendChild(grid);
        }
        list.scrollTop = scrollTop;
        if (countLabel) {
            countLabel.textContent = `${done} / ${definitions.length} complete · showing ${count}`;
        }
    }

    function grantAll() {
        const definitions = getDefinitions();
        const progress = getProgress();
        if (!definitions || !progress) {
            setStatus('Achievement data is not available yet.', false);
            return;
        }
        let granted = 0;
        for (let index = 0; index < definitions.length; index += 1) {
            if (Number(progress[index]) !== -1 && grant(index, Number(definitions[index] && definitions[index][1]) || 1)) {
                granted++;
            }
        }
        setStatus(`Granted ${granted} achievements.`, true);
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
            render();
            if (searchInput && searchInput.focus) {
                searchInput.focus();
            }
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
            input.addEventListener(type, (event) => event.stopPropagation());
        }
    }

    function makeButton(label, title, onClick) {
        const button = document.createElement('span');
        button.textContent = label;
        button.title = title;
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
        root.id = 'idleon-mod-achievements';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '640px',
            maxWidth: 'calc(100vw - 24px)',
            height: '520px',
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
            boxShadow: '0 18px 60px rgba(0, 0, 0, 0.7)',
        });

        const header = document.createElement('div');
        Object.assign(header.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '10px 12px',
            background: 'linear-gradient(135deg, rgba(60, 100, 175, 0.35), rgba(12, 20, 36, 0.1))',
            borderBottom: '1px solid rgba(140, 180, 255, 0.22)',
        });
        const title = document.createElement('div');
        title.textContent = 'Achievements';
        Object.assign(title.style, { flex: '1', color: '#a9c8ff', fontSize: '14px', fontWeight: 'bold' });
        header.append(title, makeButton('Grant All', 'Grant every incomplete achievement', grantAll), makeButton('‹ Back', 'Back to the mod menu', () => api.showMainMenu()));

        const controls = document.createElement('div');
        Object.assign(controls.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 12px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.15)',
        });
        searchInput = document.createElement('input');
        searchInput.placeholder = 'Search achievements…';
        styleInput(searchInput);
        Object.assign(searchInput.style, { flex: '1', width: '100%' });
        searchInput.addEventListener('input', () => {
            if (list) {
                list.scrollTop = 0;
            }
            render();
        });
        controls.append(searchInput);

        list = document.createElement('div');
        Object.assign(list.style, { flex: '1', minHeight: '0', overflowY: 'auto', scrollbarWidth: 'thin' });

        const footer = document.createElement('div');
        Object.assign(footer.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '6px 12px',
            borderTop: '1px solid rgba(140, 180, 255, 0.2)',
            background: 'rgba(8, 12, 20, 0.7)',
            fontSize: '9px',
        });
        statusLabel = document.createElement('span');
        Object.assign(statusLabel.style, { flex: '1', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#7dffb0' });
        statusLabel.textContent = 'Click an achievement to grant it.';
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

    api.registerOverlay('achievements', { hide, isVisible: () => visible });

    api.menu('Achievements', show, 'browse and grant achievements', { world: 'all' });
    api.command('achievements', show, 'open the Achievement browser', { world: 'all' });
    api.command('grantach', (args) => {
        const index = Number(String(args || '').trim().split(/\s+/)[0]);
        if (!Number.isFinite(index) || index < 0) {
            api.log('Usage: grantach <index> [amount]');
            return;
        }
        grant(Math.floor(index), 0);
    }, 'grant an achievement by index', { world: 'all' });

    api.feature({
        name: 'Achievements',
        world: 'all',
        setup() {
            api.log('Achievement browser ready: F8 menu > Achievements');
        },
    });
})();
