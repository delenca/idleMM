(function dailyGiftsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] daily gifts require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const GIFTS_FN = '_customBlock_DailyGifts';
    const PATCH_FLAG = '__idleonDailyGiftsPatch';
    const REWARD_KEY = 'idleon-mod-daily-gift-reward';
    const REWARD_COUNT = 9;

    let rewardChoice = readRewardChoice();
    let rarePlushieEnabled = false;
    let hooks = [];

    function readRewardChoice() {
        try {
            const stored = Number(window.localStorage.getItem(REWARD_KEY));
            if (Number.isFinite(stored) && stored >= 0 && stored < REWARD_COUNT) {
                return Math.floor(stored);
            }
        } catch {
            // localStorage can be unavailable; default to off.
        }
        return -1;
    }

    function setRewardChoice(value) {
        const number = Number(value);
        rewardChoice = Number.isFinite(number) && number >= 0 && number < REWARD_COUNT ? Math.floor(number) : -1;
        try {
            window.localStorage.setItem(REWARD_KEY, String(rewardChoice));
        } catch {
            // Ignore unavailable storage.
        }
        ensurePatch();
        return rewardChoice;
    }

    function rewardLabel(index) {
        return index === 0 ? 'Slot 1 (rarest)' : `Slot ${index + 1}`;
    }

    function findHolders() {
        const game = api.getGame();
        if (!game) {
            return [];
        }
        const holders = [];
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder[GIFTS_FN] === 'function') {
                holders.push(holder);
            }
        }
        return holders;
    }

    function ensurePatch() {
        for (const holder of findHolders()) {
            const current = holder[GIFTS_FN];
            if (typeof current !== 'function' || current[PATCH_FLAG]) {
                continue;
            }
            const original = current;
            const patched = function (...args) {
                const type = String(args[0]);
                if (type === 'RewardType') {
                    if (rarePlushieEnabled) {
                        // Index 0 is Moonmoon, the rarest plushie (3% base).
                        return 0;
                    }
                    if (rewardChoice >= 0) {
                        return rewardChoice;
                    }
                }
                return original.apply(this, args);
            };
            patched[PATCH_FLAG] = true;
            holder[GIFTS_FN] = patched;
            hooks.push({ holder, original, patched });
        }
        return hooks.length > 0;
    }

    function restorePatch() {
        for (const { holder, original, patched } of hooks) {
            const current = holder && holder[GIFTS_FN];
            if (holder && (current === patched || (current && current[PATCH_FLAG]))) {
                holder[GIFTS_FN] = original;
            }
        }
        hooks = [];
    }

    function sample() {
        const holder = findHolders()[0];
        if (!holder) {
            return null;
        }
        try {
            const day = holder[GIFTS_FN]('Calendar_CurrentDay', 0, 0);
            const rootDay = holder[GIFTS_FN]('Calendar_RootDay', 0, 0);
            return `Calendar day ${day} (week starts ${rootDay})`;
        } catch {
            return null;
        }
    }

    function togglePlushie() {
        rarePlushieEnabled = !rarePlushieEnabled;
        api.log(`Always Roll Rare Plushie ${rarePlushieEnabled ? 'enabled' : 'disabled'}`);
        ensurePatch();
    }

    api.command('giftreward', (args) => {
        const text = String(args || '').trim();
        if (text) {
            setRewardChoice(text);
        }
        api.log(`Daily gift reward: ${rewardChoice >= 0 ? rewardLabel(rewardChoice) : 'off'}`);
    }, 'choose which daily gift reward is always given (0-8, -1 off)', { world: 'all' });
    api.command('rareplush', togglePlushie, 'daily gifts always roll the rarest plushie', { world: 'all' });
    api.menu('Daily Gift Reward', () => {
        api.log(`Daily gift reward: ${rewardChoice >= 0 ? rewardLabel(rewardChoice) : 'off'}`);
    }, 'choose which reward the daily gift always gives', {
        world: 'all',
        control: 'select',
        options: [
            { value: '-1', label: 'Off' },
            ...Array.from({ length: REWARD_COUNT }, (_, index) => ({ value: String(index), label: rewardLabel(index) })),
        ],
        getValue: () => String(rewardChoice),
        setValue: (value) => setRewardChoice(value),
    });
    api.menu('Always Roll Rare Plushie', togglePlushie, 'daily gifts always roll the rarest plushie', { world: 'all' });

    api.feature({
        name: 'Daily Gift Reward',
        world: 'all',
        active: () => rewardChoice >= 0 || rarePlushieEnabled,
        status() {
            return [
                `Daily Gift Reward: ${rarePlushieEnabled ? 'rarest plushie' : rewardChoice >= 0 ? rewardLabel(rewardChoice) : 'off'}`,
                sample() || '',
                'Set via F8 menu > Daily Gift Reward',
            ];
        },
    });
    api.feature({
        name: 'Always Roll Rare Plushie',
        world: 'all',
        active: () => rarePlushieEnabled,
        status() {
            return [
                `Always Roll Rare Plushie: ${rarePlushieEnabled ? 'ON' : 'OFF'}`,
                sample() || '',
                'Toggle via F8 menu > Always Roll Rare Plushie',
            ];
        },
    });

    api.onTick(() => {
        if (rewardChoice >= 0 || rarePlushieEnabled) {
            ensurePatch();
        }
    }, 1500);

    api.onCleanup(() => {
        rewardChoice = -1;
        rarePlushieEnabled = false;
        restorePatch();
    });
})();
