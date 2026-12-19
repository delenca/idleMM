(function dailyGiftCodesFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] daily gift codes require the runtime');
        return;
    }

    const api = window.IdleonMod;

    function findActionHolder() {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder._customBlock_ActionBlock === 'function') {
                return holder;
            }
        }
        return null;
    }

    function addToAccount(gga, index, amount) {
        const account = gga.OptionsListAccount;
        if (Array.isArray(account)) {
            account[index] = Math.round(Number(account[index]) || 0) + amount;
        }
    }

    function redeem() {
        const gga = api.getGGA();
        const gifts = gga && gga.DailyGifts;
        const flags = gifts && gifts[6];
        if (!Array.isArray(flags)) {
            api.log('Gift code data is not available yet');
            return;
        }
        const holder = findActionHolder();
        const giveGiftbox = holder ? holder._customBlock_ActionBlock : null;
        let redeemed = 0;
        for (let index = 0; index < flags.length; index += 1) {
            if (Number(flags[index]) !== 0) {
                continue;
            }
            flags[index] = 1;
            redeemed += 1;
            if (index === 0) {
                addToAccount(gga, 310, 10);
                addToAccount(gga, 324, 5);
                addToAccount(gga, 625, 2);
            } else if (index === 1 || index === 2 || index === 3) {
                for (let count = 0; count < 5 && giveGiftbox; count += 1) {
                    giveGiftbox('GiveGiftbox', '_', 0, 0);
                }
                if (index === 3) {
                    gga.GemsOwned = Math.round(Number(gga.GemsOwned) || 0) + 300;
                    addToAccount(gga, 310, 10);
                }
            } else if (index === 5) {
                addToAccount(gga, 325, 10);
            }
        }
        api.log(redeemed ? `Redeemed ${redeemed} gift code${redeemed === 1 ? '' : 's'}` : 'All gift codes were already redeemed');
    }

    api.menu('Redeem All Gift Codes', redeem, 'grant every unredeemed gift code reward', { world: 'all', keepOpen: true });
    api.command('giftcodes', redeem, 'grant every unredeemed gift code reward', { world: 'all' });
    api.feature({
        name: 'Gift Codes',
        world: 'all',
        setup() {
            api.log('Gift codes ready: F8 menu > Redeem All Gift Codes');
        },
    });
})();
