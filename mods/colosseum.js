(function colosseumFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] colosseum editor requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const GROUP = 'Global/Colosseum';
    const STORE_KEY = 'idleon-mod-colosseum-waves';
    const PICKER_LIMIT = 200;

    let enabled = false;
    let overrides = loadOverrides();
    const originals = new Map();

    let root = null;
    let waveList = null;
    let entryList = null;
    let pickerList = null;
    let pickerSearch = null;
    let footerLabel = null;
    let selectedColosseum = 0;
    let selectedWave = 0;
    let visible = false;

    function loadOverrides() {
        try {
            const raw = window.localStorage.getItem(STORE_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            return {};
        }
    }

    function saveOverrides() {
        try {
            window.localStorage.setItem(STORE_KEY, JSON.stringify(overrides));
        } catch {
            // Ignore storage failures.
        }
    }

    function getWaves() {
        const lists = api.getCList();
        const waves = lists && lists.ColosseumWaves;
        return Array.isArray(waves) ? waves : null;
    }

    function getMonsterDefs() {
        const defs = api.getMonsterDefs ? api.getMonsterDefs() : null;
        return defs || null;
    }

    function monsterName(type) {
        const defs = getMonsterDefs();
        const def = defs && defs[type] && defs[type].h;
        return def && def.Name ? String(def.Name).replace(/_/g, ' ') : String(type);
    }

    function keyFor(colosseum, wave) {
        return `${colosseum}:${wave}`;
    }

    function originalEntries(colosseum, wave) {
        const waves = getWaves();
        const rows = waves && waves[colosseum] && waves[colosseum][wave];
        return Array.isArray(rows) ? rows : [];
    }

    function entriesFor(colosseum, wave) {
        const custom = overrides[keyFor(colosseum, wave)];
        if (Array.isArray(custom)) {
            return custom.map((entry) => ({ type: String(entry[0]), count: Math.max(0, Number(entry[1]) || 0) }));
        }
        const result = [];
        for (const row of originalEntries(colosseum, wave)) {
            if (!Array.isArray(row) || row[0] == null || String(row[0]) === 'Null') {
                continue;
            }
            const type = String(row[0]);
            const count = Math.max(0, Number(row[1]) || 0);
            const existing = result.find((entry) => entry.type === type);
            if (existing) {
                existing.count += count;
            } else {
                result.push({ type, count });
            }
        }
        return result;
    }

    function setEntries(colosseum, wave, entries) {
        const filtered = entries.filter((entry) => entry.count > 0);
        if (!filtered.length) {
            delete overrides[keyFor(colosseum, wave)];
        } else {
            overrides[keyFor(colosseum, wave)] = filtered.map((entry) => [entry.type, Math.round(entry.count)]);
        }
        saveOverrides();
        applyOverrides();
        renderEditor();
    }

    function applyOverrides() {
        const waves = getWaves();
        if (!waves) {
            return;
        }
        for (const key of Object.keys(overrides)) {
            const [colosseum, wave] = key.split(':').map(Number);
            const rows = waves[colosseum] && waves[colosseum][wave];
            if (!Array.isArray(rows)) {
                continue;
            }
            if (!originals.has(key)) {
                originals.set(key, rows.map((row) => (Array.isArray(row) ? row.slice() : row)));
            }
            const base = originals.get(key).find((row) => Array.isArray(row) && String(row[0]) !== 'Null') || [];
            const node = Number(base[2]) || 0;
            const x = Number(base[3]) || 300;
            const custom = overrides[key];
            rows.length = 0;
            for (const entry of custom) {
                rows.push([String(entry[0]), Math.max(1, Math.round(Number(entry[1]) || 1)), node, x]);
            }
        }
    }

    function restoreOverrides() {
        const waves = getWaves();
        if (waves) {
            for (const [key, saved] of originals) {
                const [colosseum, wave] = key.split(':').map(Number);
                const rows = waves[colosseum] && waves[colosseum][wave];
                if (!Array.isArray(rows)) {
                    continue;
                }
                rows.length = 0;
                for (const row of saved) {
                    rows.push(row);
                }
            }
        }
        originals.clear();
    }

    function setFooter(text) {
        if (footerLabel) {
            footerLabel.textContent = text;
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
            padding: '1px 7px',
            color: '#9fb0d0',
            background: 'rgba(255, 255, 255, 0.06)',
            border: '1px solid rgba(140, 180, 255, 0.22)',
            borderRadius: '4px',
            fontSize: '10px',
            fontWeight: 'bold',
            lineHeight: '1.4',
            cursor: 'pointer',
            userSelect: 'none',
            flexShrink: '0',
        });
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            onClick();
        });
        return button;
    }

    function renderWaves() {
        if (!waveList) {
            return;
        }
        const waves = getWaves();
        waveList.textContent = '';
        const colosseums = waves ? waves.length : 0;
        if (!colosseums) {
            return;
        }
        selectedColosseum = Math.max(0, Math.min(colosseums - 1, selectedColosseum));
        const colosseumRow = document.createElement('div');
        Object.assign(colosseumRow.style, { display: 'flex', alignItems: 'center', gap: '4px', padding: '2px 4px 6px' });
        colosseumRow.append(makeButton('‹', 'Previous colosseum', () => {
            selectedColosseum = (selectedColosseum - 1 + colosseums) % colosseums;
            selectedWave = 0;
            renderEditor();
        }));
        const colosseumLabel = document.createElement('span');
        colosseumLabel.textContent = `Colosseum ${selectedColosseum + 1} / ${colosseums}`;
        Object.assign(colosseumLabel.style, { flex: '1', textAlign: 'center', fontWeight: 'bold', color: '#a9c8ff', fontSize: '11px' });
        colosseumRow.append(colosseumLabel, makeButton('›', 'Next colosseum', () => {
            selectedColosseum = (selectedColosseum + 1) % colosseums;
            selectedWave = 0;
            renderEditor();
        }));
        waveList.appendChild(colosseumRow);

        const waveCount = waves[selectedColosseum] ? waves[selectedColosseum].length : 0;
        selectedWave = Math.max(0, Math.min(Math.max(0, waveCount - 1), selectedWave));
        const grid = document.createElement('div');
        Object.assign(grid.style, { display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '3px' });
        for (let wave = 0; wave < waveCount; wave++) {
            const custom = Array.isArray(overrides[keyFor(selectedColosseum, wave)]);
            const selected = wave === selectedWave;
            const button = document.createElement('span');
            button.textContent = String(wave + 1);
            Object.assign(button.style, {
                textAlign: 'center',
                padding: '2px 0',
                cursor: 'pointer',
                fontSize: '9px',
                borderRadius: '3px',
                color: selected ? '#08131f' : custom ? '#ffd39b' : '#9fb0d0',
                background: selected ? '#7dffb0' : custom ? 'rgba(255, 200, 105, 0.15)' : 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(140, 180, 255, 0.2)',
            });
            button.title = `Wave ${wave + 1}${custom ? ' (customized)' : ''}`;
            button.addEventListener('click', (event) => {
                event.stopPropagation();
                selectedWave = wave;
                renderEditor();
            });
            grid.appendChild(button);
        }
        waveList.appendChild(grid);
    }

    function renderEntries() {
        if (!entryList) {
            return;
        }
        entryList.textContent = '';
        const entries = entriesFor(selectedColosseum, selectedWave);
        const header = document.createElement('div');
        Object.assign(header.style, { display: 'flex', alignItems: 'center', gap: '6px', padding: '3px 4px' });
        const title = document.createElement('span');
        title.textContent = `Wave ${selectedWave + 1} spawns`;
        Object.assign(title.style, { flex: '1', fontWeight: 'bold', color: '#8ab4ff', fontSize: '11px' });
        header.append(title, makeButton('Clear', 'Remove every spawn in this wave', () => setEntries(selectedColosseum, selectedWave, [])));
        entryList.appendChild(header);
        if (!entries.length) {
            const empty = document.createElement('div');
            empty.textContent = 'No spawns in this wave.';
            Object.assign(empty.style, { padding: '6px 4px', color: '#9fb0d0', fontSize: '10px' });
            entryList.appendChild(empty);
        }
        for (const entry of entries) {
            const row = document.createElement('div');
            Object.assign(row.style, { display: 'flex', alignItems: 'center', gap: '6px', padding: '3px 4px', borderBottom: '1px solid rgba(140, 180, 255, 0.07)' });
            const icon = api.makeItemIcon(entry.type, 18);
            if (icon) {
                row.appendChild(icon);
            }
            const name = document.createElement('span');
            name.textContent = monsterName(entry.type);
            name.title = entry.type;
            Object.assign(name.style, { flex: '1', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '10px' });
            const count = document.createElement('span');
            count.textContent = String(entry.count);
            Object.assign(count.style, { flexShrink: '0', color: '#ffd39b', fontSize: '10px', minWidth: '18px', textAlign: 'right' });
            row.append(
                name,
                makeButton('−', 'One less', () => setEntries(selectedColosseum, selectedWave, entries.map((other) => (other.type === entry.type ? { ...other, count: other.count - 1 } : other)))),
                count,
                makeButton('+', 'One more', () => setEntries(selectedColosseum, selectedWave, entries.map((other) => (other.type === entry.type ? { ...other, count: other.count + 1 } : other)))),
                makeButton('×', 'Remove this enemy', () => setEntries(selectedColosseum, selectedWave, entries.filter((other) => other.type !== entry.type))),
            );
            entryList.appendChild(row);
        }
    }

    function renderPicker() {
        if (!pickerList) {
            return;
        }
        const defs = getMonsterDefs();
        pickerList.textContent = '';
        if (!defs) {
            return;
        }
        const filter = String(pickerSearch && pickerSearch.value ? pickerSearch.value : '').toLowerCase().replace(/[\s_]+/g, '');
        const entries = entriesFor(selectedColosseum, selectedWave);
        let shown = 0;
        for (const type of Object.keys(defs)) {
            const def = defs[type] && defs[type].h;
            if (!def) {
                continue;
            }
            const name = String(def.Name || type);
            if (filter && !name.toLowerCase().replace(/[\s_]+/g, '').includes(filter) && !type.toLowerCase().includes(filter)) {
                continue;
            }
            const row = document.createElement('div');
            Object.assign(row.style, { display: 'flex', alignItems: 'center', gap: '6px', padding: '2px 4px', cursor: 'pointer', borderBottom: '1px solid rgba(140, 180, 255, 0.06)' });
            const icon = api.makeItemIcon(type, 16);
            if (icon) {
                row.appendChild(icon);
            }
            const label = document.createElement('span');
            label.textContent = name.replace(/_/g, ' ');
            Object.assign(label.style, { flex: '1', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '10px' });
            const existing = entries.find((entry) => entry.type === type);
            const add = document.createElement('span');
            add.textContent = existing ? `+1 (${existing.count})` : '+1';
            Object.assign(add.style, { flexShrink: '0', color: '#7dffb0', fontSize: '9px' });
            row.append(label, add);
            row.addEventListener('mouseenter', () => {
                row.style.background = 'rgba(105, 150, 255, 0.16)';
            });
            row.addEventListener('mouseleave', () => {
                row.style.background = 'transparent';
            });
            row.addEventListener('click', (event) => {
                event.stopPropagation();
                if (existing) {
                    setEntries(selectedColosseum, selectedWave, entries.map((entry) => (entry.type === type ? { ...entry, count: entry.count + 1 } : entry)));
                } else {
                    setEntries(selectedColosseum, selectedWave, [...entries, { type, count: 1 }]);
                }
            });
            pickerList.appendChild(row);
            if (++shown >= PICKER_LIMIT) {
                break;
            }
        }
    }

    function renderEditor() {
        renderWaves();
        renderEntries();
        renderPicker();
        setFooter(`Editing Colosseum ${selectedColosseum + 1}, wave ${selectedWave + 1}. Changes are saved automatically.`);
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
            renderEditor();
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
            width: '100%',
            boxSizing: 'border-box',
            background: 'rgba(8, 14, 26, 0.85)',
            color: '#dfe8ff',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '5px',
            outline: 'none',
            font: 'inherit',
            padding: '4px 8px',
        });
        for (const type of ['click', 'mousedown', 'mouseup', 'keydown', 'wheel', 'input', 'change']) {
            input.addEventListener(type, (event) => event.stopPropagation());
        }
    }

    function section(titleText) {
        const box = document.createElement('div');
        Object.assign(box.style, {
            display: 'flex',
            flexDirection: 'column',
            minHeight: '0',
            border: '1px solid rgba(140, 180, 255, 0.18)',
            borderRadius: '6px',
            overflow: 'hidden',
            background: 'rgba(10, 16, 28, 0.55)',
        });
        const heading = document.createElement('div');
        heading.textContent = titleText;
        Object.assign(heading.style, {
            padding: '4px 8px',
            color: '#8aa9ee',
            fontSize: '9px',
            fontWeight: 'bold',
            letterSpacing: '1px',
            background: 'rgba(60, 100, 175, 0.14)',
            borderBottom: '1px solid rgba(140, 180, 255, 0.14)',
        });
        box.appendChild(heading);
        return box;
    }

    function build() {
        if (root || (!document.body && !document.documentElement)) {
            return;
        }
        root = document.createElement('div');
        root.id = 'idleon-mod-colosseum';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '720px',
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
        title.textContent = 'Colosseum Wave Editor';
        Object.assign(title.style, { flex: '1', color: '#a9c8ff', fontSize: '14px', fontWeight: 'bold' });
        header.append(title, makeButton('‹ Back', 'Back to the mod menu', () => api.showMainMenu()));

        const body = document.createElement('div');
        Object.assign(body.style, { flex: '1', minHeight: '0', display: 'flex', gap: '8px', padding: '8px' });

        const waveBox = section('COLOSSEUM / WAVE');
        Object.assign(waveBox.style, { width: '170px', flexShrink: '0' });
        waveList = document.createElement('div');
        Object.assign(waveList.style, { padding: '4px', overflowY: 'auto' });
        waveBox.appendChild(waveList);

        const entryBox = section('WAVE SPAWNS');
        Object.assign(entryBox.style, { flex: '1', minWidth: '0' });
        entryList = document.createElement('div');
        Object.assign(entryList.style, { flex: '1', overflowY: 'auto', padding: '2px 4px' });
        entryBox.appendChild(entryList);

        const pickerBox = section('ADD ENEMY');
        Object.assign(pickerBox.style, { width: '230px', flexShrink: '0' });
        const pickerControls = document.createElement('div');
        Object.assign(pickerControls.style, { padding: '4px' });
        pickerSearch = document.createElement('input');
        pickerSearch.placeholder = 'Search enemies…';
        styleInput(pickerSearch);
        pickerSearch.addEventListener('input', renderPicker);
        pickerControls.appendChild(pickerSearch);
        pickerList = document.createElement('div');
        Object.assign(pickerList.style, { flex: '1', overflowY: 'auto', padding: '0 4px 4px' });
        pickerBox.append(pickerControls, pickerList);

        body.append(waveBox, entryBox, pickerBox);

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
        footerLabel = document.createElement('span');
        Object.assign(footerLabel.style, { flex: '1', minWidth: '0', color: '#7dffb0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
        footer.append(footerLabel);

        root.append(header, body, footer);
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
            waveList = null;
            entryList = null;
            pickerList = null;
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

    api.registerOverlay('colosseum', { hide, isVisible: () => visible });

    api.menu('Colosseum Wave Editor', show, 'choose which enemies each colosseum wave spawns', { world: GROUP });
    api.command('colosseum', show, 'open the Colosseum Wave Editor', { world: GROUP });
    api.command('colowaves', show, 'open the Colosseum Wave Editor', { world: GROUP });
    api.menu('Colosseum Custom Waves', () => {
        enabled = !enabled;
        if (enabled) {
            applyOverrides();
            api.log('Colosseum Custom Waves enabled: saved waves replace the normal spawns');
        } else {
            restoreOverrides();
            api.log('Colosseum Custom Waves disabled: normal spawns restored');
        }
    }, 'apply the customized wave spawns', { world: GROUP });
    api.feature({
        name: 'Colosseum Custom Waves',
        world: GROUP,
        active: () => enabled,
        status() {
            const count = Object.keys(overrides).length;
            return [
                `Colosseum Custom Waves: ${enabled ? 'ON' : 'OFF'}`,
                `${count} customized wave${count === 1 ? '' : 's'}`,
                'Edit waves via F8 menu > Colosseum Wave Editor',
            ];
        },
    });

    api.onTick(() => {
        if (enabled) {
            applyOverrides();
        }
    }, 2000);

    api.onCleanup(() => {
        enabled = false;
        restoreOverrides();
    });
})();
