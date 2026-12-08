(function universalCardifierFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] universal cardifier feature requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const FLAG = '__idleonModUniversalCardifier';
    const SIX_STAR_INDEX = 602;
    let enabled = false;

    function syncFlag() {
        window[FLAG] = enabled;
    }

    function sixStarCount() {
        try {
            const gga = api.getGGA();
            const account = gga && gga.OptionsListAccount;
            return Math.max(0, Math.round(Number(account && account[SIX_STAR_INDEX]) || 0));
        } catch {
            return 0;
        }
    }

    function enable() {
        enabled = true;
        syncFlag();
        api.log('6* Cardifier Universal Upgrade enabled: Lv 1-5 cards advance one level per 6 Star Cardifier');
        return true;
    }

    function disable() {
        enabled = false;
        syncFlag();
        api.log('6* Cardifier Universal Upgrade disabled: normal card upgrade rules restored');
        return true;
    }

    function toggle() {
        if (enabled) {
            disable();
        } else {
            enable();
        }
    }

    api.command('universalcardifier', toggle, 'spend 6 Star Cardifiers on any card from Lv 1 to Lv 5', { world: 'all' });
    api.command('cardifier6', toggle, 'spend 6 Star Cardifiers on any card from Lv 1 to Lv 5', { world: 'all' });

    api.menu('6* Cardifier Universal Upgrade', toggle, 'advance any card Lv 1-5 one level per 6 Star Cardifier', { world: 'all' });

    api.feature({
        name: '6* Cardifier Universal Upgrade',
        world: 'all',
        active: () => enabled,
        status() {
            return [
                `6* Cardifier Universal Upgrade: ${enabled ? 'ON' : 'OFF'}`,
                'Cards Lv 1-5 advance one level per 6 Star Cardifier',
                `6 Star Cardifiers held: ${sixStarCount()}`,
                'Toggle via F8 menu > 6* Cardifier Universal Upgrade',
            ];
        },
    });

    syncFlag();

    api.onCleanup(() => {
        enabled = false;
        delete window[FLAG];
    });
})();
