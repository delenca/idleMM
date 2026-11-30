(function world4FreeFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] world 4 features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOLDER_KEY = 'scripts.ActorEvents_345';
    const ATOM_HOLDER_KEY = 'scripts.ActorEvents_579';
    const COOKING_FLAG = '__idleonFreeW4CookingR';
    const BREEDING_FLAG = '__idleonFreeW4Breeding';
    const PET_FLAG = '__idleonFastW4PetStuff';
    const ATOM_FLAG = '__idleonFreeAtomPatch';

    let menuFree = false;
    let kitchenFree = false;
    let breedingFree = false;
    let fastTeams = false;
    let sharedTeamHealth = false;
    let atomFree = false;

    let cookingOriginal = null;
    let cookingPatched = null;
    let breedingOriginal = null;
    let breedingPatched = null;
    let petOriginal = null;
    let petPatched = null;
    let atomOriginal = null;
    let atomPatched = null;

    function getHolder(key = HOLDER_KEY) {
        const game = api.getGame();
        return (game && game[key]) || null;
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

    function ensureCookingPatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_CookingR;
        if (!holder || typeof current !== 'function') {
            api.log('World 4 cooking function not available yet');
            return false;
        }
        if (current[COOKING_FLAG]) {
            return true;
        }

        cookingOriginal = current;
        cookingPatched = function (...args) {
            const type = String(args[0]);
            if (menuFree && type === 'CookingMenuMealCosts') {
                return 0;
            }
            if (kitchenFree && type === 'CookingUpgSpiceCostQty') {
                return 0;
            }
            return cookingOriginal.apply(this, args);
        };
        cookingPatched[COOKING_FLAG] = true;
        holder._customBlock_CookingR = cookingPatched;
        return true;
    }

    function ensureBreedingPatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_Breeding;
        if (!holder || typeof current !== 'function') {
            api.log('World 4 breeding function not available yet');
            return false;
        }
        if (current[BREEDING_FLAG]) {
            return true;
        }

        breedingOriginal = current;
        breedingPatched = function (...args) {
            if (breedingFree && String(args[0]) === 'PetUpgCostREAL') {
                return 0;
            }
            return breedingOriginal.apply(this, args);
        };
        breedingPatched[BREEDING_FLAG] = true;
        holder._customBlock_Breeding = breedingPatched;
        return true;
    }

    function ensurePetPatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_PetStuff;
        if (!holder || typeof current !== 'function') {
            api.log('Breeding team timing function not available yet');
            return false;
        }
        if (current[PET_FLAG]) {
            return true;
        }

        petOriginal = current;
        petPatched = function (...args) {
            const type = String(args[0]);
            if (fastTeams && (type === 'TotalTrekkingREQ' || type === 'TotalTrekkingHR')) {
                const redirected = args.slice();
                redirected[2] = 0;
                return petOriginal.apply(this, redirected);
            }
            if (sharedTeamHealth && type === 'TotalHP' && Number(args[2]) > 0) {
                const redirected = args.slice();
                redirected[2] = 0;
                try {
                    return petOriginal.apply(this, redirected);
                } catch {
                    // If the first team cannot be sampled, fall back to the game.
                }
            }
            return petOriginal.apply(this, args);
        };
        petPatched[PET_FLAG] = true;
        holder._customBlock_PetStuff = petPatched;
        return true;
    }

    function ensureAtomPatch() {
        const holder = getHolder(ATOM_HOLDER_KEY);
        const current = holder && holder._customBlock_AtomCollider;
        if (!holder || typeof current !== 'function') {
            api.log('Atom Collider cost function not available yet');
            return false;
        }
        if (current[ATOM_FLAG]) {
            return true;
        }

        atomOriginal = current;
        atomPatched = function (...args) {
            if (atomFree && String(args[0]) === 'AtomCost') {
                return 0;
            }
            return atomOriginal.apply(this, args);
        };
        atomPatched[ATOM_FLAG] = true;
        holder._customBlock_AtomCollider = atomPatched;
        return true;
    }

    function restoreCooking() {
        const holder = getHolder();
        const current = holder && holder._customBlock_CookingR;
        if (holder && cookingOriginal && (current === cookingPatched || (current && current[COOKING_FLAG]))) {
            holder._customBlock_CookingR = cookingOriginal;
        }
        cookingOriginal = null;
        cookingPatched = null;
    }

    function restoreBreeding() {
        const holder = getHolder();
        const current = holder && holder._customBlock_Breeding;
        if (holder && breedingOriginal && (current === breedingPatched || (current && current[BREEDING_FLAG]))) {
            holder._customBlock_Breeding = breedingOriginal;
        }
        breedingOriginal = null;
        breedingPatched = null;
    }

    function restorePet() {
        const holder = getHolder();
        const current = holder && holder._customBlock_PetStuff;
        if (holder && petOriginal && (current === petPatched || (current && current[PET_FLAG]))) {
            holder._customBlock_PetStuff = petOriginal;
        }
        petOriginal = null;
        petPatched = null;
    }

    function restoreAtom() {
        const holder = getHolder(ATOM_HOLDER_KEY);
        const current = holder && holder._customBlock_AtomCollider;
        if (holder && atomOriginal && (current === atomPatched || (current && current[ATOM_FLAG]))) {
            holder._customBlock_AtomCollider = atomOriginal;
        }
        atomOriginal = null;
        atomPatched = null;
    }

    function sampleCooking(key, args) {
        return safeCall(getHolder() && getHolder()._customBlock_CookingR, [key, ...args]);
    }

    function sampleBreeding(key, args) {
        return safeCall(getHolder() && getHolder()._customBlock_Breeding, [key, ...args]);
    }

    function samplePet(key, area) {
        return safeCall(getHolder() && getHolder()._customBlock_PetStuff, [key, '0', area, 0]);
    }

    function sampleAtom() {
        return safeCall(getHolder(ATOM_HOLDER_KEY) && getHolder(ATOM_HOLDER_KEY)._customBlock_AtomCollider, ['AtomCost', 0, 0]);
    }

    function makeToggle({ featureName, command, menuName, description, sample, apply, world = 'W4' }) {
        let enabled = false;

        function enable() {
            if (apply(true)) {
                enabled = true;
                api.log(`${featureName} enabled`);
                return true;
            }
            return false;
        }

        function disable() {
            apply(false);
            enabled = false;
            api.log(`${featureName} disabled`);
        }

        api.command(command, () => (enabled ? disable() : enable()), description, { world });
        api.menu(menuName, () => (enabled ? disable() : enable()), description, { world });
        api.feature({
            name: featureName,
            world,
            active: () => enabled,
            status() {
                const value = sample();
                return [
                    `${featureName}: ${enabled ? 'ON' : 'OFF'}`,
                    value === null ? '' : value,
                    'Toggle via F8 menu > ' + menuName,
                ];
            },
        });
    }

    makeToggle({
        featureName: 'Free Menu Levelups',
        command: 'freemenu',
        menuName: 'Free Menu Levelups',
        description: 'free World 4 cooking meal menu levelups',
        sample() {
            const cost = sampleCooking('CookingMenuMealCosts', [0, 0]);
            return cost === null ? null : `Meal 1 cost: ${cost}`;
        },
        apply(on) {
            if (on) {
                menuFree = true;
                if (!ensureCookingPatch()) {
                    menuFree = false;
                    return false;
                }
                return true;
            }
            menuFree = false;
            if (!kitchenFree) {
                restoreCooking();
            }
            return true;
        },
    });

    makeToggle({
        featureName: 'Free Kitchen Upgrades',
        command: 'freekitchen',
        menuName: 'Free Kitchen Upgrades',
        description: 'free World 4 kitchen upgrades',
        sample() {
            const qty = sampleCooking('CookingUpgSpiceCostQty', [0, 0]);
            return qty === null ? null : `Kitchen 1 spice cost: ${qty}`;
        },
        apply(on) {
            if (on) {
                kitchenFree = true;
                if (!ensureCookingPatch()) {
                    kitchenFree = false;
                    return false;
                }
                return true;
            }
            kitchenFree = false;
            if (!menuFree) {
                restoreCooking();
            }
            return true;
        },
    });

    makeToggle({
        featureName: 'Free Breeding Upgrades',
        command: 'freebreeding',
        menuName: 'Free Breeding Upgrades',
        description: 'free World 4 breeding pet upgrades',
        sample() {
            const cost = sampleBreeding('PetUpgCostREAL', ['0', 1, 0]);
            return cost === null ? null : `Upgrade 1 cost: ${cost}`;
        },
        apply(on) {
            if (on) {
                breedingFree = true;
                if (!ensureBreedingPatch()) {
                    breedingFree = false;
                    return false;
                }
                return true;
            }
            breedingFree = false;
            restoreBreeding();
            return true;
        },
    });

    makeToggle({
        featureName: 'Fast Breeding Teams',
        command: 'fastteams',
        menuName: 'Fast Breeding Teams',
        description: 'make all breeding team areas take the same time as the first',
        sample() {
            const first = samplePet('TotalTrekkingREQ', 0);
            const later = samplePet('TotalTrekkingREQ', 1);
            if (first === null || later === null) {
                return null;
            }
            return `Area 1/2 requirement: ${first} / ${later}`;
        },
        apply(on) {
            if (on) {
                fastTeams = true;
                if (!ensurePetPatch()) {
                    fastTeams = false;
                    return false;
                }
                return true;
            }
            fastTeams = false;
            if (!sharedTeamHealth) {
                restorePet();
            }
            return true;
        },
    });

    makeToggle({
        featureName: 'Breeding Teams Share Health',
        command: 'sharehealth',
        menuName: 'Breeding Teams Share Health',
        description: 'make breeding team areas 2+ use the first team health',
        sample() {
            const first = samplePet('TotalHP', 0);
            const later = samplePet('TotalHP', 1);
            if (first === null || later === null) {
                return null;
            }
            return `Area 1/2 health: ${first} / ${later}`;
        },
        apply(on) {
            if (on) {
                sharedTeamHealth = true;
                if (!ensurePetPatch()) {
                    sharedTeamHealth = false;
                    return false;
                }
                return true;
            }
            sharedTeamHealth = false;
            if (!fastTeams) {
                restorePet();
            }
            return true;
        },
    });

    makeToggle({
        featureName: 'Free Atom Collider',
        command: 'freeatom',
        menuName: 'Free Atom Collider',
        description: 'free World 3 Atom Collider upgrades',
        world: 'W3',
        sample() {
            const cost = sampleAtom();
            return cost === null ? null : `Atom 1 cost: ${cost}`;
        },
        apply(on) {
            if (on) {
                atomFree = true;
                if (!ensureAtomPatch()) {
                    atomFree = false;
                    return false;
                }
                return true;
            }
            atomFree = false;
            restoreAtom();
            return true;
        },
    });

    api.onCleanup(() => {
        menuFree = false;
        kitchenFree = false;
        breedingFree = false;
        fastTeams = false;
        sharedTeamHealth = false;
        atomFree = false;
        restoreCooking();
        restoreBreeding();
        restorePet();
        restoreAtom();
    });

    api.feature({
        name: 'World 4 Freebies',
        world: 'W4',
        setup() {
            api.log('World 4 settings ready: F8 menu > Free Menu Levelups / Free Kitchen Upgrades / Free Breeding Upgrades / Fast Breeding Teams / Breeding Teams Share Health (Atom Collider is listed under World 3)');
        },
    });
})();
