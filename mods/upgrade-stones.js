(function upgradeStoneSuccessFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] upgrade stone feature requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const SUCCESS_RATE = 100;
    const MYSTERY_FLAG = '__idleonModMysteryMaxPositive';
    const MYSTERY_STAT_FLAG = '__idleonModMysteryStat';
    const STAT_STORAGE_KEY = 'idleon-mod-mystery-stone-stat';
    const STAT_OPTIONS = [
        { value: '', label: 'Random' },
        { value: 'Weapon_Power', label: 'Weapon Power' },
        { value: 'STR', label: 'STR' },
        { value: 'AGI', label: 'AGI' },
        { value: 'WIS', label: 'WIS' },
        { value: 'LUK', label: 'LUK' },
        { value: 'UQ1val', label: 'Unique 1' },
        { value: 'UQ2val', label: 'Unique 2' },
        { value: 'Defence', label: 'Defence' },
    ];
    const STAT_ALIASES = {
        random: '',
        default: '',
        r: '',
        weapon: 'Weapon_Power',
        weaponpower: 'Weapon_Power',
        wp: 'Weapon_Power',
        str: 'STR',
        strength: 'STR',
        agi: 'AGI',
        agility: 'AGI',
        dex: 'AGI',
        wis: 'WIS',
        wisdom: 'WIS',
        int: 'WIS',
        luk: 'LUK',
        luck: 'LUK',
        uq1: 'UQ1val',
        uq1val: 'UQ1val',
        unique1: 'UQ1val',
        uq2: 'UQ2val',
        uq2val: 'UQ2val',
        unique2: 'UQ2val',
        defence: 'Defence',
        defense: 'Defence',
        def: 'Defence',
    };
    let enabled = false;
    let selectedStat = loadSelectedStat();
    const originals = new Map();

    function loadSelectedStat() {
        try {
            const raw = window.localStorage && window.localStorage.getItem(STAT_STORAGE_KEY);
            return STAT_OPTIONS.some((option) => option.value === raw) ? raw : '';
        } catch {
            return '';
        }
    }

    function statLabel(value) {
        const option = STAT_OPTIONS.find((entry) => entry.value === value);
        return option ? option.label : 'Random';
    }

    function resolveStat(raw) {
        const key = String(raw || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
        if (!Object.prototype.hasOwnProperty.call(STAT_ALIASES, key)) {
            return null;
        }
        return STAT_ALIASES[key];
    }

    function syncMysteryHooks() {
        window[MYSTERY_FLAG] = enabled;
        window[MYSTERY_STAT_FLAG] = enabled ? selectedStat : '';
    }

    function setSelectedStat(value, announce = true) {
        selectedStat = STAT_OPTIONS.some((option) => option.value === value) ? value : '';
        try {
            if (window.localStorage) {
                window.localStorage.setItem(STAT_STORAGE_KEY, selectedStat);
            }
        } catch {
            // Storage can be unavailable; the choice still lasts for this session.
        }
        syncMysteryHooks();
        if (announce) {
            api.log(`Mystery stone stat: ${statLabel(selectedStat)}${enabled ? '' : ' (applies when 100% Upgrade Stone Success is on)'}`);
        }
        return selectedStat;
    }

    function setStatCommand(args) {
        const requested = String(args || '').trim();
        if (!requested) {
            api.log(`Mystery stone stat: ${statLabel(selectedStat)}. Choose: random, weapon, str, agi, wis, luk, uq1, uq2, defence.`);
            return true;
        }
        const resolved = resolveStat(requested);
        if (resolved === null) {
            api.log(`Unknown stat "${requested}". Choose: random, weapon, str, agi, wis, luk, uq1, uq2, defence.`);
            return false;
        }
        setSelectedStat(resolved);
        return true;
    }

    function getDefinitions() {
        return api.getItemDefs();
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
        syncMysteryHooks();
        if (!apply()) {
            api.log(`100% Upgrade Stone Success enabled; waiting for item definitions (Mystery stat: ${statLabel(selectedStat)})`);
            return true;
        }
        api.log(`100% Upgrade Stone Success enabled: stones always succeed; Mystery stat ${statLabel(selectedStat)} at max positive`);
        return true;
    }

    function disable() {
        enabled = false;
        syncMysteryHooks();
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
    api.command('stonestat', setStatCommand, 'choose Mystery stone stat: random, weapon, str, agi, wis, luk, uq1, uq2, defence', { world: 'all' });
    api.command('mysterystat', setStatCommand, 'choose Mystery stone stat: random, weapon, str, agi, wis, luk, uq1, uq2, defence', { world: 'all' });
    api.menu('100% Upgrade Stone Success', toggle, 'all upgrade stones succeed; Mystery stones add max positive stat', { world: 'all' });
    api.menu('Mystery Stone Stat', () => true, 'choose which stat Mystery stones increase', {
        world: 'all',
        control: 'select',
        options: STAT_OPTIONS,
        getValue: () => selectedStat,
        setValue: (value) => setSelectedStat(value),
        format: statLabel,
    });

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
                `Mystery stat: ${statLabel(selectedStat)}${enabled ? '' : ' (applies when enabled)'}`,
                statusSample(),
                'Toggle via F8 menu > 100% Upgrade Stone Success',
            ];
        },
    });

    syncMysteryHooks();

    api.onTick(() => {
        if (enabled) {
            apply();
        }
    }, 2000);

    api.onCleanup(() => {
        enabled = false;
        delete window[MYSTERY_FLAG];
        delete window[MYSTERY_STAT_FLAG];
        restore();
    });
})();
