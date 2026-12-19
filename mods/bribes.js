(function bribesFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] bribe features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const GROUP = 'Global/Bribes';

    let enabled = false;
    let snapshot = null;

    function getStatus() {
        const gga = api.getGGA();
        const status = gga && gga.BribeStatus;
        return Array.isArray(status) ? status : null;
    }

    function apply() {
        const status = getStatus();
        if (!status) {
            return false;
        }
        if (!snapshot) {
            snapshot = status.slice();
        }
        for (let index = 0; index < status.length; index += 1) {
            if (Number(status[index]) !== 1) {
                status[index] = 1;
            }
        }
        return true;
    }

    function restore() {
        const status = getStatus();
        if (status && Array.isArray(snapshot)) {
            for (let index = 0; index < status.length && index < snapshot.length; index += 1) {
                status[index] = snapshot[index];
            }
        }
        snapshot = null;
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            restore();
            api.log('Unlock All Bribes disabled');
            return;
        }
        if (!apply()) {
            api.log('Bribe data not available yet');
            return;
        }
        enabled = true;
        api.log('Unlock All Bribes enabled: every bribe is owned');
    }

    api.command('allbribes', toggle, 'unlock every bribe', { world: GROUP });
    api.command('freebribes', toggle, 'unlock every bribe', { world: GROUP });
    api.menu('Unlock All Bribes', toggle, 'unlock every bribe for free', { world: GROUP });
    api.feature({
        name: 'Unlock All Bribes',
        world: GROUP,
        active: () => enabled,
        status() {
            const status = getStatus();
            const owned = status ? status.filter((value) => Number(value) === 1).length : 0;
            return [
                `Unlock All Bribes: ${enabled ? 'ON' : 'OFF'}`,
                status ? `Bribes owned: ${owned} / ${status.length}` : '',
                'Toggle via F8 menu > Bribes > Unlock All Bribes',
            ];
        },
    });

    api.onTick(() => {
        if (enabled) {
            apply();
        }
    }, 1500);

    api.feature({
        name: 'Bribe Tweaks',
        world: GROUP,
        setup() {
            api.log('Bribe settings ready: F8 menu > Bribes > Unlock All Bribes');
        },
    });

    api.onCleanup(() => {
        enabled = false;
        restore();
    });
})();
