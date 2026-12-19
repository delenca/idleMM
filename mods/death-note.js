(function deathNoteFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] death note hud requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const WORKBENCH_HOLDER_KEY = 'scripts.ActorEvents_345';
    const OVERLAY_ID = 'idleon-mod-death-note';

    let enabled = false;
    let root = null;
    let header = null;
    let summary = null;
    let rows = null;
    let lastRenderKey = null;

    function getWorkbench() {
        const game = api.getGame();
        return (game && game[WORKBENCH_HOLDER_KEY]) || null;
    }

    function safeCall(fn, args) {
        if (typeof fn !== 'function') {
            return null;
        }
        try {
            return fn(...args);
        } catch {
            return null;
        }
    }

    function formatNumber(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return '—';
        }
        const abs = Math.abs(number);
        if (abs >= 1e12) {
            return `${(number / 1e12).toFixed(2)}T`;
        }
        if (abs >= 1e9) {
            return `${(number / 1e9).toFixed(2)}B`;
        }
        if (abs >= 1e6) {
            return `${(number / 1e6).toFixed(2)}M`;
        }
        if (abs >= 1e3) {
            return `${(number / 1e3).toFixed(1)}K`;
        }
        return Math.round(number).toLocaleString();
    }

    function getGroupIndex(lists, map) {
        const groups = lists && lists.DeathNoteMobs;
        if (!Array.isArray(groups) || groups.length === 0) {
            return 0;
        }
        const worldIndex = Math.max(0, Math.min(groups.length - 1, Math.floor(Number(map) / 50)));
        if (Array.isArray(groups[worldIndex])) {
            return worldIndex;
        }
        return 0;
    }

    function collectDeathNote() {
        const lists = api.getCList();
        const gga = api.getGGA();
        if (!lists || !gga) {
            return null;
        }
        const groupIndex = getGroupIndex(lists, api.getCurrentMapId());
        const group = lists.DeathNoteMobs[groupIndex] || [];
        const currentMap = Number(api.getCurrentMapId());
        const seen = new Set();
        const mobs = [];
        let totalKills = 0;

        for (const name of group) {
            const mapIndex = lists.MapAFKtarget.indexOf(name);
            if (mapIndex < 0 || seen.has(mapIndex)) {
                continue;
            }
            seen.add(mapIndex);
            // Only show the monsters that belong to the map you are on.
            if (mapIndex !== currentMap) {
                continue;
            }
            const total = Number(lists.MapDetails[mapIndex] && lists.MapDetails[mapIndex][0] && lists.MapDetails[mapIndex][0][0]);
            const remaining = Number(gga.KillsLeft2Advance[mapIndex] && gga.KillsLeft2Advance[mapIndex][0]);
            if (!Number.isFinite(total) || !Number.isFinite(remaining)) {
                continue;
            }
            const kills = Math.max(0, total - remaining);
            totalKills += kills;
            const display = (gga.MonsterDefinitionsGET && gga.MonsterDefinitionsGET.h[name] && gga.MonsterDefinitionsGET.h[name].h.Name) || name;
            mobs.push({ name: String(display), kills, total });
        }

        mobs.sort((a, b) => b.kills - a.kills);
        const rank = safeCall(getWorkbench() && getWorkbench()._customBlock_WorkbenchStuff, ['DeathNoteRank', totalKills, 0]);
        return { mobs, totalKills, rank: Number(rank), groupIndex };
    }

    function render() {
        if (!root) {
            return;
        }
        if (!enabled) {
            root.style.display = 'none';
            lastRenderKey = null;
            return;
        }
        const data = collectDeathNote();
        if (!data) {
            root.style.display = 'none';
            lastRenderKey = null;
            return;
        }

        // The HUD tick runs every second, but kill counts usually do not.
        // Skip detach/reappend work when the rendered values are unchanged.
        const key = JSON.stringify([data.groupIndex, data.rank, data.totalKills, data.mobs]);
        if (key === lastRenderKey) {
            root.style.display = 'flex';
            return;
        }
        lastRenderKey = key;
        if (header) {
            header.textContent = `☠ Death Note — World ${data.groupIndex + 1}`;
        }
        summary.textContent = `☠ Rank ${Number.isFinite(data.rank) ? data.rank : 0}  •  ${formatNumber(data.totalKills)} kills`;
        rows.textContent = '';
        for (const mob of data.mobs) {
            const row = document.createElement('div');
            Object.assign(row.style, {
                display: 'flex',
                justifyContent: 'space-between',
                gap: '8px',
                padding: '2px 0',
                borderBottom: '1px solid rgba(140, 180, 255, 0.1)',
            });

            const label = document.createElement('span');
            label.textContent = mob.name;
            Object.assign(label.style, {
                color: '#dfe8ff',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
            });

            const value = document.createElement('span');
            value.textContent = formatNumber(mob.kills);
            Object.assign(value.style, { color: '#8ab4ff', flex: '0 0 auto' });

            row.append(label, value);
            rows.appendChild(row);
        }
        if (!data.mobs.length) {
            const empty = document.createElement('div');
            empty.textContent = 'No Death Note monsters on this map';
            Object.assign(empty.style, { color: '#8798ba', padding: '2px 0' });
            rows.appendChild(empty);
        }
        root.style.display = 'flex';
    }

    function build() {
        if (root || !(document.body || document.documentElement)) {
            return;
        }
        root = document.createElement('div');
        root.id = OVERLAY_ID;
        Object.assign(root.style, {
            position: 'fixed',
            top: '16px',
            right: '16px',
            width: '260px',
            maxHeight: '56vh',
            zIndex: '2147483644',
            background: 'rgba(8, 12, 20, 0.92)',
            color: '#dfe8ff',
            font: '12px/1.45 Consolas, monospace',
            border: '1px solid rgba(140, 180, 255, 0.35)',
            borderRadius: '6px',
            display: 'none',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 8px 28px rgba(0, 0, 0, 0.5)',
            pointerEvents: 'none',
            userSelect: 'none',
        });

        const headerEl = document.createElement('div');
        headerEl.textContent = '☠ Death Note';
        Object.assign(headerEl.style, {
            padding: '6px 9px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.25)',
            color: '#ff9b9b',
            fontWeight: 'bold',
        });

        header = headerEl;

        summary = document.createElement('div');
        Object.assign(summary.style, {
            padding: '5px 9px',
            color: '#ffd39b',
            borderBottom: '1px solid rgba(140, 180, 255, 0.18)',
        });

        rows = document.createElement('div');
        Object.assign(rows.style, {
            padding: '5px 9px',
            overflowY: 'auto',
        });

        root.append(header, summary, rows);        (document.body || document.documentElement).appendChild(root);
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

    function toggle() {
        enabled = !enabled;
        render();
        api.log(`Death Note HUD ${enabled ? 'enabled' : 'disabled'}${enabled ? ': showing the current world group' : ''}`);
    }

    buildWhenReady();

    api.command('deathnote', toggle, 'show the current world Death Note kill HUD', { world: 'all' });
    api.command('deathnotehud', toggle, 'show the current world Death Note kill HUD', { world: 'all' });
    api.menu('Death Note HUD', toggle, 'show skulls and kill counts for the current map', { world: 'all' });
    api.feature({
        name: 'Death Note HUD',
        world: 'all',
        active: () => enabled,
        status() {
            const data = collectDeathNote();
            return [
                `Death Note HUD: ${enabled ? 'ON' : 'OFF'}`,
                data ? `World ${data.groupIndex + 1}, total kills: ${formatNumber(data.totalKills)}, rank: ${data.rank}` : '',
                'Visible in every world, listing only the monsters on the current map',
                'Toggle via F8 menu > Death Note HUD',
            ];
        },
    });

    api.onTick(render, 1000);

    api.feature({
        name: 'Death Note HUD',
        world: 'all',
        setup() {
            api.log('Death Note HUD ready: F8 menu > Death Note HUD');
        },
    });

    api.onCleanup(() => {
        enabled = false;
        root && root.remove();
        root = null;
        header = null;
        lastRenderKey = null;
    });
})();
