(function riftFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] rift features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const GROUP = 'Global/Rift';
    const HUGE_PROGRESS = 1e15;

    let enabled = false;

    function getRift() {
        const gga = api.getGGA();
        const rift = gga && gga.Rift;
        return Array.isArray(rift) ? rift : null;
    }

    function apply() {
        const rift = getRift();
        if (!rift) {
            return false;
        }
        // The Rift advances when Rift[1] reaches the task requirement, so
        // keeping it huge completes every task instantly.
        if (Number(rift[1]) < HUGE_PROGRESS) {
            rift[1] = HUGE_PROGRESS;
        }
        return true;
    }

    function toggle() {
        if (enabled) {
            enabled = false;
            api.log('Instant Rift Tasks disabled');
            return;
        }
        if (!apply()) {
            api.log('Rift data not available yet');
            return;
        }
        enabled = true;
        api.log('Instant Rift Tasks enabled: every Rift task completes immediately');
    }

    api.command('instantrift', toggle, 'complete Rift tasks instantly', { world: GROUP });
    api.command('fastrift', toggle, 'complete Rift tasks instantly', { world: GROUP });
    api.menu('Instant Rift Tasks', toggle, 'complete Rift tasks instantly', { world: GROUP });
    api.feature({
        name: 'Instant Rift Tasks',
        world: GROUP,
        active: () => enabled,
        status() {
            const rift = getRift();
            return [
                `Instant Rift Tasks: ${enabled ? 'ON' : 'OFF'}`,
                rift ? `Rift level ${rift[0]}, task progress ${Math.round(Number(rift[1]) || 0)}` : '',
                'Toggle via F8 menu > Rift > Instant Rift Tasks',
            ];
        },
    });

    api.onTick(() => {
        if (enabled) {
            apply();
        }
    }, 1500);

    api.feature({
        name: 'Rift Tweaks',
        world: GROUP,
        setup() {
            api.log('Rift settings ready: F8 menu > Rift > Instant Rift Tasks');
        },
    });

    api.onCleanup(() => {
        enabled = false;
    });
})();
