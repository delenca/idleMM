(function abilityCooldownsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] ability cooldowns require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const TARGET_COOLDOWN = 1;

    let enabled = false;
    let snapshot = null;

    function getMoves() {
        const gga = api.getGGA();
        const moves = gga && gga.AttackMoveGET && gga.AttackMoveGET.h;
        return moves || null;
    }

    function apply() {
        const moves = getMoves();
        if (!moves) {
            return false;
        }
        if (!snapshot) {
            snapshot = new Map();
        }
        for (const name of Object.keys(moves)) {
            const values = moves[name] && moves[name].h;
            if (!values) {
                continue;
            }
            if (!snapshot.has(name)) {
                snapshot.set(name, values.cooldown);
            }
            if (Number(values.cooldown) > TARGET_COOLDOWN) {
                values.cooldown = TARGET_COOLDOWN;
            }
        }
        return true;
    }

    function restore() {
        const moves = getMoves();
        if (moves && snapshot) {
            for (const [name, cooldown] of snapshot) {
                const values = moves[name] && moves[name].h;
                if (values && cooldown !== undefined) {
                    values.cooldown = cooldown;
                }
            }
        }
        snapshot = null;
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            restore();
            api.log('1s Ability Cooldowns disabled');
            return;
        }
        if (!apply()) {
            api.log('Ability data not available yet');
            return;
        }
        enabled = true;
        api.log('1s Ability Cooldowns enabled: every ability cooldown is 1 second');
    }

    api.command('abilitycd', toggle, 'set every ability cooldown to 1 second', { world: 'all' });
    api.command('fastabilities', toggle, 'set every ability cooldown to 1 second', { world: 'all' });
    api.menu('1s Ability Cooldowns', toggle, 'every ability cooldown is 1 second', { world: 'all' });
    api.feature({
        name: '1s Ability Cooldowns',
        world: 'all',
        active: () => enabled,
        status() {
            const moves = getMoves();
            const first = moves && Object.keys(moves)[0];
            const cooldown = first ? moves[first].h.cooldown : null;
            return [
                `1s Ability Cooldowns: ${enabled ? 'ON' : 'OFF'}`,
                cooldown === null ? '' : `Sample ${first} cooldown: ${cooldown}`,
                'Toggle via F8 menu > 1s Ability Cooldowns',
            ];
        },
    });

    api.onTick(() => {
        if (enabled) {
            apply();
        }
    }, 1500);

    api.onCleanup(() => {
        enabled = false;
        restore();
    });
})();
