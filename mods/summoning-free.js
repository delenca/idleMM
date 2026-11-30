(function summoningFreeFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] summoning freebies require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOLDER_KEY = 'scripts.ActorEvents_579';
    const SUMMONING_FLAG = '__idleonFreeSummoningPatch';
    const BUBBA_FLAG = '__idleonFreeBubbaPatch';

    let vaultFree = false;
    let codexFree = false;
    let orionFree = false;
    let rooFree = false;
    let poppyFree = false;
    let bubbaFree = false;

    let summoningOriginal = null;
    let summoningPatched = null;
    let bubbaOriginal = null;
    let bubbaPatched = null;

    function getHolder() {
        const game = api.getGame();
        return (game && game[HOLDER_KEY]) || null;
    }

    function safeCall(holder, name, args) {
        if (!holder || typeof holder[name] !== 'function') {
            return null;
        }
        try {
            return holder[name](...args);
        } catch {
            return null;
        }
    }

    function ensureSummoningPatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_Summoning;
        if (!holder || typeof current !== 'function') {
            api.log('Summoning cost function not available yet');
            return false;
        }
        if (current[SUMMONING_FLAG]) {
            return true;
        }

        summoningOriginal = current;
        summoningPatched = function (...args) {
            const type = String(args[0]);
            if (vaultFree && type === 'VaultUpgCost') {
                return 0;
            }
            if (codexFree && type === 'GrimoireUpgCost') {
                return 0;
            }
            if (orionFree && type === 'OwlCost') {
                return 0;
            }
            if (rooFree && type === 'RooCost') {
                return 0;
            }
            if (poppyFree && type === 'RooCost_T') {
                return 0;
            }
            return summoningOriginal.apply(this, args);
        };
        summoningPatched[SUMMONING_FLAG] = true;
        holder._customBlock_Summoning = summoningPatched;
        return true;
    }

    function restoreSummoningPatch() {
        if (vaultFree || codexFree || orionFree || rooFree || poppyFree) {
            return;
        }
        const holder = getHolder();
        const current = holder && holder._customBlock_Summoning;
        if (holder && summoningOriginal && (current === summoningPatched || (current && current[SUMMONING_FLAG]))) {
            holder._customBlock_Summoning = summoningOriginal;
        }
        summoningOriginal = null;
        summoningPatched = null;
    }

    function ensureBubbaPatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_Bubbastuff;
        if (!holder || typeof current !== 'function') {
            api.log('Bubba cost function not available yet');
            return false;
        }
        if (current[BUBBA_FLAG]) {
            return true;
        }

        bubbaOriginal = current;
        bubbaPatched = function (...args) {
            if (bubbaFree && String(args[0]) === 'UpgCost') {
                return 0;
            }
            return bubbaOriginal.apply(this, args);
        };
        bubbaPatched[BUBBA_FLAG] = true;
        holder._customBlock_Bubbastuff = bubbaPatched;
        return true;
    }

    function restoreBubbaPatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_Bubbastuff;
        if (holder && bubbaOriginal && (current === bubbaPatched || (current && current[BUBBA_FLAG]))) {
            holder._customBlock_Bubbastuff = bubbaOriginal;
        }
        bubbaOriginal = null;
        bubbaPatched = null;
    }

    function sampleSummoning(type, args = []) {
        return safeCall(getHolder(), '_customBlock_Summoning', [type, ...args]);
    }

    function sampleBubba() {
        return safeCall(getHolder(), '_customBlock_Bubbastuff', ['UpgCost', 0, 0]);
    }

    function makeToggle({ featureName, commands, menuName, description, world = 'W6', sample }) {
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

        function apply(on) {
            if (on) {
                setFlag(true);
                if (!ensure()) {
                    setFlag(false);
                    return false;
                }
                return true;
            }
            setFlag(false);
            restore();
            return true;
        }

        let setFlag = () => {};
        let ensure = () => true;
        let restore = () => {};

        if (menuName === 'Free Bubba Upgrades') {
            setFlag = (value) => {
                bubbaFree = value;
            };
            ensure = ensureBubbaPatch;
            restore = restoreBubbaPatch;
        } else {
            const flagName = {
                'Free Vault Upgrades': 'vaultFree',
                'Free Codex Upgrades': 'codexFree',
                'Free Orion Upgrades': 'orionFree',
                'Free Roo Upgrades': 'rooFree',
                'Free Poppy Upgrades': 'poppyFree',
            }[featureName];
            setFlag = (value) => {
                if (flagName === 'vaultFree') vaultFree = value;
                if (flagName === 'codexFree') codexFree = value;
                if (flagName === 'orionFree') orionFree = value;
                if (flagName === 'rooFree') rooFree = value;
                if (flagName === 'poppyFree') poppyFree = value;
            };
            ensure = ensureSummoningPatch;
            restore = restoreSummoningPatch;
        }

        for (const command of commands) {
            api.command(command, toggle, description, { world });
        }
        api.menu(menuName, toggle, description, { world });
        api.feature({
            name: featureName,
            world,
            active: () => enabled,
            status() {
                const value = sample();
                return [
                    `${featureName}: ${enabled ? 'ON' : 'OFF'}`,
                    value === null ? '' : String(value),
                    `Toggle via F8 menu > ${menuName}`,
                ];
            },
        });
    }

    makeToggle({
        featureName: 'Free Vault Upgrades',
        commands: ['freevault'],
        menuName: 'Free Vault Upgrades',
        description: 'free World 6 Vault upgrades',
        sample() {
            const cost = sampleSummoning('VaultUpgCost', [0, 0]);
            return cost === null ? null : `Vault upgrade 1 cost: ${cost}`;
        },
    });

    makeToggle({
        featureName: 'Free Codex Upgrades',
        commands: ['freecodex', 'freegrimoire'],
        menuName: 'Free Codex Upgrades',
        description: 'free World 6 Codex/Grimoire upgrades',
        sample() {
            const cost = sampleSummoning('GrimoireUpgCost', [0, 0]);
            return cost === null ? null : `Codex upgrade 1 cost: ${cost}`;
        },
    });

    makeToggle({
        featureName: 'Free Orion Upgrades',
        commands: ['freeorion'],
        menuName: 'Free Orion Upgrades',
        description: 'free Orion feather upgrades',
        sample() {
            const cost = sampleSummoning('OwlCost', [0, 0]);
            return cost === null ? null : `Orion upgrade 1 cost: ${cost}`;
        },
    });

    makeToggle({
        featureName: 'Free Roo Upgrades',
        commands: ['freeroo'],
        menuName: 'Free Roo Upgrades',
        description: 'free Roo fishing upgrades',
        sample() {
            const cost = sampleSummoning('RooCost', [0, 0]);
            return cost === null ? null : `Roo upgrade 1 cost: ${cost}`;
        },
    });

    makeToggle({
        featureName: 'Free Poppy Upgrades',
        commands: ['freepoppy', 'freetarpit'],
        menuName: 'Free Poppy Upgrades',
        description: 'free Poppy Tar Pit upgrades',
        sample() {
            const cost = sampleSummoning('RooCost_T', [0, 0]);
            return cost === null ? null : `Poppy Tar Pit upgrade 1 cost: ${cost}`;
        },
    });

    makeToggle({
        featureName: 'Free Bubba Upgrades',
        commands: ['freebubba'],
        menuName: 'Free Bubba Upgrades',
        description: 'free Bubba Arctic Market upgrades',
        world: 'W3',
        sample() {
            const cost = sampleBubba();
            return cost === null ? null : `Bubba upgrade 1 cost: ${cost}`;
        },
    });

    api.feature({
        name: 'Summoning Freebies',
        world: 'W6',
        setup() {
            api.log('Summoning settings ready: F8 menu > Free Vault / Free Codex / Free Orion / Free Roo / Free Poppy Upgrades');
        },
    });

    api.onCleanup(() => {
        vaultFree = false;
        codexFree = false;
        orionFree = false;
        rooFree = false;
        poppyFree = false;
        bubbaFree = false;
        restoreSummoningPatch();
        restoreBubbaPatch();
    });
})();
