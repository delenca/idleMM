(function obolsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] obol features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const CODE_FN = '_customBlock_RunCodeOfTypeXforThingY';
    const PATCH_FLAG = '__idleonObolPatch';
    const GROUP = 'Global/Obols';
    const FREE_TYPES = new Set(['ObolRerollCostMoney', 'ObolRerollCostFrag']);
    // The game rejects zero-cost purchases, so the cheap setting charges 1.
    const CHEAP_COST = 1;

    let cheapEnabled = false;
    let successEnabled = false;
    let oneObolEnabled = false;
    let hooks = [];

    function findHolders() {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[CODE_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[CODE_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                if (cheapEnabled && FREE_TYPES.has(String(args[0]))) {
                    return CHEAP_COST;
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[CODE_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[CODE_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[CODE_FN] = original;
            }
        }
        hooks = [];
    }

    function clampAltarCosts() {
        // The altar caches its prices when it opens, so refresh them to the
        // cheap cost while the setting is on.
        const game = api.getGame();
        const gga = api.getGGA();
        const actors = gga && gga.PixelHelperActor;
        if (!game || !Array.isArray(actors)) {
            return;
        }
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (typeof holder !== 'function' || !holder.prototype || !('_ScrollCircleINFO' in holder.prototype)) {
                continue;
            }
            const short = key.split('.').pop();
            for (const actor of actors) {
                let behavior = null;
                try {
                    behavior = actor && actor.behaviors && typeof actor.behaviors.getBehavior === 'function'
                        ? actor.behaviors.getBehavior(short)
                        : null;
                } catch {
                    behavior = null;
                }
                const costs = behavior && behavior._ScrollCircleINFO && behavior._ScrollCircleINFO[36];
                if (!Array.isArray(costs)) {
                    continue;
                }
                for (let index = 0; index < costs.length; index += 1) {
                    if (Number(costs[index]) > CHEAP_COST) {
                        costs[index] = CHEAP_COST;
                    }
                }
            }
        }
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
                    `Toggle via F8 menu > Obols > ${featureName}`,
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

    const stopCheap = makeToggle({
        featureName: 'Cheap Obol Upgrades',
        commands: ['obolcheap', 'cheapobol'],
        description: 'Obol Altar rerolls and upgrades cost 1 copper and 1 fragment',
        sample() {
            return 'Obol Altar money and fragment costs return 1';
        },
        apply(on) {
            cheapEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    cheapEnabled = false;
                    api.log('Obol cost helper not available yet');
                    return false;
                }
                return true;
            }
            restorePatch();
            return true;
        },
    });

    const stopSuccess = makeToggle({
        featureName: 'Obol Upgrade Always Succeeds',
        commands: ['obolwin', 'obolsuccess'],
        description: 'the Obol Altar rarity upgrade never fails',
        sample() {
            return 'The rarity upgrade roll always succeeds';
        },
        apply(on) {
            successEnabled = on;
            setFlag('__idleonModObolSuccess', on);
            return true;
        },
    });

    const stopOneObol = makeToggle({
        featureName: 'Obol Combine Needs 1 Obol',
        commands: ['obolone'],
        description: 'the Obol Altar combine action only needs one equipped obol',
        sample() {
            return 'The second obol slot no longer has to be filled';
        },
        apply(on) {
            oneObolEnabled = on;
            setFlag('__idleonModObolOne', on);
            return true;
        },
    });

    api.onTick(() => {
        if (cheapEnabled) {
            ensurePatch();
            clampAltarCosts();
        }
    }, 1500);

    api.feature({
        name: 'Obol Tweaks',
        world: GROUP,
        setup() {
            api.log('Obol settings ready: F8 menu > Obols > Cheap Obol Upgrades / Obol Upgrade Always Succeeds / Obol Combine Needs 1 Obol');
        },
    });

    api.onCleanup(() => {
        stopCheap();
        stopSuccess();
        stopOneObol();
        restorePatch();
    });
})();
