(function summoningTweaksFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] summoning tweaks require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const SUMMON_FN = '_customBlock_Summoning';
    const PATCH_FLAG = '__idleonSummoningTweakPatch';
    const GROUP = 'Global/Summoning';
    const ESSENCE_AMOUNT = 1000000000;

    let freeEnabled = false;
    let winEnabled = false;
    let hooks = [];

    function findHolders() {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[SUMMON_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[SUMMON_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                const type = String(args[0]);
                if (freeEnabled && (type === 'UpgCost' || type === 'RerollCost')) {
                    return 0;
                }
                if (winEnabled) {
                    if (type === 'EnemyHP') {
                        return 1;
                    }
                    if (type === 'EnemyDMG') {
                        return 0;
                    }
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[SUMMON_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[SUMMON_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[SUMMON_FN] = original;
            }
        }
        hooks = [];
    }

    function maybeRestore() {
        if (!freeEnabled && !winEnabled) {
            restorePatch();
        }
    }

    function topUpEssence() {
        const gga = api.getGGA();
        const summon = gga && gga.Summon;
        const essence = summon && summon[0];
        if (!Array.isArray(essence)) {
            return;
        }
        for (let index = 0; index < essence.length; index += 1) {
            if (Number(essence[index]) < ESSENCE_AMOUNT) {
                essence[index] = ESSENCE_AMOUNT;
            }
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
            api.command(command, toggle, description, { world: GROUP });
        }
        api.menu(featureName, toggle, description, { world: GROUP });
        api.feature({
            name: featureName,
            world: GROUP,
            active: () => enabled,
            status() {
                const value = sample();
                return [
                    `${featureName}: ${enabled ? 'ON' : 'OFF'}`,
                    value === null ? '' : String(value),
                    `Toggle via F8 menu > Summoning > ${featureName}`,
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

    const stopFree = makeToggle({
        featureName: 'Free Summoning Upgrades',
        commands: ['freesummoning', 'summonupg'],
        description: 'summoning upgrades and rerolls cost nothing, and essence is topped up',
        sample() {
            const holder = findHolders()[0];
            if (!holder) {
                return null;
            }
            try {
                return `Upgrade 1 cost: ${holder[SUMMON_FN]('UpgCost', 0, 0)}`;
            } catch {
                return null;
            }
        },
        apply(on) {
            freeEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    freeEnabled = false;
                    return false;
                }
                topUpEssence();
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    const stopWin = makeToggle({
        featureName: 'Always Win Summoning Battles',
        commands: ['summonwin', 'winsummon'],
        description: 'summoning battle enemies have 1 HP and deal no damage',
        sample() {
            const holder = findHolders()[0];
            if (!holder) {
                return null;
            }
            try {
                return `Enemy HP / DMG: ${holder[SUMMON_FN]('EnemyHP', 0)} / ${holder[SUMMON_FN]('EnemyDMG', 0)}`;
            } catch {
                return null;
            }
        },
        apply(on) {
            winEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    winEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    api.onTick(() => {
        if (freeEnabled) {
            ensurePatch();
            topUpEssence();
        }
        if (winEnabled) {
            ensurePatch();
        }
    }, 1500);

    api.feature({
        name: 'Summoning Tweaks',
        world: GROUP,
        setup() {
            api.log('Summoning settings ready: F8 menu > Summoning > Free Summoning Upgrades / Always Win Summoning Battles');
        },
    });

    api.onCleanup(() => {
        stopFree();
        stopWin();
        restorePatch();
    });
})();
