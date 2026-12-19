(function world3FreeFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] world 3 features require the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOLDER_KEY = 'scripts.ActorEvents_345';
    const DROP_HOLDER_KEY = 'scripts.ActorEvents_189';
    const CONSTRUCTION_FLAG = '__idleonFreeConstructionPatch';
    const PRAYER_FLAG = '__idleonFreePrayerPatch';
    const SALT_FLAG = '__idleonFreeSaltLickPatch';
    const VIP_FLAG = '__idleonVipMaxBookPatch';
    const CONSTRUCTION_TYPES = new Set(['TowerSaltCost', 'TowerMatCost']);
    const DEFAULT_PRINTER_MULTIPLIER = 10;
    const MAX_PRINTER_MULTIPLIER = 1000;

    let constructionEnabled = false;
    let instantTowerEnabled = false;
    let freeFlagsEnabled = false;
    let bigCogsEnabled = false;
    let cogSpeedEnabled = false;
    let bigSamplesEnabled = false;
    let buildSpeedEnabled = false;
    let buildSpeedMultiplier = 10;
    let printerEnabled = false;
    let printerMultiplier = DEFAULT_PRINTER_MULTIPLIER;
    let workbenchOriginal = null;
    let workbenchPatched = null;

    let vipBooksEnabled = false;
    let dropOriginal = null;
    let dropPatched = null;
    let vipHolderKey = null;
    let vipHolder = null;

    let prayerEnabled = false;
    let worshipOriginal = null;
    let worshipPatched = null;

    let saltEnabled = false;
    let saltRows = null;
    let saltOriginal = null;
    let saltTimer = null;

    function getHolder() {
        const game = api.getGame();
        return (game && game[HOLDER_KEY]) || null;
    }

    function getSaltRows() {
        const lists = api.getCList();
        return (lists && Array.isArray(lists.SaltLicks) && lists.SaltLicks) || null;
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

    function ensureWorkbenchPatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_WorkbenchStuff;
        if (!holder || typeof current !== 'function') {
            api.log('Workbench cost function not available yet');
            return false;
        }
        if (current[CONSTRUCTION_FLAG]) {
            return true;
        }

        workbenchOriginal = current;
        workbenchPatched = function (...args) {
            const type = String(args[0]);
            if (constructionEnabled && CONSTRUCTION_TYPES.has(type)) {
                return 0;
            }
            if (instantTowerEnabled && type === 'TowerBuildReq') {
                return 0;
            }
            if (freeFlagsEnabled && type === 'FlagReq') {
                return 0;
            }
            if (bigCogsEnabled && type === 'CogRewardPsuffix') {
                return 4;
            }
            const value = workbenchOriginal.apply(this, args);
            const multiply = (factor) => {
                const number = Number(value);
                return Number.isFinite(number) ? number * factor : value;
            };
            if (printerEnabled && type === 'ExtraPrinting' && printerMultiplier > 1) {
                return multiply(printerMultiplier);
            }
            const speedFactor = (instantTowerEnabled ? 100 : 1) * (buildSpeedEnabled && buildSpeedMultiplier > 1 ? buildSpeedMultiplier : 1);
            if (speedFactor > 1 && (type === 'PlayerBuildSpd' || type === 'ExtraBuildSPDmulti')) {
                return multiply(speedFactor);
            }
            if (freeFlagsEnabled && type === 'ExtraFlaggyRatemulti') {
                return multiply(100);
            }
            if (cogSpeedEnabled && type === 'CogBuildSpdBonus') {
                return multiply(100);
            }
            if (bigSamplesEnabled && type === 'SampleSizeBONUS') {
                const number = Number(value);
                if (Number.isFinite(number)) {
                    return Math.min(1, number * 10);
                }
            }
            return value;
        };
        workbenchPatched[CONSTRUCTION_FLAG] = true;
        holder._customBlock_WorkbenchStuff = workbenchPatched;
        return true;
    }

    function restoreWorkbench() {
        if (constructionEnabled || printerEnabled || instantTowerEnabled || freeFlagsEnabled || bigCogsEnabled || cogSpeedEnabled || bigSamplesEnabled || buildSpeedEnabled) {
            return;
        }
        const holder = getHolder();
        const current = holder && holder._customBlock_WorkbenchStuff;
        if (holder && workbenchOriginal && (current === workbenchPatched || (current && current[CONSTRUCTION_FLAG]))) {
            holder._customBlock_WorkbenchStuff = workbenchOriginal;
        }
        workbenchOriginal = null;
        workbenchPatched = null;
    }

    function getDropHolder() {
        const game = api.getGame();
        return (game && game[DROP_HOLDER_KEY]) || null;
    }

    function readVipBookCount(holder) {
        if (!holder || typeof holder._customBlock_Labb !== 'function') {
            return null;
        }
        const count = Number(safeCall(holder._customBlock_Labb, ['VIPlibbooksowned', '0', 0, 0]));
        return Number.isFinite(count) && count > 0 ? count : null;
    }

    function getVipBookCount() {
        const game = api.getGame();
        if (!game) {
            return 7;
        }
        if (vipHolderKey && game[vipHolderKey] === vipHolder) {
            const cached = readVipBookCount(vipHolder);
            if (cached !== null) {
                return cached;
            }
            vipHolderKey = null;
            vipHolder = null;
        }
        for (const key of Object.keys(game)) {
            const count = readVipBookCount(game[key]);
            if (count !== null) {
                vipHolderKey = key;
                vipHolder = game[key];
                return count;
            }
        }
        return 7;
    }

    function ensureVipBookPatch() {
        const holder = getDropHolder();
        const current = holder && holder._customBlock_DropSomething;
        if (!holder || typeof current !== 'function') {
            api.log('Talent book drop function not available yet');
            return false;
        }
        if (current[VIP_FLAG]) {
            return true;
        }

        dropOriginal = current;
        dropPatched = function (...args) {
            if (vipBooksEnabled && args[0] === 'TalentBook1' && typeof args[1] === 'number') {
                const encoded = String(args[1]);
                const prefixLength = Number(encoded.charAt(0));
                const talent = Number(encoded.slice(1, 1 + prefixLength));
                const level = Number(encoded.slice(1 + prefixLength));
                const workbench = getHolder();
                const maxLevel = Number(safeCall(workbench && workbench._customBlock_WorkbenchStuff, ['maxBookLv', 0, 0]));
                const bookCount = getVipBookCount();

                if (
                    Number.isInteger(prefixLength) && prefixLength >= 1 && prefixLength <= 4 &&
                    Number.isInteger(talent) && talent >= 641 && talent <= 640 + bookCount &&
                    Number.isFinite(level) && level >= 1 && level <= maxLevel && level !== maxLevel
                ) {
                    args[1] = Number(`${prefixLength}${talent}${maxLevel}`);
                }
            }
            return dropOriginal.apply(this, args);
        };
        dropPatched[VIP_FLAG] = true;
        holder._customBlock_DropSomething = dropPatched;
        return true;
    }

    function restoreVipBookPatch() {
        const holder = getDropHolder();
        const current = holder && holder._customBlock_DropSomething;
        if (holder && dropOriginal && (current === dropPatched || (current && current[VIP_FLAG]))) {
            holder._customBlock_DropSomething = dropOriginal;
        }
        dropOriginal = null;
        dropPatched = null;
    }

    function setPrinterMultiplier(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return printerMultiplier;
        }
        printerMultiplier = Math.max(1, Math.min(MAX_PRINTER_MULTIPLIER, number));
        if (printerMultiplier > 1 && !printerEnabled) {
            printerEnabled = true;
            if (!ensureWorkbenchPatch()) {
                printerEnabled = false;
            }
        }
        return printerMultiplier;
    }

    function togglePrinterMultiplier() {
        if (printerEnabled) {
            printerEnabled = false;
            restoreWorkbench();
            api.log('3D Printer Multiplier disabled');
            return;
        }
        if (printerMultiplier <= 1) {
            printerMultiplier = DEFAULT_PRINTER_MULTIPLIER;
        }
        if (!ensureWorkbenchPatch()) {
            return;
        }
        printerEnabled = true;
        api.log(`3D Printer Multiplier enabled: x${printerMultiplier}`);
    }

    function toggleVipBooks() {
        if (vipBooksEnabled) {
            vipBooksEnabled = false;
            restoreVipBookPatch();
            api.log('VIP Max Books disabled');
            return;
        }
        if (!ensureVipBookPatch()) {
            return;
        }
        vipBooksEnabled = true;
        api.log('VIP Max Books enabled: VIP library books always roll at max level');
    }

    function ensureWorshipPatch() {
        const holder = getHolder();
        const current = holder && holder._customBlock_WorshipStuff;
        if (!holder || typeof current !== 'function') {
            api.log('Prayer cost function not available yet');
            return false;
        }
        if (current[PRAYER_FLAG]) {
            return true;
        }

        worshipOriginal = current;
        worshipPatched = function (...args) {
            if (String(args[0]) === 'PrayerCost') {
                return 0;
            }
            return worshipOriginal.apply(this, args);
        };
        worshipPatched[PRAYER_FLAG] = true;
        holder._customBlock_WorshipStuff = worshipPatched;
        return true;
    }

    function restoreWorship() {
        const holder = getHolder();
        const current = holder && holder._customBlock_WorshipStuff;
        if (holder && worshipOriginal && (current === worshipPatched || (current && current[PRAYER_FLAG]))) {
            holder._customBlock_WorshipStuff = worshipOriginal;
        }
        worshipOriginal = null;
        worshipPatched = null;
    }

    function applySaltCosts() {
        const current = getSaltRows();
        if (!current) {
            api.log('Salt Lick data not available yet');
            return false;
        }
        if (current !== saltRows) {
            saltRows = current;
            saltOriginal = current.map((row) => Array.isArray(row) ? row.slice() : row);
        }
        current.forEach((row) => {
            if (Array.isArray(row)) {
                row[2] = 0;
            }
        });
        current[SALT_FLAG] = true;
        return true;
    }

    function restoreSaltCosts() {
        const current = getSaltRows();
        if (current && saltOriginal) {
            current.forEach((row, index) => {
                const original = saltOriginal[index];
                if (Array.isArray(row) && Array.isArray(original)) {
                    row[2] = original[2];
                }
            });
            delete current[SALT_FLAG];
        }
        saltRows = null;
        saltOriginal = null;
    }

    function sampleWorkbench(type) {
        return safeCall(getHolder() && getHolder()._customBlock_WorkbenchStuff, [type, 0, 0]);
    }

    function sampleExtraPrinting() {
        return safeCall(getHolder() && getHolder()._customBlock_WorkbenchStuff, ['ExtraPrinting', 0, 0]);
    }

    function samplePrayer() {
        return safeCall(getHolder() && getHolder()._customBlock_WorshipStuff, ['PrayerCost', 0]);
    }

    function sampleSaltCost() {
        const list = api.getCList();
        const gga = api.getGGA();
        const row = list && list.SaltLicks && list.SaltLicks[0];
        if (!row || !gga || !gga.SaltLick) {
            return null;
        }
        return Math.floor(Number(row[2]) * Math.pow(Number(row[5]), Number(gga.SaltLick[0])));
    }


    function makeWorkbenchToggle({ name, commands, description, get, set }) {
        const toggle = () => {
            set(!get());
            api.log(`${name} ${get() ? 'enabled' : 'disabled'}`);
            if (get()) {
                ensureWorkbenchPatch();
            } else {
                restoreWorkbench();
            }
        };
        for (const command of commands) {
            api.command(command, toggle, description, { world: 'W3' });
        }
        api.menu(name, toggle, description, { world: 'W3' });
        api.feature({
            name,
            world: 'W3',
            active: () => get(),
            status: () => [`${name}: ${get() ? 'ON' : 'OFF'}`, `Toggle via F8 menu > ${name}`],
        });
    }


    function toggleConstruction() {
        if (constructionEnabled) {
            constructionEnabled = false;
            restoreWorkbench();
            api.log('Free Construction disabled');
            return;
        }
        if (!ensureWorkbenchPatch()) {
            return;
        }
        constructionEnabled = true;
        api.log('Free Construction enabled: tower salt and material costs are 0');
    }

    function togglePrayers() {
        if (prayerEnabled) {
            prayerEnabled = false;
            restoreWorship();
            api.log('Free Prayers disabled');
            return;
        }
        if (!ensureWorshipPatch()) {
            return;
        }
        prayerEnabled = true;
        api.log('Free Prayers enabled: all PrayerCost lookups return 0');
    }

    function toggleSalt() {
        if (saltEnabled) {
            saltEnabled = false;
            if (saltTimer) {
                saltTimer();
                saltTimer = null;
            }
            restoreSaltCosts();
            api.log('Free Salt Licks disabled');
            return;
        }
        if (!applySaltCosts()) {
            return;
        }
        saltEnabled = true;
        if (!saltTimer) {
            saltTimer = api.onTick(() => {
                if (saltEnabled) {
                    applySaltCosts();
                }
            }, 2000);
        }
        api.log('Free Salt Licks enabled: all Salt Lick base costs are 0');
    }

    api.command('freeconstruction', toggleConstruction, 'toggle free World 3 construction costs', { world: 'W3' });
    api.menu('Free Construction', toggleConstruction, 'free World 3 tower upgrade costs', { world: 'W3' });

    makeWorkbenchToggle({ name: 'Instant Tower Builds', commands: ['instanttowers', 'fastbuild'], description: 'tower builds are instant', get: () => instantTowerEnabled, set: (value) => { instantTowerEnabled = value; } });
    makeWorkbenchToggle({ name: 'Free Flags', commands: ['freeflags'], description: 'flag requirements are 0 and flag rate is boosted', get: () => freeFlagsEnabled, set: (value) => { freeFlagsEnabled = value; } });
    makeWorkbenchToggle({ name: 'Bigger Cog Rewards', commands: ['bigcogs'], description: 'cog rewards always roll the best tier', get: () => bigCogsEnabled, set: (value) => { bigCogsEnabled = value; } });
    makeWorkbenchToggle({ name: 'Cog Build Speed', commands: ['cogspeed'], description: 'cog build speed is multiplied by 100', get: () => cogSpeedEnabled, set: (value) => { cogSpeedEnabled = value; } });
    makeWorkbenchToggle({ name: 'Bigger Print Samples', commands: ['bigsamples'], description: 'printing sample size bonus is maxed', get: () => bigSamplesEnabled, set: (value) => { bigSamplesEnabled = value; } });
    api.menu('Build Speed Multiplier', () => {
        api.log(`Build speed multiplier: x${buildSpeedMultiplier}`);
    }, 'input sets the construction build speed multiplier', {
        world: 'W3',
        control: 'number',
        min: 1,
        max: 1000,
        step: 1,
        getValue: () => buildSpeedMultiplier,
        setValue: (value) => {
            const number = Number(value);
            if (Number.isFinite(number)) {
                buildSpeedMultiplier = Math.max(1, Math.min(1000, number));
            }
            buildSpeedEnabled = buildSpeedMultiplier > 1;
            if (buildSpeedEnabled) {
                ensureWorkbenchPatch();
            } else {
                restoreWorkbench();
            }
            return buildSpeedMultiplier;
        },
        format: (value) => `x${value}`,
    });
    api.feature({
        name: 'Free Construction',
        world: 'W3',
        active: () => constructionEnabled,
        status() {
            const salt = sampleWorkbench('TowerSaltCost');
            const mat = sampleWorkbench('TowerMatCost');
            return [
                `Free Construction: ${constructionEnabled ? 'ON' : 'OFF'}`,
                salt === null || mat === null ? '' : `Tower 1 salt/material: ${salt} / ${mat}`,
                'Toggle via F8 menu > Free Construction',
            ];
        },
    });

    api.command('freesalt', toggleSalt, 'toggle free Salt Lick upgrades', { world: 'W3' });
    api.command('freesaltlick', toggleSalt, 'toggle free Salt Lick upgrades', { world: 'W3' });
    api.menu('Free Salt Licks', toggleSalt, 'free World 3 Salt Lick upgrades', { world: 'W3' });
    api.feature({
        name: 'Free Salt Licks',
        world: 'W3',
        active: () => saltEnabled,
        status() {
            const cost = sampleSaltCost();
            return [
                `Free Salt Licks: ${saltEnabled ? 'ON' : 'OFF'}`,
                cost === null ? '' : `Salt Lick 1 cost: ${cost}`,
                'Toggle via F8 menu > Free Salt Licks',
            ];
        },
    });

    api.command('freeprayer', togglePrayers, 'toggle free prayer upgrades', { world: 'W3' });
    api.command('freeprayers', togglePrayers, 'toggle free prayer upgrades', { world: 'W3' });
    api.menu('Free Prayers', togglePrayers, 'free World 3 worship prayer upgrades', { world: 'W3' });
    api.feature({
        name: 'Free Prayers',
        world: 'W3',
        active: () => prayerEnabled,
        status() {
            const cost = samplePrayer();
            return [
                `Free Prayers: ${prayerEnabled ? 'ON' : 'OFF'}`,
                cost === null ? '' : `Prayer 1 cost: ${cost}`,
                'Toggle via F8 menu > Free Prayers',
            ];
        },
    });

    api.command('vipbooks', toggleVipBooks, 'make VIP Bookshelf books always max level', { world: 'W3' });
    api.command('vipmaxbooks', toggleVipBooks, 'make VIP Bookshelf books always max level', { world: 'W3' });
    api.menu('VIP Max Books', toggleVipBooks, 'VIP Bookshelf books always roll at max level', { world: 'W3' });
    api.feature({
        name: 'VIP Max Books',
        world: 'W3',
        active: () => vipBooksEnabled,
        status() {
            const max = sampleWorkbench('maxBookLv');
            return [
                `VIP Max Books: ${vipBooksEnabled ? 'ON' : 'OFF'}`,
                max === null ? '' : `Current max book level: ${max}`,
                'Toggle via F8 menu > VIP Max Books',
            ];
        },
    });

    api.command('printermult', (args) => {
        const text = String(args || '').trim().toLowerCase();
        if (!text || text === 'on' || text === 'off' || text === 'toggle') {
            if (text === 'off' && printerEnabled) {
                togglePrinterMultiplier();
                return;
            }
            if (!text || text === 'on' || text === 'toggle') {
                togglePrinterMultiplier();
                return;
            }
        }
        const value = setPrinterMultiplier(text);
        api.log(`3D Printer Multiplier set to x${value}`);
    }, 'set the 3D Printer multiplier (e.g. printermult 10)', { world: 'W3' });
    api.command('printmult', (args) => api.runCommand(`printermult ${args || ''}`), 'set the 3D Printer multiplier', { world: 'W3' });
    api.menu('3D Printer Multiplier', () => {
        togglePrinterMultiplier();
        api.log(`3D Printer Multiplier: ${printerEnabled ? `x${printerMultiplier}` : 'OFF'}`);
    }, 'input sets how many times the 3D Printer produces', {
        world: 'W3',
        control: 'number',
        min: 1,
        max: MAX_PRINTER_MULTIPLIER,
        step: 0.5,
        getValue: () => printerMultiplier,
        setValue: setPrinterMultiplier,
        format: (value) => `x${value}`,
    });
    api.feature({
        name: '3D Printer Multiplier',
        world: 'W3',
        active: () => printerEnabled && printerMultiplier > 1,
        status() {
            const extra = sampleExtraPrinting();
            return [
                `3D Printer Multiplier: ${printerEnabled && printerMultiplier > 1 ? `x${printerMultiplier}` : 'OFF'}`,
                extra === null ? '' : `ExtraPrinting now: ${extra}`,
                'Set via F8 menu > 3D Printer Multiplier or "printermult 10"',
            ];
        },
    });

    api.feature({
        name: 'World 3 Freebies',
        world: 'W3',
        setup() {
            api.log('World 3 settings ready: F8 menu > Free Construction / Free Salt Licks / Free Prayers / VIP Max Books / 3D Printer Multiplier');
        },
    });

    api.onCleanup(() => {
        constructionEnabled = false;
        printerEnabled = false;
        instantTowerEnabled = false;
        freeFlagsEnabled = false;
        bigCogsEnabled = false;
        cogSpeedEnabled = false;
        bigSamplesEnabled = false;
        buildSpeedEnabled = false;
        restoreWorkbench();
        vipBooksEnabled = false;
        restoreVipBookPatch();
        vipHolderKey = null;
        vipHolder = null;
        prayerEnabled = false;
        restoreWorship();
        saltEnabled = false;
        if (saltTimer) {
            saltTimer();
            saltTimer = null;
        }
        restoreSaltCosts();
    });
})();
