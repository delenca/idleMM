(function buffsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] buffs require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const ADD_FN = '_customBlock_AddBuffType';
    const BONUS_FN = '_customBlock_GetBuffBonuses';
    const BEHAVIOR_NAME = 'ActorEvents_167';
    const PATCH_FLAG = '__idleonBuffPatch';
    const MULT_KEY = 'idleon-mod-buff-multiplier';
    const GROUP = 'Global/Buffs & Status';
    const DEFAULT_DURATION = 3600;
    const PERMANENT_DURATION = 86400;
    // The buff ids the game itself uses with literal numbers.
    const KNOWN_BUFF_IDS = [19, 40, 45, 46, 94, 107, 108, 122, 124, 135, 167, 168, 195, 198, 273, 288, 302, 317, 318, 319, 370, 420, 423, 460, 468, 469, 475, 490, 498, 525, 585, 615];

    let permanentEnabled = false;
    let multiplier = readStoredMultiplier();
    let lastMultiplier = multiplier > 1 ? multiplier : 3;
    let bonusHooks = [];

    let root = null;
    let list = null;
    let searchInput = null;
    let statusLabel = null;
    let visible = false;

    function readStoredMultiplier() {
        try {
            const stored = Number(window.localStorage.getItem(MULT_KEY));
            if (Number.isFinite(stored) && stored >= 1) {
                return Math.min(100, stored);
            }
        } catch {
            // localStorage can be unavailable; no multiplier.
        }
        return 1;
    }

    function saveMultiplier() {
        try {
            window.localStorage.setItem(MULT_KEY, String(multiplier));
        } catch {
            // Ignore unavailable storage.
        }
    }

    function findHolders(fnName) {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[fnName] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function callHolder(fnName, args) {
        const holder = findHolders(fnName)[0];
        if (!holder) {
            return null;
        }
        try {
            return holder[fnName](...args);
        } catch {
            return null;
        }
    }

    function getBuffBehavior() {
        const gga = api.getGGA();
        const actors = gga && gga.PixelHelperActor;
        if (!Array.isArray(actors)) {
            return null;
        }
        for (const actor of actors) {
            let behavior = null;
            try {
                behavior = actor && actor.behaviors && typeof actor.behaviors.getBehavior === 'function'
                    ? actor.behaviors.getBehavior(BEHAVIOR_NAME)
                    : null;
            } catch {
                behavior = null;
            }
            if (behavior && Array.isArray(behavior._BuffIDsOn)) {
                return behavior;
            }
        }
        return null;
    }

    function activeBuffs() {
        const gga = api.getGGA();
        const behavior = getBuffBehavior();
        const active = gga && gga.BuffsActive;
        const result = [];
        if (!Array.isArray(active) || !behavior) {
            return result;
        }
        for (let index = 0; index < active.length; index += 1) {
            const entry = active[index];
            if (!Array.isArray(entry)) {
                continue;
            }
            result.push({
                id: Number(behavior._BuffIDsOn[index]),
                remaining: Number(entry[1]) || 0,
                total: Number(entry[2]) || 0,
            });
        }
        return result;
    }

    function buffBonus(id) {
        const value = callHolder(BONUS_FN, [Number(id), 0]);
        const number = Number(value);
        return Number.isFinite(number) ? number : null;
    }

    function buffDescription(id) {
        const lists = api.getCList();
        const descriptions = lists && lists.TalentDescriptions;
        const raw = descriptions && descriptions[id];
        return raw == null ? '' : String(raw);
    }

    function buffLabel(id) {
        const raw = buffDescription(id);
        if (!raw) {
            return `#${id}`;
        }
        // Descriptions look like "Some_text_{%_more_text},80,60,decay,...".
        let label = raw.split(',')[0].replace(/_/g, ' ');
        label = label.replace(/\{[^ ]{0,12}/g, '…').replace(/\}/g, '');
        return label.length > 64 ? label.slice(0, 61) + '…' : label;
    }

    function addBuff(id, seconds) {
        const holder = findHolders(ADD_FN)[0];
        if (!holder) {
            api.log('Buff helper not available yet');
            return false;
        }
        try {
            holder[ADD_FN](Number(id), Number(seconds) || DEFAULT_DURATION);
            return true;
        } catch (error) {
            api.log(`Buff ${id} failed: ${error.message}`);
            return false;
        }
    }

    function clearBuffs() {
        const gga = api.getGGA();
        const active = gga && gga.BuffsActive;
        if (!Array.isArray(active)) {
            return;
        }
        for (const entry of active) {
            if (Array.isArray(entry)) {
                entry[1] = 0;
            }
        }
        api.log('All buffs expired');
    }
    function applyPermanent() {
        const gga = api.getGGA();
        const active = gga && gga.BuffsActive;
        if (!Array.isArray(active)) {
            return;
        }
        for (const entry of active) {
            if (!Array.isArray(entry)) {
                continue;
            }
            if (Number(entry[1]) < PERMANENT_DURATION) {
                entry[1] = PERMANENT_DURATION;
            }
            if (Number(entry[2]) < PERMANENT_DURATION) {
                entry[2] = PERMANENT_DURATION;
            }
        }
    }

    function ensureBonusPatch() {
        for (const holder of findHolders(BONUS_FN)) {
            const current = holder[BONUS_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                const result = original.apply(this, args);
                if (multiplier > 1 && typeof result === 'number' && Number.isFinite(result)) {
                    return result * multiplier;
                }
                return result;
            };
            patched[PATCH_FLAG] = true;
            holder[BONUS_FN] = patched;
            bonusHooks.push({ holder, original, patched });
        }
        return bonusHooks.length > 0;
    }

    function restoreBonusPatch() {
        for (const { holder, original, patched } of bonusHooks) {
            const current = holder && holder[BONUS_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[BONUS_FN] = original;
            }
        }
        bonusHooks = [];
    }

    function setMultiplier(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return multiplier;
        }
        multiplier = Math.max(1, Math.min(100, Math.round(number * 100) / 100));
        saveMultiplier();
        if (multiplier > 1) {
            ensureBonusPatch();
        } else {
            restoreBonusPatch();
        }
        return multiplier;
    }

    function togglePermanent() {
        permanentEnabled = !permanentEnabled;
        if (permanentEnabled) {
            applyPermanent();
        }
        api.log(`Permanent Buffs ${permanentEnabled ? 'enabled' : 'disabled'}`);
    }

    function toggleMultiplier() {
        if (multiplier > 1) {
            lastMultiplier = multiplier;
            setMultiplier(1);
            api.log(`Buff Power Multiplier disabled (saved x${lastMultiplier})`);
        } else {
            setMultiplier(lastMultiplier);
            api.log(`Buff Power Multiplier enabled: x${lastMultiplier}`);
        }
        render();
    }

    function setStatus(text) {
        if (statusLabel) {
            statusLabel.textContent = text;
        }
    }

    function makeSmallButton(label, title, onClick) {
        const button = document.createElement('span');
        button.textContent = label;
        button.title = title;
        Object.assign(button.style, {
            flexShrink: '0',
            padding: '0 7px',
            color: '#9fb0d0',
            background: 'rgba(255, 255, 255, 0.06)',
            border: '1px solid rgba(140, 180, 255, 0.22)',
            borderRadius: '4px',
            fontSize: '10px',
            fontWeight: 'bold',
            cursor: 'pointer',
            userSelect: 'none',
        });
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            onClick();
        });
        return button;
    }

    function addSectionHeader(titleText, extraButton) {
        const header = document.createElement('div');
        header.textContent = titleText;
        Object.assign(header.style, {
            padding: '5px 12px',
            color: '#8ab4ff',
            fontWeight: 'bold',
            fontSize: '10px',
            letterSpacing: '0.5px',
            background: 'rgba(60, 100, 175, 0.14)',
            borderBottom: '1px solid rgba(140, 180, 255, 0.15)',
        });
        if (extraButton) {
            header.style.display = 'flex';
            header.style.alignItems = 'center';
            header.style.gap = '8px';
            const spacer = document.createElement('span');
            spacer.style.flex = '1';
            header.append(spacer, extraButton);
        }
        list.appendChild(header);
    }

    function addBuffRow({ id, remaining, total, active }) {
        const row = document.createElement('div');
        Object.assign(row.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '5px 12px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.07)',
            whiteSpace: 'nowrap',
        });
        const name = document.createElement('span');
        name.textContent = buffLabel(id);
        name.title = `#${id}` + (buffDescription(id) ? `\n${buffDescription(id).replace(/_/g, ' ')}` : '');
        Object.assign(name.style, { flex: '1', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 'bold', color: active ? '#7dffb0' : '#e4ebff' });
        const icon = api.makeItemIcon ? api.makeItemIcon('UISkillIcon' + id, 18) : null;
        const idLabel = document.createElement('span');
        idLabel.textContent = `#${id}`;
        Object.assign(idLabel.style, { flexShrink: '0', color: '#5f729a', fontSize: '9px' });
        const bonus = document.createElement('span');
        const value = buffBonus(id);
        bonus.textContent = value === null ? 'bonus: ?' : `bonus: ${Math.round(value * 100) / 100}`;
        Object.assign(bonus.style, { flexShrink: '0', overflow: 'hidden', textOverflow: 'ellipsis', color: '#9fb0d0', fontSize: '9px' });
        const meta = document.createElement('span');
        meta.textContent = active ? `${Math.round(remaining)}s / ${Math.round(total)}s` : 'inactive';
        Object.assign(meta.style, { flexShrink: '0', color: active ? '#ffd39b' : '#5f729a', fontSize: '9px' });
        const action = active
            ? makeSmallButton('×', 'Expire this buff', () => {
                const gga = api.getGGA();
                const entry = gga && gga.BuffsActive && gga.BuffsActive[activeBuffs().findIndex((buff) => buff.id === id)];
                if (entry) {
                    entry[1] = 0;
                }
                render();
            })
            : makeSmallButton('+', `Add for ${DEFAULT_DURATION}s`, () => {
                if (addBuff(id, DEFAULT_DURATION)) {
                    setStatus(`Added buff #${id} for ${DEFAULT_DURATION}s`);
                    render();
                }
            });
        if (icon) {
            row.append(icon);
        }
        row.append(name, idLabel, bonus, meta, action);
        list.appendChild(row);
    }

    function render() {
        if (!list) {
            return;
        }
        const filterText = String(searchInput && searchInput.value ? searchInput.value : '').trim().replace('#', '');
        const filter = filterText.toLowerCase();
        const scrollTop = Number(list.scrollTop) || 0;
        list.textContent = '';
        const active = activeBuffs();
        addSectionHeader(`ACTIVE BUFFS / DEBUFFS (${active.length})`, makeSmallButton('Disable All', 'Expire every buff', () => {
            clearBuffs();
            render();
        }));
        for (const buff of active) {
            if (filter && !String(buff.id).includes(filter)) {
                continue;
            }
            addBuffRow({ ...buff, active: true });
        }
        if (!active.length) {
            const empty = document.createElement('div');
            empty.textContent = 'No active buffs.';
            Object.assign(empty.style, { padding: '6px 12px', color: '#9fb0d0', fontSize: '10px' });
            list.appendChild(empty);
        }
        addSectionHeader('AVAILABLE BUFFS');
        const known = [...new Set([...KNOWN_BUFF_IDS, ...active.map((buff) => buff.id)])].sort((a, b) => a - b);
        for (const id of known) {
            if (active.some((buff) => buff.id === id)) {
                continue;
            }
            if (filter && !String(id).includes(filter)) {
                continue;
            }
            addBuffRow({ id, remaining: 0, total: 0, active: false });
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
        root.id = 'idleon-mod-buffs';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '540px',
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
        title.textContent = 'Buff Browser';
        Object.assign(title.style, { flex: '1', color: '#a9c8ff', fontSize: '14px', fontWeight: 'bold' });
        const back = makeSmallButton('‹ Back', 'Back to the mod menu', () => api.showMainMenu());
        header.append(title, back);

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
        searchInput.placeholder = 'Filter by buff id…';
        Object.assign(searchInput.style, {
            flex: '1',
            background: 'rgba(8, 14, 26, 0.85)',
            color: '#dfe8ff',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '5px',
            outline: 'none',
            font: 'inherit',
            padding: '4px 8px',
            boxSizing: 'border-box',
        });
        for (const type of ['click', 'mousedown', 'mouseup', 'keydown', 'wheel', 'input', 'change']) {
            searchInput.addEventListener(type, (event) => event.stopPropagation());
        }
        searchInput.addEventListener('input', render);
        controls.append(searchInput);

        list = document.createElement('div');
        Object.assign(list.style, { flex: '1', minHeight: '0', overflowY: 'auto', scrollbarWidth: 'thin' });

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
        Object.assign(statusLabel.style, { flex: '1', minWidth: '0', color: '#7dffb0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
        statusLabel.textContent = 'Click + to add a buff, × to expire it.';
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

    api.registerOverlay('buffs', { hide, isVisible: () => visible });

    api.command('buff', (args) => {
        const [id, seconds] = String(args || '').trim().split(/\s+/);
        if (!id) {
            api.log('Usage: buff <id> [seconds]');
            return;
        }
        if (addBuff(id, Number(seconds) || DEFAULT_DURATION)) {
            api.log(`Buff #${id} added for ${Number(seconds) || DEFAULT_DURATION}s`);
        }
    }, 'add a buff by id for a duration', { world: GROUP });
    api.command('buffmult', (args) => {
        const text = String(args || '').trim();
        if (text) {
            setMultiplier(text);
        }
        api.log(`Buff Power Multiplier: x${multiplier}`);
    }, 'set the buff power multiplier (buffmult 3)', { world: GROUP });
    api.menu('Permanent Buffs', togglePermanent, 'active buffs never expire', { world: GROUP });
    api.menu('Buff Power Multiplier', toggleMultiplier, 'click to toggle; input sets the buff power multiplier', {
        world: GROUP,
        control: 'number',
        min: 1,
        max: 100,
        step: 0.5,
        getValue: () => multiplier,
        setValue: setMultiplier,
        format: (value) => `x${value}`,
    });
    api.menu('Buff Browser', show, 'browse active and available buffs', { world: GROUP });
    api.menu('Disable All Buffs', () => {
        clearBuffs();
        render();
    }, 'expire every active buff', { world: GROUP });

    api.feature({
        name: 'Permanent Buffs',
        world: GROUP,
        active: () => permanentEnabled,
        status() {
            return [`Permanent Buffs: ${permanentEnabled ? 'ON' : 'OFF'}`, 'Active buffs are kept at 24h duration', 'Toggle via F8 menu > Permanent Buffs'];
        },
    });
    api.feature({
        name: 'Buff Power Multiplier',
        world: GROUP,
        active: () => multiplier > 1,
        status() {
            return [`Buff Power Multiplier: ${multiplier > 1 ? `x${multiplier}` : 'OFF'}`, 'Toggle via F8 menu > Buff Power Multiplier'];
        },
    });

    api.onTick(() => {
        if (permanentEnabled) {
            applyPermanent();
        }
        if (multiplier > 1) {
            ensureBonusPatch();
        }
    }, 1500);

    api.onCleanup(() => {
        permanentEnabled = false;
        multiplier = 1;
        restoreBonusPatch();
    });
})();
