(function towerDefenceFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] tower defence features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const WORSHIP_FN = '_customBlock_WorshipStuff';
    const TOWER_FN = '_customBlock_TowerStats';
    const PATCH_FLAG = '__idleonTowerDefencePatch';
    const START_WAVE_KEY = 'idleon-mod-td-start-wave';
    const MAX_START_WAVE = 999;

    let hpEnabled = false;
    let freeEnabled = false;
    let enemyEnabled = false;
    let startWave = readStoredStartWave();
    let lastStartWave = startWave > 0 ? startWave : 10;
    let worshipHooks = [];
    let towerHooks = [];

    function readStoredStartWave() {
        try {
            const stored = Number(window.localStorage.getItem(START_WAVE_KEY));
            if (Number.isFinite(stored) && stored >= 0) {
                return Math.min(MAX_START_WAVE, Math.floor(stored));
            }
        } catch {
            // localStorage can be unavailable; fall back to the normal start.
        }
        return 0;
    }

    function setStartWave(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return startWave;
        }
        startWave = Math.max(0, Math.min(MAX_START_WAVE, Math.floor(number)));
        window.__idleonModTdStartWave = startWave;
        try {
            window.localStorage.setItem(START_WAVE_KEY, String(startWave));
        } catch {
            // Ignore unavailable storage.
        }
        return startWave;
    }

    window.__idleonModTdStartWave = startWave;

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

    function wrapHolder(holder, fnName, hooks, shouldZero) {
        const current = holder[fnName];
        if (typeof current !== 'function' || current[PATCH_FLAG]) {
            return;
        }
        const original = current;
        const patched = function (...args) {
            if (freeEnabled && shouldZero(String(args[0]))) {
                return 0;
            }
            return original.apply(this, args);
        };
        patched[PATCH_FLAG] = true;
        holder[fnName] = patched;
        hooks.push({ holder, fnName, original, patched });
    }

    function ensurePatches() {
        for (const holder of findHolders(WORSHIP_FN)) {
            wrapHolder(holder, WORSHIP_FN, worshipHooks, (type) => type === 'NewTowerCost');
        }
        for (const holder of findHolders(TOWER_FN)) {
            wrapHolder(holder, TOWER_FN, towerHooks, (type) => type === 'cost');
        }
        return worshipHooks.length > 0 || towerHooks.length > 0;
    }

    function restoreHooks(hooks) {
        for (const { holder, fnName, original, patched } of hooks) {
            const current = holder && holder[fnName];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[fnName] = original;
            }
        }
        hooks.length = 0;
    }

    function setFlag(name, on) {
        if (on) {
            window[name] = true;
        } else {
            delete window[name];
        }
    }

    function makeToggle({ featureName, commands, description, sample, apply }) {
        let enabled = false;

        function toggle() {
            if (enabled) {
                apply(false);
                enabled = false;
                api.log(`${featureName} disabled`);
                return;
            }
            if (!apply(true)) {
                return;
            }
            enabled = true;
            api.log(`${featureName} enabled`);
        }

        for (const command of commands) {
            api.command(command, toggle, description, { world: 'W3' });
        }
        api.menu(featureName, toggle, description, { world: 'W3' });
        api.feature({
            name: featureName,
            world: 'W3',
            active: () => enabled,
            status() {
                const value = sample();
                return [
                    `${featureName}: ${enabled ? 'ON' : 'OFF'}`,
                    value === null ? '' : String(value),
                    `Toggle via F8 menu > ${featureName}`,
                ];
            },
        });

        return () => {
            if (enabled) {
                apply(false);
                enabled = false;
            }
        };
    }

    const stopHp = makeToggle({
        featureName: 'TD Health Always 20',
        commands: ['tdhp'],
        description: 'Tower Defence HP is pinned at 20 and never drops',
        sample() {
            return 'Pins the Tower Defence heart bar to 20/20';
        },
        apply(on) {
            hpEnabled = on;
            setFlag('__idleonModTdHp', on);
            return true;
        },
    });

    const stopFree = makeToggle({
        featureName: 'TD Free Towers & Upgrades',
        commands: ['tdfree'],
        description: 'Tower Defence tower builds and upgrades cost no points',
        sample() {
            return 'Tower build cost and upgrade cost return 0';
        },
        apply(on) {
            freeEnabled = on;
            if (on) {
                if (!ensurePatches()) {
                    freeEnabled = false;
                    api.log('Tower Defence cost helpers not available yet');
                    return false;
                }
                return true;
            }
            restoreHooks(worshipHooks);
            restoreHooks(towerHooks);
            return true;
        },
    });

    const stopEnemy = makeToggle({
        featureName: 'TD Enemies 1 HP',
        commands: ['tdenemy'],
        description: 'every Tower Defence enemy spawns with 1 HP',
        sample() {
            return 'Worship mobs spawn with 1 HP';
        },
        apply(on) {
            enemyEnabled = on;
            setFlag('__idleonModTdEnemy1', on);
            return true;
        },
    });

    api.command('tdwave', (args) => {
        const value = setStartWave(String(args || '').trim() || 0);
        api.log(`TD Start Wave: ${value === 0 ? 'normal start' : `wave index ${value}`}`);
    }, 'set the wave a Tower Defence run starts at (0 = normal)', { world: 'W3' });
    api.menu('TD Start Wave', () => {
        if (startWave > 0) {
            lastStartWave = startWave;
            setStartWave(0);
            api.log(`TD Start Wave disabled (saved wave ${lastStartWave})`);
        } else {
            setStartWave(lastStartWave);
            api.log(`TD Start Wave enabled: wave ${lastStartWave}`);
        }
    }, 'click to toggle; input sets the wave a Tower Defence run starts at (0 = normal)', {
        world: 'W3',
        control: 'number',
        min: 0,
        max: MAX_START_WAVE,
        step: 1,
        getValue: () => startWave,
        setValue: setStartWave,
        format: (value) => `wave ${value}`,
    });
    api.feature({
        name: 'TD Start Wave',
        world: 'W3',
        active: () => startWave > 0,
        status() {
            return [
                `TD Start Wave: ${startWave}`,
                'Applies when a Tower Defence run starts',
                'Set via F8 menu > TD Start Wave or "tdwave <n>"',
            ];
        },
    });

    function getSkillStats(type) {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder._customBlock_SkillStats === 'function') {
                try {
                    return holder._customBlock_SkillStats(type);
                } catch {
                    return null;
                }
            }
        }
        return null;
    }

    function restoreCharge() {
        // PlayerStuff[0] is the current Worship charge, which Tower Defence
        // spends; the maximum comes from the game's own skill stats.
        const gga = api.getGGA();
        const stuff = gga && gga.PlayerStuff;
        if (!stuff || typeof stuff.length !== 'number') {
            api.log('TD charge data not available yet');
            return;
        }
        const current = Number(stuff[0]) || 0;
        const max = Number(getSkillStats('WorshipChargeMax'));
        const target = Number.isFinite(max) && max > 0 ? max : Math.max(current, 1);
        stuff[0] = target;
        api.log(`TD charge restored: ${Math.round(current)} -> ${Math.round(target)}`);
    }

    api.menu('TD Restore Charge', restoreCharge, 'refill the Worship charge used by Tower Defence', { world: 'W3', keepOpen: true });
    api.command('tdcharge', restoreCharge, 'refill the Worship charge used by Tower Defence', { world: 'W3' });

    api.onTick(() => {
        if (freeEnabled) {
            ensurePatches();
        }
    }, 1500);

    api.feature({
        name: 'Tower Defence Tweaks',
        world: 'W3',
        setup() {
            api.log('Tower Defence settings ready: F8 menu > TD Health Always 20 / TD Free Towers & Upgrades / TD Enemies 1 HP');
        },
    });

    api.onCleanup(() => {
        stopHp();
        stopFree();
        stopEnemy();
        restoreHooks(worshipHooks);
        restoreHooks(towerHooks);
    });
})();
