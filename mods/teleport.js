(function teleportFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] teleport feature requires the runtime');
        return;
    }

    const api = window.IdleonMod;

    function normalize(value) {
        return String(value == null ? '' : value).toLowerCase().replace(/[\s_]+/g, '');
    }

    function getLists() {
        const gga = api.getGGA();
        const lists = gga && gga.CustomLists && gga.CustomLists.h;
        if (!lists || !lists.MapName || !lists.MapDispName) {
            return null;
        }
        return {
            internal: Array.from(lists.MapName),
            display: Array.from(lists.MapDispName),
        };
    }

    function findMap(query) {
        const lists = getLists();
        if (!lists) {
            return { error: 'CustomLists.MapName not available yet' };
        }

        const needle = normalize(query);
        if (!needle) {
            return { error: 'Usage: tp <map name>' };
        }

        const matches = [];
        for (let id = 0; id < lists.internal.length; id++) {
            const internal = lists.internal[id];
            const display = lists.display[id];
            if (!internal || internal === 'Z' || internal === 'NOTHINGLOL') {
                continue;
            }
            const internalNorm = normalize(internal);
            const displayNorm = normalize(display);
            let score = 0;
            if (internalNorm === needle || displayNorm === needle) {
                score = 100;
            } else if (internalNorm.startsWith(needle) || displayNorm.startsWith(needle)) {
                score = 50;
            } else if (internalNorm.includes(needle) || displayNorm.includes(needle)) {
                score = 10;
            }
            if (score > 0) {
                matches.push({ id, internal, display, score });
            }
        }

        matches.sort((a, b) => b.score - a.score || a.id - b.id);
        return { matches, best: matches[0] || null };
    }

    function getTeleportFn() {
        const game = api.getGame();
        const behavior = game && game['scripts.ActorEvents_189'];
        return behavior && behavior._customBlock_Teleport;
    }

    function teleportTo(id, result) {
        const fn = getTeleportFn();
        if (typeof fn !== 'function') {
            api.log('Teleport function unavailable in this game build');
            return false;
        }
        try {
            fn(id);
            api.log(`Teleporting to ${result.display} (${result.internal}) [id ${id}]`);
            return true;
        } catch (error) {
            api.log(`Teleport failed: ${error.message}`);
            return false;
        }
    }

    api.command('tp', (args) => {
        const query = args.trim();
        if (/^\d+$/.test(query)) {
            const id = Number(query);
            const lists = getLists();
            if (lists && id >= 0 && id < lists.internal.length && lists.internal[id] !== 'Z') {
                teleportTo(id, {
                    id,
                    internal: lists.internal[id],
                    display: lists.display[id],
                });
            } else {
                api.log(`Invalid map id: ${id}`);
            }
            return;
        }
        const result = findMap(query);
        if (result.error) {
            api.log(result.error);
            return;
        }
        if (!result.best) {
            api.log(`No map matched "${query}". Try: maps ${query}`);
            return;
        }
        if (result.matches.length > 1 && result.best.score < 100) {
            const others = result.matches
                .slice(0, 5)
                .map((match) => `${match.display} [${match.id}]`)
                .join(', ');
            api.log(`Best match: ${result.best.display} [${result.best.id}]. Others: ${others}`);
        }
        teleportTo(result.best.id, result.best);
    }, 'teleport to a map by name, e.g. "tp Spore Meadows" or "tp 12"');

    api.command('maps', (args) => {
        const lists = getLists();
        if (!lists) {
            api.log('CustomLists.MapName not available yet');
            return;
        }
        const filter = normalize(args.trim());
        const rows = [];
        for (let id = 0; id < lists.internal.length; id++) {
            const internal = lists.internal[id];
            const display = lists.display[id];
            if (!internal || internal === 'Z' || internal === 'NOTHINGLOL') {
                continue;
            }
            if (filter && !normalize(internal).includes(filter) && !normalize(display).includes(filter)) {
                continue;
            }
            rows.push(`${String(id).padStart(3, ' ')}  ${internal}  (${display})`);
            if (rows.length >= 40) {
                break;
            }
        }
        if (!rows.length) {
            api.log('No maps found');
            return;
        }
        api.log(`Maps${filter ? ` matching "${args.trim()}"` : ''}:`);
        for (const row of rows) {
            api.log(row);
        }
        if (rows.length === 40) {
            api.log('(showing first 40; narrow your search)');
        }
    }, 'list maps, optionally filtered by name');

    api.command('whereami', () => {
        const gga = api.getGGA();
        const lists = getLists();
        const id = gga && gga.CurrentMap;
        const internal = lists && lists.internal[id];
        const display = lists && lists.display[id];
        api.log(`Current map: ${display || internal || 'unknown'} (${internal || '?'}) [id ${id}]`);
    }, 'show the current map name and id');

    api.feature({
        name: 'Teleport',
        setup() {
            api.log('teleport ready: tp <map name>, maps [filter], whereami');
        },
    });
})();
