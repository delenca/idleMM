(function statusMenuFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] status menu requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    let root = null;
    let content = null;
    let visible = false;
    let lastRenderKey = null;

    function block(event) {
        event.stopPropagation();
    }

    function onKeyDown(event) {
        const key = String(event.key || '').toLowerCase();
        if (key === 'f7') {
            event.stopPropagation();
            event.preventDefault();
            toggle();
            return;
        }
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

    function collectToggles() {
        const toggles = [];
        for (const feature of api.features) {
            if (!feature || !feature.menuToggle || typeof feature.toggle !== 'function') {
                continue;
            }
            let checked = false;
            try {
                checked = typeof feature.active === 'function' ? !!feature.active(api) : false;
            } catch {
                checked = false;
            }
            toggles.push({ feature, checked });
        }
        return toggles;
    }

    function renderToggles(toggles) {
        if (!content) {
            return;
        }
        for (const { feature, checked } of toggles) {
            const row = document.createElement('div');
            Object.assign(row.style, {
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 6px',
                marginBottom: '6px',
                cursor: 'pointer',
                background: 'rgba(140, 180, 255, 0.1)',
                border: '1px solid rgba(140, 180, 255, 0.22)',
                borderRadius: '4px',
            });

            const box = document.createElement('span');
            box.textContent = checked ? '☑' : '☐';
            Object.assign(box.style, { color: checked ? '#7dffb0' : '#8a98b8' });

            const label = document.createElement('span');
            label.textContent = feature.name || 'Feature';
            Object.assign(label.style, { color: '#dfe8ff' });

            row.append(box, label);
            row.addEventListener('click', (event) => {
                event.stopPropagation();
                event.preventDefault();
                try {
                    feature.toggle(api);
                } catch (error) {
                    api.log(`${feature.name || 'Feature'} toggle failed: ${error.message}`);
                }
                render();
            });
            content.appendChild(row);
        }
    }

    function currentMapSection() {
        const mapId = api.getCurrentMapId ? api.getCurrentMapId() : null;
        const lists = api.getCList ? api.getCList() : null;
        const display = lists && lists.MapDispName && mapId != null ? lists.MapDispName[mapId] : null;
        const internal = lists && lists.MapName && mapId != null ? lists.MapName[mapId] : null;
        const lines = [display != null ? `Map: ${display}` : `Map ID: ${mapId == null ? '?' : mapId}`];
        if (internal != null && String(internal) !== String(display)) {
            lines.push(`Internal: ${internal}`);
        }
        lines.push(`World: ${api.getCurrentWorld ? api.getCurrentWorld() : '?'}  ·  ID: ${mapId == null ? '?' : mapId}`);
        return { name: 'Current Map', lines };
    }

    function collectSections() {
        // The current map is always shown, even with no mods active.
        const sections = [currentMapSection()];
        for (const feature of api.features) {
            if (typeof feature.status !== 'function') {
                continue;
            }
            if (api.matchesWorld && !api.matchesWorld(feature, api.getCurrentWorld())) {
                continue;
            }
            if (typeof feature.active === 'function') {
                let active = false;
                try {
                    active = !!feature.active(api);
                } catch {
                    active = false;
                }
                if (!active) {
                    continue;
                }
            }
            const name = feature.name || 'Feature';
            try {
                const value = feature.status(api);
                const lines = Array.isArray(value) ? value : String(value == null ? '' : value).split('\n');
                sections.push({ name, lines });
            } catch (error) {
                sections.push({ name, lines: [`Status unavailable: ${error.message}`] });
            }
        }
        return sections;
    }

    function renderSections(sections, toggles) {
        if (!sections.length) {
            const empty = document.createElement('div');
            empty.textContent = toggles.length ? 'No other active mods.' : 'No active mods.';
            Object.assign(empty.style, { padding: '8px', color: '#9fb0d0' });
            content.appendChild(empty);
            return;
        }

        for (const section of sections) {
            const box = document.createElement('div');
            Object.assign(box.style, {
                marginBottom: '10px',
                padding: '8px 10px',
                background: 'rgba(100, 150, 255, 0.08)',
                border: '1px solid rgba(140, 180, 255, 0.18)',
                borderRadius: '4px',
            });

            const title = document.createElement('div');
            title.textContent = section.name;
            Object.assign(title.style, { color: '#8ab4ff', fontWeight: 'bold', marginBottom: '4px' });

            const lines = document.createElement('div');
            lines.textContent = section.lines.join('\n');
            Object.assign(lines.style, { whiteSpace: 'pre-wrap', wordBreak: 'break-word' });

            box.append(title, lines);
            content.appendChild(box);
        }
    }

    function render() {
        if (!content) {
            return;
        }
        const toggles = collectToggles();
        const sections = collectSections();
        // The F7 tick runs every second. Rebuilding the DOM only when a
        // toggle or status line actually changes avoids needless layout work.
        const key = JSON.stringify([
            toggles.map(({ feature, checked }) => [feature.name || 'Feature', checked]),
            sections,
        ]);
        if (key === lastRenderKey) {
            return;
        }
        lastRenderKey = key;
        content.textContent = '';
        renderToggles(toggles);
        renderSections(sections, toggles);
    }

    function show() {
        visible = true;
        if (root) {
            root.style.display = 'flex';
            lastRenderKey = null;
            render();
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

    function build() {
        if (root) {
            return;
        }
        root = document.createElement('div');
        root.id = 'idleon-mod-status-menu';
        Object.assign(root.style, {
            position: 'fixed',
            top: '16px',
            left: '16px',
            width: '300px',
            maxHeight: '70vh',
            zIndex: '2147483645',
            background: 'rgba(8, 12, 20, 0.95)',
            color: '#dfe8ff',
            font: '12px/1.5 Consolas, monospace',
            border: '1px solid rgba(140, 180, 255, 0.4)',
            borderRadius: '6px',
            display: 'none',
            flexDirection: 'column',
            overflowY: 'auto',
            boxShadow: '0 8px 28px rgba(0, 0, 0, 0.5)',
        });

        const header = document.createElement('div');
        header.textContent = 'IdleOn Mod Status (F7)';
        Object.assign(header.style, {
            padding: '8px 10px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.25)',
            color: '#8ab4ff',
            fontWeight: 'bold',
        });

        content = document.createElement('div');
        Object.assign(content.style, { padding: '8px 10px' });

        const footer = document.createElement('div');
        footer.textContent = 'Click ☑ to toggle  -  F7 or Esc to close';
        Object.assign(footer.style, {
            padding: '6px 10px',
            borderTop: '1px solid rgba(140, 180, 255, 0.25)',
            color: '#9fb0d0',
        });

        root.append(header, content, footer);
        (document.body || document.documentElement).appendChild(root);

        for (const type of ['mousedown', 'mouseup', 'click', 'wheel']) {
            root.addEventListener(type, block);
        }
        window.addEventListener('keydown', onKeyDown, true);

        api.onCleanup(() => {
            window.removeEventListener('keydown', onKeyDown, true);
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

    api.registerOverlay('status-menu', { hide, isVisible: () => visible });

    api.onTick(() => {
        if (visible) {
            render();
        }
    }, 1000);

    api.feature({
        name: 'Status Menu',
        setup() {
            api.log('status menu ready: F7 to open');
        },
    });
})();
