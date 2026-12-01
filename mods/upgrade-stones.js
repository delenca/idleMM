(function upgradeStoneSuccessFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] upgrade stone feature requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const SUCCESS_RATE = 100;
    const MYSTERY_FLAG = '__idleonModMysteryMaxPositive';
    let enabled = false;
    const originals = new Map();

    function getDefinitions() {
        return api.getItemDefs();
    }

    function setMysteryHook(value) {
        window[MYSTERY_FLAG] = value;
    }

    function stoneEntries(definitions) {
        const entries = [];
        if (!definitions) {
            return entries;
        }
        for (const name of Object.keys(definitions)) {
            const wrapper = definitions[name];
            const values = wrapper && (wrapper.h || wrapper);
            if (values && String(values.typeGen) === 'dStone') {
                entries.push([name, values]);
            }
        }
        return entries;
    }

    function remember(name, values) {
        const saved = originals.get(name);
        if (saved && saved.object === values) {
            return saved;
        }
        const record = {
            object: values,
            amount: values.Amount,
            hadAmount: Object.prototype.hasOwnProperty.call(values, 'Amount'),
        };
        originals.set(name, record);
        return record;
    }

    function apply() {
        const definitions = getDefinitions();
        if (!definitions) {
            return false;
        }
        for (const [name, values] of stoneEntries(definitions)) {
            remember(name, values);
            if (values.Amount !== SUCCESS_RATE) {
                values.Amount = SUCCESS_RATE;
            }
        }
        return true;
    }

    function restore() {
        const definitions = getDefinitions();
        for (const [name, saved] of originals) {
            const wrapper = definitions && definitions[name];
            const values = wrapper && (wrapper.h || wrapper);
            const target = values === saved.object ? values : saved.object;
            if (saved.hadAmount) {
                if (target.Amount !== saved.amount) {
                    target.Amount = saved.amount;
                }
            } else if (Object.prototype.hasOwnProperty.call(target, 'Amount')) {
                delete target.Amount;
            }
        }
        originals.clear();
    }

    function enable() {
        enabled = true;
        setMysteryHook(true);
        if (!apply()) {
            api.log('100% Upgrade Stone Success enabled; waiting for item definitions');
            return true;
        }
        api.log('100% Upgrade Stone Success enabled: stones always succeed and Mystery stones roll max positive');
        return true;
    }

    function disable() {
        enabled = false;
        setMysteryHook(false);
        restore();
        api.log('100% Upgrade Stone Success disabled: original stone chances and Mystery rolls restored');
        return true;
    }

    function toggle() {
        if (enabled) {
            disable();
        } else {
            enable();
        }
    }

    function statusSample() {
        const [entry] = stoneEntries(getDefinitions());
        if (!entry) {
            return '';
        }
        return `Sample ${entry[0]}: ${entry[1].Amount}%`;
    }

    api.command('upgestones', toggle, 'make every upgrade stone succeed with max Mystery stat', { world: 'all' });
    api.command('stone100', toggle, 'make every upgrade stone succeed with max Mystery stat', { world: 'all' });
    api.menu('100% Upgrade Stone Success', toggle, 'all upgrade stones succeed; Mystery stones add max positive stat', { world: 'all' });

    api.feature({
        name: '100% Upgrade Stone Success',
        world: 'all',
        active: () => enabled,
        status() {
            const stones = stoneEntries(getDefinitions());
            const guaranteed = stones.filter(([, values]) => Number(values.Amount) >= SUCCESS_RATE).length;
            return [
                `100% Upgrade Stone Success: ${enabled ? 'ON' : 'OFF'}`,
                stones.length ? `${guaranteed} / ${stones.length} upgrade stones at 100%` : '',
                `Mystery stones: ${enabled ? 'max positive stat' : 'default random roll'}`,
                statusSample(),
                'Toggle via F8 menu > 100% Upgrade Stone Success',
            ];
        },
    });

    api.onTick(() => {
        if (enabled) {
            apply();
        }
    }, 2000);

    api.onCleanup(() => {
        enabled = false;
        delete window[MYSTERY_FLAG];
        restore();
    });
})();
