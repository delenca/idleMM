(function guildTasksFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] guild tasks requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOLDER_KEY = 'scripts.ActorEvents_266';
    const METHOD = '_customBlock_TaskProgress';
    const PATCH_FLAG = '__idleonGuildTasksPatch';
    const DEFEAT_MONSTERS = 0;
    const GP_MULT_KEY = 'idleon-mod-guild-point-multiplier';
    const MAX_GP_MULTIPLIER = 1000;

    let enabled = false;
    let gpBoostEnabled = false;
    let gpMultiplier = readStoredGpMultiplier();
    let originalMethod = null;
    let patchedMethod = null;
    let requirementOriginal = null;
    let originals = null;

    function readStoredGpMultiplier() {
        try {
            const stored = Number(window.localStorage.getItem(GP_MULT_KEY));
            if (Number.isFinite(stored) && stored >= 1) {
                return Math.min(MAX_GP_MULTIPLIER, Math.floor(stored));
            }
        } catch {
            // localStorage can be unavailable; fall back to no multiplier.
        }
        return 1;
    }

    function setGpMultiplier(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return gpMultiplier;
        }
        gpMultiplier = Math.max(1, Math.min(MAX_GP_MULTIPLIER, Math.floor(number)));
        if (gpBoostEnabled) {
            window.__idleonModGuildPointsMulti = gpMultiplier;
        }
        try {
            window.localStorage.setItem(GP_MULT_KEY, String(gpMultiplier));
        } catch {
            // Ignore unavailable storage.
        }
        return gpMultiplier;
    }

    window.__idleonModGuildPointsMulti = 1;

    function getRows() {
        const gga = api.getGGA();
        const rows = gga && gga.GuildTasks;
        return Array.isArray(rows) && rows.length >= 10 ? rows : null;
    }

    function getTaskList() {
        const gga = api.getGGA();
        const lists = gga && gga.CustomLists && gga.CustomLists.h;
        const tasks = lists && lists.GuildGPtasks;
        return Array.isArray(tasks) ? tasks : null;
    }

    function findHolder() {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        const direct = game[HOLDER_KEY];
        if (direct && typeof direct[METHOD] === 'function') {
            return direct;
        }
        for (const key of Object.keys(game)) {
            const value = game[key];
            if (value && typeof value[METHOD] === 'function') {
                return value;
            }
        }
        return null;
    }

    function rememberOriginals(rows) {
        if (originals) {
            return;
        }
        originals = [];
        for (let i = 1; i < 10; i++) {
            const row = rows[i];
            originals.push(Array.isArray(row) ? [row[0], row[1], row[2]] : null);
        }
    }

    function patchRequirement() {
        const tasks = getTaskList();
        const defeat = tasks && tasks[DEFEAT_MONSTERS];
        if (!Array.isArray(defeat)) {
            return false;
        }
        if (requirementOriginal === null) {
            requirementOriginal = defeat[1];
        }
        if (defeat[1] !== '1') {
            defeat[1] = '1';
        }
        return true;
    }

    function restoreRequirement() {
        if (requirementOriginal === null) {
            return;
        }
        const tasks = getTaskList();
        const defeat = tasks && tasks[DEFEAT_MONSTERS];
        if (Array.isArray(defeat)) {
            defeat[1] = requirementOriginal;
        }
        requirementOriginal = null;
    }

    function setTasksToDefeatMonsters(reset) {
        const rows = getRows();
        if (!rows) {
            return false;
        }
        rememberOriginals(rows);
        for (let i = 1; i < 10; i++) {
            const row = rows[i];
            if (!Array.isArray(row)) {
                continue;
            }
            if (reset || Number(row[0]) !== DEFEAT_MONSTERS) {
                row[0] = DEFEAT_MONSTERS;
                row[1] = 0;
                row[2] = 0;
            }
        }
        patchRequirement();
        return true;
    }

    function getRequirement() {
        const tasks = getTaskList();
        const defeat = tasks && tasks[DEFEAT_MONSTERS];
        const requirement = Math.round(Number(defeat && defeat[1]));
        return Number.isFinite(requirement) && requirement > 0 ? requirement : 1;
    }

    function addProgress(amount) {
        const rows = getRows();
        if (!rows) {
            return;
        }
        const step = Math.max(0, Math.round(Number(amount) || 0));
        if (!step) {
            return;
        }
        const requirement = getRequirement();
        for (let i = 1; i < 10; i++) {
            const row = rows[i];
            if (Array.isArray(row) && Number(row[0]) === DEFEAT_MONSTERS) {
                row[2] = Math.min(requirement, Math.round(Number(row[2]) || 0) + step);
            }
        }
    }

    function restoreTasks() {
        const rows = getRows();
        const saved = originals;
        originals = null;
        if (rows && saved) {
            for (let i = 1; i < 10; i++) {
                const row = rows[i];
                const previous = saved[i - 1];
                if (!Array.isArray(row) || !previous) {
                    continue;
                }
                row[0] = previous[0];
                row[1] = previous[1];
                row[2] = previous[2];
            }
        }
        restoreRequirement();
    }

    function ensurePatch() {
        const holder = findHolder();
        if (!holder) {
            return false;
        }
        const current = holder[METHOD];
        if (typeof current !== 'function') {
            return false;
        }
        if (current[PATCH_FLAG]) {
            return true;
        }
        originalMethod = current;
        patchedMethod = function (e, t, i, n) {
            if (enabled && i === 'Guild' && Number(t) === DEFEAT_MONSTERS && Number(e) >= 0) {
                addProgress(n);
                return;
            }
            return originalMethod.apply(this, arguments);
        };
        patchedMethod[PATCH_FLAG] = true;
        holder[METHOD] = patchedMethod;
        return true;
    }

    function restorePatch() {
        const holder = findHolder();
        const current = holder && holder[METHOD];
        if (holder && originalMethod && (current === patchedMethod || (current && current[PATCH_FLAG]))) {
            holder[METHOD] = originalMethod;
        }
        originalMethod = null;
        patchedMethod = null;
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            restorePatch();
            restoreTasks();
            api.log('Easy Guild Tasks disabled');
            return;
        }
        enabled = true;
        if (!ensurePatch()) {
            api.log('Easy Guild Tasks: task helper not loaded yet, retrying');
        }
        setTasksToDefeatMonsters(true);
        api.log('Easy Guild Tasks enabled: every claimboard task is Defeat 1 Monster');
    }

    function describeTasks() {
        const rows = getRows();
        if (!rows) {
            return 'Guild task list not loaded';
        }
        const counts = {};
        for (let i = 1; i < 10; i++) {
            const type = Array.isArray(rows[i]) ? Number(rows[i][0]) : -1;
            counts[type] = (counts[type] || 0) + 1;
        }
        return `Task types: ${Object.keys(counts).map((type) => `${type}×${counts[type]}`).join(', ')}`;
    }

    function togglePoints() {
        gpBoostEnabled = !gpBoostEnabled;
        window.__idleonModGuildPointsMulti = gpBoostEnabled ? gpMultiplier : 1;
        api.log(`Guild Point Multiplier ${gpBoostEnabled ? `enabled: x${gpMultiplier}` : 'disabled'}`);
    }

    api.command('guildtasks', toggle, 'make every guild claimboard task defeat 1 monster', { world: 'all' });
    api.menu('Easy Guild Tasks', toggle, 'every guild claimboard task becomes defeat 1 monster', { world: 'all' });
    api.feature({
        name: 'Easy Guild Tasks',
        world: 'all',
        active: () => enabled,
        status() {
            return [
                `Easy Guild Tasks: ${enabled ? 'ON' : 'OFF'}`,
                describeTasks(),
                'Each task asks for 1 monster kill',
                'Toggle via F8 menu > Easy Guild Tasks',
            ];
        },
    });

    api.command('guildpoints', (args) => {
        const value = setGpMultiplier(String(args || '').trim() || 10);
        api.log(`Guild Point Multiplier: x${value}`);
    }, 'set the guild point multiplier for task rewards (guildpoints 10)', { world: 'all' });
    api.command('gp10x', () => {
        api.log(`Guild Point Multiplier: x${setGpMultiplier(10)}`);
    }, 'set the guild point multiplier to 10x', { world: 'all' });
    api.command('guildpoints10x', () => {
        api.log(`Guild Point Multiplier: x${setGpMultiplier(10)}`);
    }, 'set the guild point multiplier to 10x', { world: 'all' });
    api.menu('Guild Point Multiplier', togglePoints, 'turn the guild task point multiplier on or off', { world: 'all' });
    api.menu('Guild Point Multiplier Value', () => {
        api.log(`Guild Point Multiplier: x${gpMultiplier}`);
    }, 'input sets the multiplier for guild task point rewards', {
        world: 'all',
        control: 'number',
        min: 1,
        max: MAX_GP_MULTIPLIER,
        step: 1,
        getValue: () => gpMultiplier,
        setValue: setGpMultiplier,
        format: (value) => `x${value}`,
    });
    api.feature({
        name: 'Guild Point Multiplier',
        world: 'all',
        active: () => gpBoostEnabled && gpMultiplier > 1,
        status() {
            return [
                `Guild Point Multiplier: ${gpBoostEnabled && gpMultiplier > 1 ? `x${gpMultiplier}` : 'OFF'}`,
                'Claiming a guild task contributes its reward times this multiplier',
                'Toggle via F8 menu > Guild Point Multiplier; set the value in Guild Point Multiplier Value',
            ];
        },
    });

    api.onTick(() => {
        if (!enabled) {
            return;
        }
        ensurePatch();
        const rows = getRows();
        if (!rows) {
            return;
        }
        const tasks = getTaskList();
        const requirement = tasks && tasks[DEFEAT_MONSTERS] && tasks[DEFEAT_MONSTERS][1];
        let needsReset = false;
        for (let i = 1; i < 10; i++) {
            const row = rows[i];
            if (Array.isArray(row) && Number(row[0]) !== DEFEAT_MONSTERS) {
                needsReset = true;
                break;
            }
        }
        if (needsReset) {
            setTasksToDefeatMonsters(true);
        } else if (requirement !== '1') {
            patchRequirement();
        }
    }, 1000);

    api.onCleanup(() => {
        enabled = false;
        restorePatch();
        restoreTasks();
    });
})();
