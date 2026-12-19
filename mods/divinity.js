(function divinityFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] divinity features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const DIVINITY_FN = '_customBlock_Divinity';
    const PATCH_FLAG = '__idleonDivinityPatch';
    const GROUP = 'Global/Divinity';
    const BLESSING_START = 28;

    let freeEnabled = false;
    let blessingsEnabled = false;
    let hooks = [];
    let blessingSnapshot = null;

    function findHolders() {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[DIVINITY_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function callDivinity(type, ...args) {
        const holder = findHolders()[0];
        if (!holder) {
            return null;
        }
        try {
            return holder[DIVINITY_FN](type, ...args);
        } catch {
            return null;
        }
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[DIVINITY_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                if (freeEnabled && String(args[0]) === 'OfferingCost') {
                    return 0;
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[DIVINITY_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[DIVINITY_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[DIVINITY_FN] = original;
            }
        }
        hooks = [];
    }

    function getGodsCount() {
        const lists = api.getCList();
        const gods = lists && lists.GodsInfo;
        return Array.isArray(gods) ? gods.length : 0;
    }

    function applyBlessings() {
        const gga = api.getGGA();
        const divinity = gga && gga.Divinity;
        if (!Array.isArray(divinity)) {
            return false;
        }
        const maxLevel = Number(callDivinity('BlessingMaxLV', 0, 0));
        if (!Number.isFinite(maxLevel) || maxLevel <= 0) {
            return false;
        }
        if (!blessingSnapshot) {
            blessingSnapshot = [];
        }
        const gods = getGodsCount();
        for (let god = 0; god < gods; god += 1) {
            const index = BLESSING_START + god;
            if (blessingSnapshot[god] === undefined) {
                blessingSnapshot[god] = divinity[index];
            }
            if (Number(divinity[index]) < maxLevel) {
                divinity[index] = maxLevel;
            }
        }
        return true;
    }

    function restoreBlessings() {
        const gga = api.getGGA();
        const divinity = gga && gga.Divinity;
        if (Array.isArray(divinity) && Array.isArray(blessingSnapshot)) {
            for (let god = 0; god < blessingSnapshot.length; god += 1) {
                if (blessingSnapshot[god] !== undefined) {
                    divinity[BLESSING_START + god] = blessingSnapshot[god];
                }
            }
        }
        blessingSnapshot = null;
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
                    `Toggle via F8 menu > Divinity > ${featureName}`,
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
        featureName: 'Free Divinity Upgrades',
        commands: ['freedivinity', 'freedom'],
        description: 'Divinity offering upgrades cost nothing',
        sample() {
            const cost = callDivinity('OfferingCost', 0, 0);
            return cost === null ? null : `Offering cost: ${cost}`;
        },
        apply(on) {
            freeEnabled = on;
            if (on) {
                if (!ensurePatch()) {
                    freeEnabled = false;
                    api.log('Divinity helper not available yet');
                    return false;
                }
                return true;
            }
            restorePatch();
            return true;
        },
    });

    const stopBlessings = makeToggle({
        featureName: 'Max God Blessings',
        commands: ['maxblessings', 'godblessings'],
        description: 'every god blessing is at its maximum level',
        sample() {
            const maxLevel = callDivinity('BlessingMaxLV', 0, 0);
            const gga = api.getGGA();
            const divinity = gga && gga.Divinity;
            const first = divinity ? divinity[BLESSING_START] : null;
            return maxLevel === null ? null : `God 1 blessing: ${first} / ${maxLevel}`;
        },
        apply(on) {
            blessingsEnabled = on;
            if (on) {
                if (!applyBlessings()) {
                    blessingsEnabled = false;
                    api.log('Divinity blessings are not available yet');
                    return false;
                }
                return true;
            }
            restoreBlessings();
            return true;
        },
    });

    api.onTick(() => {
        if (freeEnabled) {
            ensurePatch();
        }
        if (blessingsEnabled) {
            applyBlessings();
        }
    }, 1500);

    api.feature({
        name: 'Divinity Tweaks',
        world: GROUP,
        setup() {
            api.log('Divinity settings ready: F8 menu > Divinity > Free Divinity Upgrades / Max God Blessings');
        },
    });

    api.onCleanup(() => {
        stopFree();
        stopBlessings();
        restorePatch();
        restoreBlessings();
    });
})();
