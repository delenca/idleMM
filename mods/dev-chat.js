(function devChatFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] dev chat requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const ACTION_FN = '_customBlock_ArbitraryCode';
    const ACCOUNT_USES = 102;
    const COMMANDS = [
        ['a', 'Spawn babaMummy'],
        ['b', 'Spawn babayaga'],
        ['c', 'Spawn babaHour'],
        ['d', 'Spawn Crystal 0 / 1 / 2'],
        ['e', 'Spawn poopBig'],
        ['f', 'Spawn 10 random monsters'],
        ['g', 'Drop 25 Premium Gems'],
        ['h', 'Drop 50 Premium Gems'],
        ['i', 'Debug spawn'],
        ['j', 'Debug spawn'],
        ['k', 'Random debug effect'],
        ['l', 'Random debug effect'],
        ['m', 'Warp to the JungleGAME scene'],
        ['n', 'Reset a Hole value and spawn'],
        ['p', 'Reset event progress'],
        ['q', 'Reset Research daily rolls'],
    ];

    let enabled = false;
    let root = null;
    let grid = null;
    let statusLabel = null;
    let visible = false;

    function findActionHolder() {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[ACTION_FN] === 'function') {
                return holder;
            }
        }
        return null;
    }

    function resetUses() {
        const gga = api.getGGA();
        const account = gga && gga.OptionsListAccount;
        if (Array.isArray(account)) {
            account[ACCOUNT_USES] = 0;
        }
    }

    function setStatus(text, success) {
        if (statusLabel) {
            statusLabel.textContent = text;
            statusLabel.style.color = success ? '#7dffb0' : '#ffb0b0';
        }
    }

    function runCommand(letter) {
        const holder = findActionHolder();
        const gga = api.getGGA();
        if (!holder || !gga) {
            setStatus('Game helper not available yet.', false);
            return;
        }
        if (!Array.isArray(gga.DummyList)) {
            gga.DummyList = [];
        }
        gga.DummyList[1] = gga.UserInfo && gga.UserInfo[0] ? String(gga.UserInfo[0]) : 'Player';
        gga.DummyList[2] = letter;
        try {
            holder[ACTION_FN]('AddChatMessage');
            setStatus(`Ran "${letter}" - uses: ${Number(gga.OptionsListAccount && gga.OptionsListAccount[ACCOUNT_USES]) || 0}`, true);
        } catch (error) {
            setStatus(`"${letter}" failed: ${error.message}`, false);
        }
    }

    function makeButton(letter, label) {
        const button = document.createElement('div');
        Object.assign(button.style, {
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '2px',
            minHeight: '38px',
            padding: '6px 8px',
            cursor: 'pointer',
            background: 'rgba(70, 110, 190, 0.14)',
            border: '1px solid rgba(140, 180, 255, 0.22)',
            borderRadius: '6px',
            minWidth: '0',
        });
        const key = document.createElement('span');
        key.textContent = letter;
        Object.assign(key.style, { fontWeight: 'bold', color: '#ffd39b', fontSize: '12px' });
        const text = document.createElement('span');
        text.textContent = label;
        Object.assign(text.style, { color: '#9fb0d0', fontSize: '9px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
        button.append(key, text);
        button.addEventListener('mouseenter', () => {
            button.style.background = 'rgba(105, 150, 255, 0.3)';
        });
        button.addEventListener('mouseleave', () => {
            button.style.background = 'rgba(70, 110, 190, 0.14)';
        });
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            runCommand(letter);
        });
        return button;
    }

    function toggle() {
        enabled = !enabled;
        if (enabled) {
            window.__idleonModDevChat = true;
            resetUses();
            api.log('Dev Chat Commands enabled: type a single letter in chat (a-q) to run debug commands');
        } else {
            delete window.__idleonModDevChat;
            api.log('Dev Chat Commands disabled');
        }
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
        root.id = 'idleon-mod-dev-commands';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '520px',
            maxWidth: 'calc(100vw - 24px)',
            height: '440px',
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
        title.textContent = 'Dev Commands';
        Object.assign(title.style, { flex: '1', color: '#a9c8ff', fontSize: '14px', fontWeight: 'bold' });
        const back = document.createElement('span');
        back.textContent = '‹ Back';
        Object.assign(back.style, { padding: '2px 9px', color: '#9fb0d0', background: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(140, 180, 255, 0.2)', borderRadius: '5px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' });
        back.addEventListener('click', (event) => {
            event.stopPropagation();
            api.showMainMenu();
        });
        header.append(title, back);

        grid = document.createElement('div');
        Object.assign(grid.style, {
            flex: '1',
            minHeight: '0',
            overflowY: 'auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
            gridAutoRows: 'min-content',
            alignContent: 'start',
            alignItems: 'start',
            gap: '4px',
            padding: '8px',
        });
        for (const [letter, label] of COMMANDS) {
            grid.appendChild(makeButton(letter, label));
        }

        const footer = document.createElement('div');
        Object.assign(footer.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '6px 12px',
            borderTop: '1px solid rgba(140, 180, 255, 0.2)',
            background: 'rgba(8, 12, 20, 0.7)',
            fontSize: '10px',
        });
        statusLabel = document.createElement('span');
        Object.assign(statusLabel.style, { flex: '1', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#7dffb0' });
        statusLabel.textContent = 'Click a command to run it.';
        const resetButton = document.createElement('span');
        resetButton.textContent = 'Reset Uses';
        Object.assign(resetButton.style, { padding: '1px 8px', color: '#9fb0d0', background: 'rgba(255, 255, 255, 0.06)', border: '1px solid rgba(140, 180, 255, 0.22)', borderRadius: '4px', cursor: 'pointer' });
        resetButton.addEventListener('click', (event) => {
            event.stopPropagation();
            resetUses();
            setStatus('Use counter reset.', true);
        });
        footer.append(statusLabel, resetButton);

        root.append(header, grid, footer);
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
            grid = null;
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

    api.registerOverlay('dev-commands', { hide, isVisible: () => visible });
    api.command('devchat', toggle, 'enable the hidden developer chat commands', { world: 'all' });
    api.command('devcommands', show, 'open the Dev Commands page', { world: 'all' });
    api.menu('Dev Chat Commands', toggle, 'enable the hidden developer chat commands', { world: 'all' });
    api.menu('Dev Commands', show, 'run developer debug commands as buttons', { world: 'all' });
    api.feature({
        name: 'Dev Chat Commands',
        world: 'all',
        active: () => enabled,
        status() {
            return [
                `Dev Chat Commands: ${enabled ? 'ON' : 'OFF'}`,
                'Type a single letter in chat, or use the Dev Commands page',
                'Toggle via F8 menu > Dev Chat Commands',
            ];
        },
    });
})();
