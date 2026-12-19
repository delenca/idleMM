(function spawnTweaksFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] spawn tweaks require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const ARBITRARY_HOLDER_KEY = 'scripts.ActorEvents_12';
    const ARBITRARY_FLAG = '__idleonSpawnTweaksPatch';
    const CRYSTAL_TYPES = new Set(['CrystalSpawn', 'CrystalSpawnCAP']);

    let crystalEnabled = false;
    let giantEnabled = false;
    let arbitraryOriginal = null;
    let arbitraryPatched = null;

    function getHolder() {
        const game = api.getGame();
        return (game && game[ARBITRARY_HOLDER_KEY]) || null;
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

    function ensurePatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_ArbitraryCode;
        if (!holder || typeof current !== 'function') {
            api.log('Spawn roll function not available yet');
            return false;
        }
        if (current[ARBITRARY_FLAG]) {
            return true;
        }

        arbitraryOriginal = current;
        arbitraryPatched = function (...args) {
            const type = String(args[0]);
            if (crystalEnabled && CRYSTAL_TYPES.has(type)) {
                return 1;
            }
            if (giantEnabled && type === 'GiantMob') {
                return 1;
            }
            return arbitraryOriginal.apply(this, args);
        };
        arbitraryPatched[ARBITRARY_FLAG] = true;
        holder._customBlock_ArbitraryCode = arbitraryPatched;
        return true;
    }

    function restorePatch() {
        if (crystalEnabled || giantEnabled) {
            return;
        }
        const holder = getHolder();
        const current = holder && holder._customBlock_ArbitraryCode;
        if (holder && arbitraryOriginal && (current === arbitraryPatched || (current && current[ARBITRARY_FLAG]))) {
            holder._customBlock_ArbitraryCode = arbitraryOriginal;
        }
        arbitraryOriginal = null;
        arbitraryPatched = null;
    }

    function sample(type) {
        return safeCall(getHolder() && getHolder()._customBlock_ArbitraryCode, [type]);
    }

    function toggleCrystal() {
        if (crystalEnabled) {
            crystalEnabled = false;
            restorePatch();
            api.log('Crystal Mobs 100% Spawn disabled');
            return;
        }
        crystalEnabled = true;
        if (!ensurePatch()) {
            crystalEnabled = false;
            return;
        }
        api.log('Crystal Mobs 100% Spawn enabled: every crystal spawn roll succeeds');
    }

    function toggleGiant() {
        if (giantEnabled) {
            giantEnabled = false;
            window.__idleonModGiantAllMaps = false;
            restorePatch();
            api.log('Giant Monsters Always Spawn disabled');
            return;
        }
        giantEnabled = true;
        window.__idleonModGiantAllMaps = true;
        if (!ensurePatch()) {
            giantEnabled = false;
            window.__idleonModGiantAllMaps = false;
            return;
        }
        api.log('Giant Monsters Always Spawn enabled: every giant spawn roll succeeds on every map');
    }

    api.command('crystalspawn', toggleCrystal, 'make every crystal mob spawn roll succeed', { world: 'all' });
    api.command('crystal', toggleCrystal, 'make every crystal mob spawn roll succeed', { world: 'all' });
    api.menu('Crystal Mobs 100% Spawn', toggleCrystal, 'force every crystal mob spawn roll to succeed', { world: 'all' });
    api.feature({
        name: 'Crystal Mobs 100% Spawn',
        active: () => crystalEnabled,
        status() {
            const spawn = sample('CrystalSpawn');
            const cap = sample('CrystalSpawnCAP');
            return [
                `Crystal Mobs 100% Spawn: ${crystalEnabled ? 'ON' : 'OFF'}`,
                spawn === null || cap === null ? '' : `Spawn / cap: ${spawn} / ${cap}`,
                'Toggle via F8 menu > Crystal Mobs 100% Spawn',
            ];
        },
    });

    api.command('giantmobs', toggleGiant, 'make giant monster spawn rolls always succeed', { world: 'all' });
    api.command('giants', toggleGiant, 'make giant monster spawn rolls always succeed', { world: 'all' });
    api.menu('Giant Monsters Always Spawn', toggleGiant, 'force every giant monster spawn roll to succeed on every map', { world: 'all' });
    api.feature({
        name: 'Giant Monsters Always Spawn',
        world: 'all',
        active: () => giantEnabled,
        status() {
            const roll = sample('GiantMob');
            const map = api.getCurrentMapId();
            return [
                `Giant Monsters Always Spawn: ${giantEnabled ? 'ON' : 'OFF'}`,
                roll === null ? '' : `Giant roll chance: ${roll}`,
                map === null ? '' : `Current map: ${map}`,
                'Toggle via F8 menu > Giant Monsters Always Spawn',
            ];
        },
    });

    api.feature({
        name: 'Spawn Tweaks',
        setup() {
            api.log('Spawn settings ready: F8 menu > Crystal Mobs 100% Spawn / Giant Monsters Always Spawn');
        },
    });

    api.onCleanup(() => {
        crystalEnabled = false;
        giantEnabled = false;
        restorePatch();
    });
})();
