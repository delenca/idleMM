(function monsterStatusFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] monster status control requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const ADD_FN = '_customBlock_AddStatusToMonster';
    const BEHAVIOR_NAME = 'ActorEvents_1';
    const GROUP = 'Global/Buffs & Status';
    const STATUS_NAMES = [
        'StatusFreeze',
        'StatusNoMove',
        'StatusPoison',
        'StatusMark',
        'StatusBlockFull',
        'StatusGrave',
        'StatusArc',
        'StatusArc0',
        'StatusArc1',
        'StatusArc2',
        'StatusMultiCombat',
        'StatusPlunder',
        'StatusWormhole',
        'StatusExp',
        'StatusBuffDmg',
        'StatusBuffHeal',
        'StatusPtyMob',
        'StatusRoyal',
        'StatusSkull',
        'StatusSkull0',
        'StatusSkull1',
        'StatusSkull2',
        'StatusSkull3',
        'StatusSkull4',
        'StatusSkull5',
        'StatusSkull6',
    ];
    const DEFAULT_DURATION = 10;
    // Inferred from where each status is used in the game code.
    const STATUS_DESCRIPTIONS = {
        StatusFreeze: 'freezes the monster (no movement)',
        StatusNoMove: 'sets monster move speed to 0',
        StatusPoison: 'poison damage over time',
        StatusMark: 'marks the monster',
        StatusBlockFull: 'blocks incoming damage',
        StatusGrave: 'grave marker',
        StatusArc: 'arc attack visual',
        StatusArc0: 'arc attack visual',
        StatusArc1: 'arc attack visual',
        StatusArc2: 'arc attack visual',
        StatusMultiCombat: 'multi-combat spawn',
        StatusPlunder: 'Plunderous mob',
        StatusWormhole: 'Wormhole mob',
        StatusExp: 'EXP bonus',
        StatusBuffDmg: 'monster damage buff',
        StatusBuffHeal: 'monster heal buff',
        StatusPtyMob: 'party mob',
        StatusRoyal: 'royal mob',
        StatusSkull: 'boss skull tier',
        StatusSkull0: 'boss skull tier 0',
        StatusSkull1: 'boss skull tier 1',
        StatusSkull2: 'boss skull tier 2',
        StatusSkull3: 'boss skull tier 3',
        StatusSkull4: 'boss skull tier 4',
        StatusSkull5: 'boss skull tier 5',
        StatusSkull6: 'boss skull tier 6',
    };

    let root = null;
    let list = null;
    let statusSelect = null;
    let durationInput = null;
    let statusLabel = null;
    let visible = false;

    function findHolder(fnName) {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[fnName] === 'function') {
                return holder;
            }
        }
        return null;
    }

    function getMonsters() {
        const gga = api.getGGA();
        const monsters = gga && gga.MapMonstersList;
        return Array.isArray(monsters) ? monsters : [];
    }

    function getBehavior(actor) {
        try {
            return actor && actor.behaviors && typeof actor.behaviors.getBehavior === 'function'
                ? actor.behaviors.getBehavior(BEHAVIOR_NAME)
                : null;
        } catch {
            return null;
        }
    }

    function monsterInfo(actor) {
        const behavior = getBehavior(actor);
        const gga = api.getGGA();
        const monsterId = behavior ? Number(behavior._MonsterID) : -1;
        const hp = gga && Array.isArray(gga.MonsterHP) && monsterId >= 0 ? Number(gga.MonsterHP[monsterId]) : null;
        const statuses = [];
        if (behavior && Array.isArray(behavior._StatusList)) {
            for (let index = 0; index < behavior._StatusList.length; index += 1) {
                const active = behavior._StatusActive && behavior._StatusActive[index];
                statuses.push({
                    name: String(behavior._StatusList[index]),
                    remaining: Number(active && active[1]) || 0,
                });
            }
        }
        return {
            type: behavior ? String(behavior._MonsterType || '') : '',
            hp,
            statuses,
        };
    }

    function setStatus(text) {
        if (statusLabel) {
            statusLabel.textContent = text;
        }
    }

    function chosenDuration() {
        const value = Number(durationInput && durationInput.value);
        return Number.isFinite(value) && value > 0 ? value : DEFAULT_DURATION;
    }

    function applyStatus(actor, name) {
        const holder = findHolder(ADD_FN);
        if (!holder) {
            setStatus('Status helper not available yet.');
            return false;
        }
        try {
            holder[ADD_FN](name, actor, chosenDuration());
            return true;
        } catch (error) {
            setStatus(`Status ${name} failed: ${error.message}`);
            return false;
        }
    }

    function clearStatuses(actor, silent) {
        const behavior = getBehavior(actor);
        if (!behavior || !Array.isArray(behavior._StatusActive)) {
            return 0;
        }
        let cleared = 0;
        for (const entry of behavior._StatusActive) {
            if (Array.isArray(entry) && Number(entry[1]) > 0) {
                entry[1] = 0;
                cleared++;
            }
        }
        if (!silent) {
            setStatus('Cleared monster statuses');
            render();
        }
        return cleared;
    }

    function clearAllStatuses() {
        let cleared = 0;
        for (const actor of getMonsters()) {
            cleared += clearStatuses(actor, true);
        }
        setStatus(`Disabled ${cleared} monster statuses`);
        render();
    }

    function applyToAll() {
        const name = String(statusSelect && statusSelect.value ? statusSelect.value : STATUS_NAMES[0]);
        let applied = 0;
        for (const actor of getMonsters()) {
            if (applyStatus(actor, name)) {
                applied++;
            }
        }
        setStatus(`Applied ${name} to ${applied} monsters`);
        render();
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

    function groupMonsters() {
        const groups = new Map();
        for (const actor of getMonsters()) {
            const info = monsterInfo(actor);
            const key = info.type || 'monster';
            if (!groups.has(key)) {
                groups.set(key, { type: key, actors: [], hp: 0, statuses: new Map() });
            }
            const group = groups.get(key);
            group.actors.push(actor);
            if (info.hp !== null && Number.isFinite(info.hp)) {
                group.hp += info.hp;
            }
            for (const entry of info.statuses) {
                group.statuses.set(entry.name, Math.max(group.statuses.get(entry.name) || 0, entry.remaining));
            }
        }
        return [...groups.values()].sort((a, b) => b.actors.length - a.actors.length || a.type.localeCompare(b.type));
    }

    function addMonsterRow(group, index) {
        const row = document.createElement('div');
        Object.assign(row.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '5px 12px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.07)',
            whiteSpace: 'nowrap',
        });
        const name = document.createElement('span');
        name.textContent = `${index + 1}. ${group.actors.length}× ${group.type}`;
        Object.assign(name.style, { flexShrink: '0', fontWeight: 'bold' });
        const hp = document.createElement('span');
        hp.textContent = group.hp > 0 ? `HP ${Math.round(group.hp)}` : '';
        Object.assign(hp.style, { flexShrink: '0', color: '#ffd39b', fontSize: '9px' });
        const statuses = document.createElement('span');
        const statusEntries = [...group.statuses.entries()];
        statuses.textContent = statusEntries.length
            ? statusEntries.map(([statusName, remaining]) => `${statusName.replace('Status', '')}(${Math.round(remaining)}s)`).join(' ')
            : 'no statuses';
        statuses.title = statusEntries.map(([statusName]) => `${statusName}: ${STATUS_DESCRIPTIONS[statusName] || ''}`).join('\n');
        Object.assign(statuses.style, { flex: '1', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', color: '#9fb0d0', fontSize: '9px' });
        row.append(name, hp, statuses, makeSmallButton('Apply', 'Apply the selected status to every monster of this type', () => {
            const chosen = String(statusSelect && statusSelect.value ? statusSelect.value : STATUS_NAMES[0]);
            let applied = 0;
            for (const actor of group.actors) {
                if (applyStatus(actor, chosen)) {
                    applied++;
                }
            }
            setStatus(`Applied ${chosen} to ${applied} monsters`);
            render();
        }), makeSmallButton('Clear', 'Expire all statuses on every monster of this type', () => {
            for (const actor of group.actors) {
                clearStatuses(actor, true);
            }
            setStatus(`Cleared statuses on ${group.actors.length} monsters`);
            render();
        }));
        list.appendChild(row);
    }

    function render() {
        if (!list) {
            return;
        }
        const scrollTop = Number(list.scrollTop) || 0;
        list.textContent = '';
        const groups = groupMonsters();
        if (!groups.length) {
            const empty = document.createElement('div');
            empty.textContent = 'No monsters on this map.';
            Object.assign(empty.style, { padding: '18px 12px', color: '#9fb0d0', textAlign: 'center' });
            list.appendChild(empty);
        }
        groups.forEach((group, index) => addMonsterRow(group, index));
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
        root.id = 'idleon-mod-monster-status';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '600px',
            maxWidth: 'calc(100vw - 24px)',
            height: '480px',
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
        title.textContent = 'Monster Status Control';
        Object.assign(title.style, { flex: '1', color: '#a9c8ff', fontSize: '14px', fontWeight: 'bold' });
        header.append(title, makeSmallButton('‹ Back', 'Back to the mod menu', () => api.showMainMenu()));

        const controls = document.createElement('div');
        Object.assign(controls.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 12px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.15)',
        });
        statusSelect = document.createElement('select');
        for (const name of STATUS_NAMES) {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = STATUS_DESCRIPTIONS[name] ? `${name} - ${STATUS_DESCRIPTIONS[name]}` : name;
            statusSelect.appendChild(option);
        }
        Object.assign(statusSelect.style, {
            flex: '1',
            background: 'rgba(20, 30, 50, 0.9)',
            color: '#dfe8ff',
            border: '1px solid rgba(140, 180, 255, 0.35)',
            borderRadius: '5px',
            font: 'inherit',
            padding: '3px 5px',
        });
        durationInput = document.createElement('input');
        durationInput.type = 'number';
        durationInput.min = '1';
        durationInput.value = String(DEFAULT_DURATION);
        Object.assign(durationInput.style, {
            width: '64px',
            background: 'rgba(20, 30, 50, 0.9)',
            color: '#dfe8ff',
            border: '1px solid rgba(140, 180, 255, 0.35)',
            borderRadius: '5px',
            font: 'inherit',
            padding: '3px 6px',
            textAlign: 'right',
        });
        for (const type of ['click', 'mousedown', 'mouseup', 'keydown', 'wheel', 'input', 'change']) {
            durationInput.addEventListener(type, (event) => event.stopPropagation());
        }
        const seconds = document.createElement('span');
        seconds.textContent = 'seconds';
        Object.assign(seconds.style, { color: '#8798ba', fontSize: '10px' });
        controls.append(statusSelect, durationInput, seconds, makeSmallButton('Apply to All Monsters', 'Apply the selected status to every monster', applyToAll), makeSmallButton('Disable All', 'Expire every status on every monster', clearAllStatuses));

        const statusLegend = document.createElement('div');
        Object.assign(statusLegend.style, {
            flexShrink: '0',
            padding: '3px 12px',
            color: '#8798ba',
            fontSize: '10px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.1)',
        });
        const updateLegend = () => {
            const name = String(statusSelect.value || '');
            statusLegend.textContent = STATUS_DESCRIPTIONS[name] ? `${name}: ${STATUS_DESCRIPTIONS[name]}` : name;
        };
        statusSelect.addEventListener('change', updateLegend);
        updateLegend();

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
        statusLabel.textContent = 'Pick a status, then Apply on a monster (or Apply to All).';
        footer.append(statusLabel);

        root.append(header, controls, statusLegend, list, footer);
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

    api.registerOverlay('monster-status', { hide, isVisible: () => visible });

    api.menu('Monster Status Control', show, 'apply or clear statuses on monsters', { world: GROUP });
    api.menu('Disable All Monster Statuses', clearAllStatuses, 'expire every status on every monster', { world: GROUP });
    api.command('monsterstatus', show, 'open Monster Status Control', { world: GROUP });
    api.command('statusmenu', show, 'open Monster Status Control', { world: GROUP });

    api.onTick(() => {
        if (visible) {
            render();
        }
    }, 1000);

    api.feature({
        name: 'Monster Status Control',
        world: GROUP,
        setup() {
            api.log('Monster Status Control ready: F8 menu > Monster Status Control');
        },
    });
})();
