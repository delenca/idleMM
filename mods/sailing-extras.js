(function sailingExtrasFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] sailing extras require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const SAIL_FN = '_customBlock_Sailing';
    const PATCH_FLAG = '__idleonSailingExtrasPatch';
    const GROUP = 'Global/Sailing';

    let instantEnabled = false;
    let treasureEnabled = false;
    let artifactEnabled = false;
    let hooks = [];

    function findHolders() {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[SAIL_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[SAIL_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                const type = String(args[0]);
                if (instantEnabled && type === 'Minimumtraveltime') {
                    return 0.1;
                }
                if (treasureEnabled && type === 'RareTreasureChance') {
                    return 1;
                }
                const result = original.apply(this, args);
                if (artifactEnabled && type === 'ArtifactChance') {
                    const number = Number(result);
                    if (Number.isFinite(number)) {
                        return number * 100;
                    }
                }
                return result;
            };
            patched[PATCH_FLAG] = true;
            holder[SAIL_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[SAIL_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[SAIL_FN] = original;
            }
        }
        hooks = [];
    }

    function maybeRestore() {
        if (!instantEnabled && !treasureEnabled && !artifactEnabled) {
            restorePatch();
        }
    }

    function makeToggle({ featureName, commands, description, apply }) {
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
            status: () => [`${featureName}: ${enabled ? 'ON' : 'OFF'}`, `Toggle via F8 menu > Sailing > ${featureName}`],
        });

        return () => {
            if (enabled) {
                apply(false);
                enabled = false;
            }
        };
    }

    const stopInstant = makeToggle({
        featureName: 'Instant Sailing Trips',
        commands: ['instantsail', 'fastsailtrips'],
        description: 'sailing trips take almost no time',
        apply(on) {
            instantEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    instantEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    const stopTreasure = makeToggle({
        featureName: 'Always Rare Treasure',
        commands: ['raretreasure', 'sailtreasure'],
        description: 'rare treasure chests always appear',
        apply(on) {
            treasureEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    treasureEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    const stopArtifact = makeToggle({
        featureName: 'Guaranteed Artifacts',
        commands: ['artifacts', 'sailartifacts'],
        description: 'artifact chance is multiplied by 100',
        apply(on) {
            artifactEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    artifactEnabled = false;
                    return false;
                }
                return true;
            }
            maybeRestore();
            return true;
        },
    });

    api.onTick(() => {
        if (instantEnabled || treasureEnabled || artifactEnabled) {
            ensurePatch();
        }
    }, 1500);

    api.feature({
        name: 'Sailing Extras',
        world: GROUP,
        setup() {
            api.log('Sailing settings ready: F8 menu > Sailing > Instant Sailing Trips / Always Rare Treasure / Guaranteed Artifacts');
        },
    });

    api.onCleanup(() => {
        stopInstant();
        stopTreasure();
        stopArtifact();
        restorePatch();
    });
})();
