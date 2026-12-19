(function companionsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] companions require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const GROUP = 'Global/Companions';
    const BONUS_KEY = 'idleon-mod-companion-bonus';
    const RENDER_LIMIT = 400;

    let bonusValue = readStoredBonus();
    let root = null;
    let list = null;
    let searchInput = null;
    let statusLabel = null;
    let visible = false;
    const snapshots = new Map();

    function readStoredBonus() {
        try {
            const stored = Number(window.localStorage.getItem(BONUS_KEY));
            if (Number.isFinite(stored) && stored > 0) {
                return stored;
            }
        } catch {
            // localStorage unavailable; keep the default.
        }
        return 100;
    }

    function setBonusValue(value) {
        const number = Number(value);
        if (!Number.isFinite(number) || number <= 0) {
            return bonusValue;
        }
        bonusValue = Math.round(number * 100) / 100;
        try {
            window.localStorage.setItem(BONUS_KEY, String(bonusValue));
        } catch {
            // Ignore storage failures.
        }
        return bonusValue;
    }

    function getCompanionDb() {
        const lists = api.getCList();
        const db = lists && lists.CompanionDB;
        return Array.isArray(db) ? db : null;
    }

    function getState() {
        const gga = api.getGGA();
        const dnsm = gga && gga.DNSM && gga.DNSM.h;
        const levels = dnsm && dnsm.CompanionLVz && dnsm.CompanionLVz.h;
        const bonuses = dnsm && dnsm.CompanionBon && dnsm.CompanionBon.h;
        return levels && bonuses ? { levels, bonuses } : null;
    }

    function companionName(id) {
        const defs = api.getMonsterDefs ? api.getMonsterDefs() : null;
        const def = defs && defs[id] && defs[id].h;
        return def && def.Name ? String(def.Name).replace(/_/g, ' ') : String(id);
    }

    function setStatus(text) {
        if (statusLabel) {
            statusLabel.textContent = text;
        }
    }

    function applyCompanion(index) {
        const state = getState();
        if (!state) {
            setStatus('Companion data is not available yet.');
            return;
        }
        if (!snapshots.has(index)) {
            snapshots.set(index, {
                level: state.levels[index],
                bonus: state.bonuses[index],
            });
        }
        state.levels[index] = 1;
        state.bonuses[index] = bonusValue;
        setStatus(`Companion ${index} active with bonus ${bonusValue}`);
        render();
    }

    function resetCompanion(index) {
        const state = getState();
        const snapshot = snapshots.get(index);
        if (!state || !snapshot) {
            return;
        }
        if (snapshot.level === undefined) {
            delete state.levels[index];
        } else {
            state.levels[index] = snapshot.level;
        }
        if (snapshot.bonus === undefined) {
            delete state.bonuses[index];
        } else {
            state.bonuses[index] = snapshot.bonus;
        }
        snapshots.delete(index);
        setStatus(`Companion ${index} reset`);
        render();
    }

    function normalize(value) {
        return String(value == null ? '' : value).toLowerCase().replace(/[\s_]+/g, '');
    }

    function addRow(index, id, description) {
        const state = getState();
        const level = state ? Number(state.levels[index]) || 0 : 0;
        const bonus = state ? Number(state.bonuses[index]) || 0 : 0;
        const applied = snapshots.has(index);
        const row = document.createElement('div');
        Object.assign(row.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '4px 10px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.07)',
            cursor: 'pointer',
            background: applied ? 'rgba(80, 220, 150, 0.1)' : 'transparent',
        });
        const icon = api.makeItemIcon(id, 18);
        if (icon) {
            row.appendChild(icon);
        }
        const textBox = document.createElement('div');
        Object.assign(textBox.style, { display: 'flex', flexDirection: 'column', minWidth: '0', flex: '1' });
        const name = document.createElement('span');
        name.textContent = `${index}. ${companionName(id)}`;
        Object.assign(name.style, { fontWeight: 'bold', fontSize: '10px', color: applied ? '#c9ffe1' : '#e4ebff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
        const meta = document.createElement('span');
        meta.textContent = `lv ${level} · bonus ${bonus}${description ? ` · ${description}` : ''}`;
        Object.assign(meta.style, { color: '#9fb0d0', fontSize: '9px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
        textBox.append(name, meta);
        const action = document.createElement('span');
        action.textContent = applied ? 'Reset' : 'Pick';
        Object.assign(action.style, {
            flexShrink: '0',
            padding: '0 7px',
            color: applied ? '#7dffb0' : '#9fb0d0',
            background: 'rgba(255, 255, 255, 0.06)',
            border: '1px solid rgba(140, 180, 255, 0.22)',
            borderRadius: '4px',
            fontSize: '9px',
            fontWeight: 'bold',
        });
        row.append(textBox, action);
        row.addEventListener('mouseenter', () => {
            if (!applied) {
                row.style.background = 'rgba(105, 150, 255, 0.16)';
            }
        });
        row.addEventListener('mouseleave', () => {
            row.style.background = applied ? 'rgba(80, 220, 150, 0.1)' : 'transparent';
        });
        row.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            if (applied) {
                resetCompanion(index);
            } else {
                applyCompanion(index);
            }
        });
        list.appendChild(row);
    }

    function render() {
        if (!list) {
            return;
        }
        const db = getCompanionDb();
        const scrollTop = Number(list.scrollTop) || 0;
        list.textContent = '';
        if (!db) {
            const empty = document.createElement('div');
            empty.textContent = 'Companion data is not available yet.';
            Object.assign(empty.style, { padding: '22px 14px', color: '#9fb0d0', textAlign: 'center' });
            list.appendChild(empty);
            return;
        }
        const filter = normalize(searchInput ? searchInput.value : '');
        let count = 0;
        for (let index = 0; index < db.length; index += 1) {
            const entry = db[index];
            if (!Array.isArray(entry)) {
                continue;
            }
            const id = String(entry[0]);
            const description = String(entry[1] || '').replace(/_/g, ' ');
            if (filter && !normalize(companionName(id)).includes(filter) && !normalize(description).includes(filter) && !normalize(id).includes(filter)) {
                continue;
            }
            addRow(index, id, description);
            if (++count >= RENDER_LIMIT) {
                break;
            }
        }
        if (!count) {
            const empty = document.createElement('div');
            empty.textContent = 'No companions match that filter.';
            Object.assign(empty.style, { padding: '22px 14px', color: '#9fb0d0', textAlign: 'center' });
            list.appendChild(empty);
        }
        list.scrollTop = scrollTop;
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

    function build() {
        if (root || (!document.body && !document.documentElement)) {
            return;
        }
        root = document.createElement('div');
        root.id = 'idleon-mod-companions';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '620px',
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
        title.textContent = 'Companion Picker';
        Object.assign(title.style, { flex: '1', color: '#a9c8ff', fontSize: '14px', fontWeight: 'bold' });
        const back = document.createElement('span');
        back.textContent = '‹ Back';
        Object.assign(back.style, { padding: '2px 9px', color: '#9fb0d0', background: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(140, 180, 255, 0.2)', borderRadius: '5px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' });
        back.addEventListener('click', (event) => {
            event.stopPropagation();
            api.showMainMenu();
        });
        header.append(title, back);

        const controls = document.createElement('div');
        Object.assign(controls.style, { flexShrink: '0', padding: '8px 12px', borderBottom: '1px solid rgba(140, 180, 255, 0.15)' });
        searchInput = document.createElement('input');
        searchInput.placeholder = 'Search companions…';
        Object.assign(searchInput.style, {
            width: '100%',
            boxSizing: 'border-box',
            background: 'rgba(8, 14, 26, 0.85)',
            color: '#dfe8ff',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '5px',
            outline: 'none',
            font: 'inherit',
            padding: '6px 9px',
        });
        for (const type of ['click', 'mousedown', 'mouseup', 'keydown', 'wheel', 'input', 'change']) {
            searchInput.addEventListener(type, (event) => event.stopPropagation());
        }
        searchInput.addEventListener('input', render);
        controls.appendChild(searchInput);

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
        statusLabel.textContent = 'Click a companion to activate its bonus; click again to reset.';
        footer.append(statusLabel);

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

    api.registerOverlay('companions', { hide, isVisible: () => visible });

    api.menu('Companion Picker', show, 'choose which companion bonus is active', { world: GROUP });
    api.command('companions', show, 'open the Companion Picker', { world: GROUP });
    api.menu('Companion Bonus Value', () => {
        api.log(`Companion bonus value: ${bonusValue}`);
    }, 'input sets the bonus magnitude applied by the picker', {
        world: GROUP,
        control: 'number',
        min: 1,
        max: 1000000,
        step: 1,
        getValue: () => bonusValue,
        setValue: setBonusValue,
        format: (value) => String(value),
    });
    api.feature({
        name: 'Companion Picker',
        world: GROUP,
        setup() {
            api.log('Companion Picker ready: F8 menu > Companion Picker');
        },
    });
})();
