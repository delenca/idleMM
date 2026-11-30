(function guildBonusesFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] guild bonuses require the runtime');
        return;
    }

    const api = window.IdleonMod;

    let enabled = false;
    let snapshot = null;

    function getRankRow() {
        const gga = api.getGGA();
        const rows = gga && gga.GuildTasks;
        const row = Array.isArray(rows) ? rows[0] : null;
        return Array.isArray(row) ? row : null;
    }

    function getBonusList() {
        const lists = api.getCList();
        const bonuses = lists && lists.GuildBonuses;
        return Array.isArray(bonuses) ? bonuses : null;
    }

    function maxRankFor(index, bonuses) {
        const row = bonuses && bonuses[index];
        const value = Array.isArray(row) ? Number(row[7]) : NaN;
        return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
    }

    function applyMaxRanks() {
        const ranks = getRankRow();
        const bonuses = getBonusList();
        if (!ranks || !bonuses) {
            return false;
        }
        const count = Math.min(ranks.length, bonuses.length);
        for (let index = 0; index < count; index += 1) {
            const max = maxRankFor(index, bonuses);
            if (max > 0 && Number(ranks[index]) < max) {
                ranks[index] = max;
            }
        }
        return true;
    }

    function enable() {
        const ranks = getRankRow();
        const bonuses = getBonusList();
        if (!ranks || !bonuses) {
            api.log('Guild bonuses are not available yet');
            return;
        }
        snapshot = ranks.slice();
        enabled = true;
        applyMaxRanks();
        api.log('Free Guild Bonuses enabled: every guild bonus is max rank (client-side)');
    }

    function disable() {
        enabled = false;
        const ranks = getRankRow();
        if (ranks && Array.isArray(snapshot)) {
            for (let index = 0; index < ranks.length; index += 1) {
                if (index < snapshot.length) {
                    ranks[index] = snapshot[index];
                }
            }
        }
        snapshot = null;
        api.log('Free Guild Bonuses disabled');
    }

    function toggle() {
        if (enabled) {
            disable();
        } else {
            enable();
        }
    }

    api.command('freeguild', toggle, 'max out every guild bonus rank locally', { world: 'all' });
    api.command('guildbonuses', toggle, 'max out every guild bonus rank locally', { world: 'all' });
    api.command('maxguild', toggle, 'max out every guild bonus rank locally', { world: 'all' });
    api.menu('Free Guild Bonuses', toggle, 'max out every guild bonus rank locally; the server may resync', { world: 'all' });
    api.feature({
        name: 'Free Guild Bonuses',
        active: () => enabled,
        status() {
            const ranks = getRankRow();
            const bonuses = getBonusList();
            const lines = [`Free Guild Bonuses: ${enabled ? 'ON' : 'OFF'}`];
            if (ranks && bonuses) {
                const count = Math.min(ranks.length, bonuses.length);
                const current = [];
                const max = [];
                for (let index = 0; index < count; index += 1) {
                    current.push(Number(ranks[index]) || 0);
                    max.push(maxRankFor(index, bonuses));
                }
                lines.push(`Ranks: ${current.join(' / ')}`);
                lines.push(`Max: ${max.join(' / ')}`);
            }
            lines.push('Toggle via F8 menu > Free Guild Bonuses');
            return lines;
        },
    });

    api.onTick(() => {
        if (enabled) {
            applyMaxRanks();
        }
    }, 1500);

    api.feature({
        name: 'Guild Bonuses',
        setup() {
            api.log('Guild settings ready: F8 menu > Free Guild Bonuses');
        },
    });

    api.onCleanup(() => {
        if (enabled) {
            disable();
        }
    });
})();
