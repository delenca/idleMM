(function questLogFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] quest log requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const GIVE_HOLDER_KEYS = ['scripts.ActorEvents_124', 'scripts.ActorEvents_266'];
    const GIVE_FN = '_customBlock_GiveItem';
    const COMPLETE_FN = '_customBlock_QuestComplete';
    const RENDER_LIMIT = 1500;

    let root = null;
    let list = null;
    let searchInput = null;
    let countLabel = null;
    let statusLabel = null;
    let visible = false;
    let quests = [];

    function normalize(value) {
        return String(value == null ? '' : value).toLowerCase().replace(/[\s_]+/g, '');
    }

    function findHolder(fnName) {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        for (const key of GIVE_HOLDER_KEYS) {
            const holder = game[key];
            if (holder && typeof holder[fnName] === 'function') {
                return holder;
            }
        }
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[fnName] === 'function') {
                return holder;
            }
        }
        return null;
    }

    function questState() {
        const gga = api.getGGA();
        return (gga && gga.QuestComplete && gga.QuestComplete.h) || null;
    }

    function collectQuests() {
        const gga = api.getGGA();
        const dialogue = gga && gga.DialogueDefGET && gga.DialogueDefGET.h;
        const complete = questState();
        if (!dialogue) {
            return [];
        }
        const byName = new Map();
        for (const npc of Object.keys(dialogue)) {
            const rows = dialogue[npc] && dialogue[npc][1];
            if (!rows || typeof rows.length !== 'number') {
                continue;
            }
            for (let index = 0; index < rows.length; index++) {
                const row = rows[index];
                if (!row) {
                    continue;
                }
                const name = String(row[8] == null ? '' : row[8]);
                if (!name || name === 'null' || name === 'undefined') {
                    continue;
                }
                const rewards = row[7];
                const rewardPairs = rewards && typeof rewards.length === 'number' ? Math.round(rewards.length / 2) : 0;
                const existing = byName.get(name);
                if (!existing || rewardPairs > existing.rewardPairs) {
                    byName.set(name, { name, npc, index, rewards, rewardPairs });
                }
            }
        }
        const result = [];
        for (const quest of byName.values()) {
            result.push({
                ...quest,
                done: complete ? Number(complete[quest.name]) === 1 : false,
            });
        }
        result.sort((a, b) => Number(a.done) - Number(b.done) || a.name.localeCompare(b.name));
        return result;
    }

    function setStatus(text, success) {
        if (!statusLabel) {
            return;
        }
        statusLabel.textContent = text;
        statusLabel.style.color = success ? '#7dffb0' : '#ffb0b0';
    }

    function finishQuest(quest) {
        const gga = api.getGGA();
        const complete = questState();
        if (!complete) {
            setStatus('Quest data is not available yet.', false);
            return;
        }
        const alreadyDone = Number(complete[quest.name]) === 1;
        const giveHolder = findHolder(GIVE_FN);
        const give = giveHolder && giveHolder[GIVE_FN];
        const saved = gga ? { dummyText2: gga.DummyText2, menuType2: gga.MenuType2 } : null;
        let rewardsGiven = 0;
        try {
            if (gga) {
                // Force the normal inventory route instead of a chest UI.
                gga.DummyText2 = '';
                gga.MenuType2 = 0;
            }
            if (!alreadyDone && give && quest.rewards) {
                for (let i = 0; i + 1 < quest.rewards.length; i += 2) {
                    const item = String(quest.rewards[i] == null ? '' : quest.rewards[i]);
                    const amount = Number(quest.rewards[i + 1]);
                    if (!item || item === 'null' || !Number.isFinite(amount) || amount <= 0) {
                        continue;
                    }
                    give(item, amount);
                    rewardsGiven++;
                }
            }
            complete[quest.name] = 1;
            const completeHolder = findHolder(COMPLETE_FN);
            if (completeHolder) {
                completeHolder[COMPLETE_FN](quest.npc, quest.index);
            }
            setStatus(
                `${alreadyDone ? 'Already complete' : 'Finished'}: ${quest.name}${rewardsGiven ? ` (+${rewardsGiven} rewards)` : ''}`,
                true,
            );
            api.log(`Quest Log: ${alreadyDone ? 'already complete' : 'finished'} ${quest.name}${rewardsGiven ? `, gave ${rewardsGiven} rewards` : ''}`);
        } catch (error) {
            setStatus(`Quest failed: ${error.message}`, false);
            api.log(`Quest Log failed for ${quest.name}: ${error.message}`);
        } finally {
            if (gga && saved) {
                gga.DummyText2 = saved.dummyText2;
                gga.MenuType2 = saved.menuType2;
            }
            refresh();
        }
    }

    function addRow(quest, index) {
        const baseBackground = index % 2 ? 'rgba(255, 255, 255, 0.018)' : 'transparent';
        const row = document.createElement('div');
        Object.assign(row.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '6px 14px',
            cursor: 'pointer',
            background: baseBackground,
            borderBottom: '1px solid rgba(140, 180, 255, 0.07)',
            whiteSpace: 'nowrap',
        });

        const name = document.createElement('span');
        name.textContent = quest.name.replace(/_/g, ' ');
        name.title = quest.name;
        Object.assign(name.style, {
            flex: '1',
            minWidth: '0',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            color: quest.done ? '#7dffb0' : '#e4ebff',
            fontWeight: 'bold',
        });

        const meta = document.createElement('span');
        meta.textContent = `${quest.npc} · ${quest.rewardPairs} rewards${quest.done ? ' · done' : ''}`;
        Object.assign(meta.style, { flexShrink: '0', color: quest.done ? '#5fae86' : '#7688ad', fontSize: '9px' });

        row.append(name, meta);
        row.addEventListener('mouseenter', () => {
            row.style.background = 'rgba(105, 150, 255, 0.16)';
        });
        row.addEventListener('mouseleave', () => {
            row.style.background = baseBackground;
        });
        row.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            finishQuest(quest);
            row.style.background = 'rgba(80, 220, 150, 0.28)';
            setTimeout(() => {
                row.style.background = baseBackground;
            }, 260);
        });
        list.appendChild(row);
    }

    function render() {
        if (!list) {
            return;
        }
        const filter = normalize(searchInput ? searchInput.value : '');
        const scrollTop = Number(list.scrollTop) || 0;
        list.textContent = '';
        let count = 0;
        for (const quest of quests) {
            if (
                filter &&
                !normalize(quest.name).includes(filter) &&
                !normalize(quest.npc).includes(filter)
            ) {
                continue;
            }
            addRow(quest, count);
            if (++count >= RENDER_LIMIT) {
                break;
            }
        }
        if (!count) {
            const empty = document.createElement('div');
            empty.textContent = quests.length ? 'No quests match that filter.' : 'Quest data is not available yet.';
            Object.assign(empty.style, { padding: '22px 14px', color: '#9fb0d0', textAlign: 'center' });
            list.appendChild(empty);
            list.scrollTop = 0;
        } else {
            list.scrollTop = scrollTop;
        }
        if (countLabel) {
            const done = quests.filter((quest) => quest.done).length;
            countLabel.textContent = `Showing ${count} of ${quests.length} quests (${done} done)`;
        }
    }

    function refresh() {
        quests = collectQuests();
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
        // Stop menu keystrokes before the game sees them. Keyup is left alone.
        event.stopPropagation();
    }

    function show() {
        visible = true;
        if (root) {
            root.style.display = 'flex';
            refresh();
            setTimeout(() => {
                if (searchInput && searchInput.focus) {
                    searchInput.focus();
                    if (searchInput.select) {
                        searchInput.select();
                    }
                }
            }, 0);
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
            input.addEventListener(type, (event) => {
                if (event && event.stopPropagation) {
                    event.stopPropagation();
                }
            });
        }
    }

    function build() {
        if (root || (!document.body && !document.documentElement)) {
            return;
        }

        root = document.createElement('div');
        root.id = 'idleon-mod-quest-log';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '660px',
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
            backdropFilter: 'blur(10px)',
            boxShadow: '0 18px 60px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        });

        const header = document.createElement('div');
        Object.assign(header.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 14px 10px',
            background: 'linear-gradient(135deg, rgba(60, 100, 175, 0.35), rgba(12, 20, 36, 0.1))',
            borderBottom: '1px solid rgba(140, 180, 255, 0.22)',
        });

        const titles = document.createElement('div');
        Object.assign(titles.style, { flex: '1', minWidth: '0' });
        const title = document.createElement('div');
        title.textContent = 'Quest Log';
        Object.assign(title.style, { color: '#a9c8ff', fontSize: '15px', fontWeight: 'bold', letterSpacing: '0.4px' });
        const subtitle = document.createElement('div');
        subtitle.textContent = 'Click a quest to finish it and claim its rewards.';
        Object.assign(subtitle.style, { marginTop: '2px', color: '#8798ba', fontSize: '10px' });
        titles.append(title, subtitle);

        const hotkey = document.createElement('span');
        hotkey.textContent = 'Esc';
        Object.assign(hotkey.style, {
            padding: '1px 7px',
            color: '#8ab4ff',
            background: 'rgba(80, 120, 210, 0.18)',
            border: '1px solid rgba(140, 180, 255, 0.32)',
            borderRadius: '999px',
            fontSize: '10px',
            fontWeight: 'bold',
        });

        const back = document.createElement('span');
        back.textContent = '‹ Back';
        back.title = 'Back to mod menu (F8)';
        Object.assign(back.style, {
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
        back.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            api.showMainMenu();
        });

        header.append(titles, hotkey, back);

        const controls = document.createElement('div');
        Object.assign(controls.style, {
            flexShrink: '0',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            padding: '10px 14px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.15)',
        });

        const searchBox = document.createElement('div');
        Object.assign(searchBox.style, { position: 'relative', display: 'flex', alignItems: 'center' });

        const searchGlyph = document.createElement('span');
        searchGlyph.textContent = '⌕';
        Object.assign(searchGlyph.style, {
            position: 'absolute',
            left: '9px',
            color: '#7f90b3',
            fontSize: '15px',
            lineHeight: '1',
            pointerEvents: 'none',
        });

        searchInput = document.createElement('input');
        searchInput.placeholder = 'Search by quest or NPC name…';
        styleInput(searchInput);
        Object.assign(searchInput.style, { flex: '1', width: '100%', paddingLeft: '27px' });
        searchInput.addEventListener('input', () => {
            list.scrollTop = 0;
            render();
        });
        searchBox.append(searchGlyph, searchInput);
        controls.append(searchBox);

        list = document.createElement('div');
        Object.assign(list.style, { flex: '1', minHeight: '0', overflowY: 'auto', scrollbarWidth: 'thin' });

        const footer = document.createElement('div');
        Object.assign(footer.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '7px 14px',
            borderTop: '1px solid rgba(140, 180, 255, 0.2)',
            background: 'rgba(8, 12, 20, 0.7)',
            fontSize: '9px',
        });
        statusLabel = document.createElement('span');
        Object.assign(statusLabel.style, {
            flex: '1',
            minWidth: '0',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            color: '#7dffb0',
        });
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

    api.registerOverlay('quest-log', { hide, isVisible: () => visible });

    api.menu('Quest Log', show, 'finish any quest and claim its rewards', { world: 'all' });
    api.command('questlog', show, 'open the Quest Log page', { world: 'all' });
    api.command('quests', show, 'open the Quest Log page', { world: 'all' });

    api.feature({
        name: 'Quest Log',
        world: 'all',
        setup() {
            api.log('Quest Log ready: F8 menu > Quest Log');
        },
    });
})();
