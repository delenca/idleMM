(function installModConsole() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] console requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOTKEY = 'f9';
    const MAX_LINES = 300;
    const lines = [];
    let visible = false;
    let root = null;
    let output = null;
    let input = null;

    function format(value) {
        if (typeof value === 'string') {
            return value;
        }
        if (value instanceof Error) {
            return value.stack || value.message;
        }
        try {
            const text = JSON.stringify(value);
            return text && text.length > 4000 ? `${text.slice(0, 4000)}...` : String(text);
        } catch {
            return String(value);
        }
    }

    function isIgnorableGameLog(text) {
        const value = String(text || '');
        return (
            /PERMISSION_DENIED/i.test(value) ||
            /permission[-_ ]denied/i.test(value) ||
            /missing or insufficient permissions/i.test(value)
        );
    }

    function render() {
        if (output) {
            output.textContent = lines.join('\n');
            output.scrollTop = output.scrollHeight;
        }
    }

    function append(text) {
        lines.push(String(text));
        if (lines.length > MAX_LINES) {
            lines.shift();
        }
        render();
    }

    function refocus() {
        setTimeout(() => {
            if (visible) {
                input?.focus?.();
            }
        }, 0);
    }

    function show() {
        visible = true;
        if (root) {
            root.style.display = 'flex';
            refocus();
        }
    }

    function hide() {
        visible = false;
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

    function blockFromGame(event) {
        event.stopPropagation?.();
    }

    function stop(event) {
        event.stopPropagation?.();
        event.preventDefault?.();
    }

    function onKeyDown(event) {
        const key = String(event.key || '').toLowerCase();
        if (key === HOTKEY) {
            stop(event);
            toggle();
            return;
        }
        if (!visible) {
            return;
        }
        blockFromGame(event);
        if (event.target === input) {
            if (key === 'enter') {
                event.preventDefault?.();
                const value = input.value;
                input.value = '';
                append(`> ${value}`);
                api.runCommand(value);
            } else if (key === 'escape') {
                event.preventDefault?.();
                hide();
            }
            return;
        }
        event.preventDefault?.();
    }

    function buildUi() {
        if (root) {
            return;
        }

        root = document.createElement('div');
        root.id = 'idleon-mod-console';
        Object.assign(root.style, {
            position: 'fixed',
            left: '16px',
            bottom: '16px',
            width: '480px',
            height: '260px',
            zIndex: '2147483646',
            background: 'rgba(8, 12, 20, 0.94)',
            color: '#dfe8ff',
            font: '12px/1.45 Consolas, monospace',
            border: '1px solid rgba(140, 180, 255, 0.4)',
            borderRadius: '6px',
            display: visible ? 'flex' : 'none',
            flexDirection: 'column',
            boxShadow: '0 8px 28px rgba(0, 0, 0, 0.5)',
        });

        const header = document.createElement('div');
        Object.assign(header.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '6px 10px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.25)',
            color: '#8ab4ff',
            fontWeight: 'bold',
        });
        const headerText = document.createElement('div');
        headerText.textContent = 'IdleOn Console (F9)';
        Object.assign(headerText.style, { flex: '1', minWidth: '0' });
        const closeButton = document.createElement('span');
        closeButton.textContent = 'Close';
        closeButton.title = 'Close console (F9)';
        Object.assign(closeButton.style, {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2px 9px',
            color: '#9fb0d0',
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(140, 180, 255, 0.2)',
            borderRadius: '5px',
            fontSize: '10px',
            lineHeight: '1.4',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
        });
        closeButton.addEventListener('click', (event) => {
            stop(event);
            hide();
        });
        header.append(headerText, closeButton);

        output = document.createElement('div');
        Object.assign(output.style, {
            flex: '1',
            overflowY: 'auto',
            padding: '6px 10px',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
        });

        const form = document.createElement('div');
        Object.assign(form.style, { display: 'flex', borderTop: '1px solid rgba(140, 180, 255, 0.25)' });
        const prompt = document.createElement('span');
        prompt.textContent = '> ';
        input = document.createElement('input');
        input.placeholder = 'help';
        Object.assign(input.style, {
            flex: '1',
            background: 'transparent',
            color: '#dfe8ff',
            border: '0',
            outline: 'none',
            font: 'inherit',
            padding: '6px 4px',
        });
        form.append(prompt, input);
        root.append(header, output, form);
        (document.body || document.documentElement).appendChild(root);

        for (const type of ['mousedown', 'mouseup', 'click']) {
            root.addEventListener(type, blockFromGame);
        }
        root.addEventListener('wheel', stop);
        root.addEventListener('mousedown', refocus);
        input.addEventListener('blur', () => {
            if (visible) {
                refocus();
            }
        });
        render();
        if (visible) {
            input.focus?.();
        }
    }

    window.addEventListener('keydown', onKeyDown, true);

    function buildWhenReady() {
        if (document.body || document.documentElement) {
            buildUi();
            return;
        }
        const timer = setInterval(() => {
            if (document.body || document.documentElement) {
                clearInterval(timer);
                buildUi();
            }
        }, 50);
        api.onCleanup(() => clearInterval(timer));
    }
    buildWhenReady();

    api.onCleanup(() => {
        window.removeEventListener('keydown', onKeyDown, true);
        root?.remove();
    });

    api.onLog((text) => append(text));

    const nativeConsole = { log: console.log, warn: console.warn, error: console.error };
    for (const level of ['log', 'warn', 'error']) {
        console[level] = function patchedConsole(...args) {
            const text = args.map(format).join(' ');
            if (!text.startsWith('[idleon-mod]') && !isIgnorableGameLog(text)) {
                append(`[${level}] ${text}`);
            }
            return nativeConsole[level].apply(console, args);
        };
    }
    api.onCleanup(() => {
        for (const level of ['log', 'warn', 'error']) {
            console[level] = nativeConsole[level];
        }
    });

    api.command('help', () => {
        append(`Commands (${api.getCurrentWorld ? api.getCurrentWorld() : 'all worlds'}):`);
        const commands = api.getVisibleCommands ? api.getVisibleCommands() : api.getCommands();
        for (const [name, entry] of commands) {
            append(`  ${name} - ${entry.description || ''}`);
        }
    }, 'list available commands');

    api.command('clear', () => {
        lines.length = 0;
        render();
    }, 'clear the console');

    api.command('eval', (expression) => {
        if (!expression) {
            append('Usage: eval <javascript expression>');
            return;
        }
        let value;
        try {
            value = new Function(`return (${expression})`)();
        } catch {
            value = new Function(expression)();
        }
        api.log('eval =>', format(value));
    }, 'evaluate JavaScript in the game context');

    api.command('features', () => {
        api.log('features:', api.features.map((feature) => feature.name || '(unnamed)').join(', ') || '(none)');
    }, 'list loaded mod features');

    api.command('globals', () => {
        api.log('game keys:', Object.keys(api.getGame() || {}).slice(0, 120).join(', '));
    }, 'list Haxe namespace keys');

    api.command('gga', () => {
        api.log('gga keys:', Object.keys(api.getGGA() || {}).slice(0, 120).join(', '));
    }, 'list game attribute keys');

    api.command('close', hide, 'hide the console');

    append('IdleOn console ready. Type help, or press F9 to hide.');
})();
