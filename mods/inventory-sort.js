(function inventorySortFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] inventory sort requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOTKEY_KEY = 'idleon-mod-sort-hotkey';
    const DEFAULT_HOTKEY = 'f6';

    let sortHotkey = readHotkey();
    let stopHotkey = null;
    let captureCleanup = null;

    function readHotkey() {
        try {
            const stored = window.localStorage.getItem(HOTKEY_KEY);
            if (stored) {
                return String(stored).toLowerCase();
            }
        } catch {
            // localStorage can be unavailable; use the default.
        }
        return DEFAULT_HOTKEY;
    }

    function saveHotkey() {
        try {
            window.localStorage.setItem(HOTKEY_KEY, sortHotkey);
        } catch {
            // Ignore unavailable storage.
        }
    }

    function hotkeyLabel() {
        return sortHotkey.toUpperCase();
    }

    function isBlank(id) {
        const value = String(id == null ? 'Blank' : id);
        return value === 'Blank';
    }

    function isLocked(id) {
        return String(id == null ? '' : id) === 'LockedInvSpace';
    }

    function sortInventory() {
        const gga = api.getGGA();
        const defs = api.getItemDefs ? api.getItemDefs() : null;
        if (!gga) {
            api.log('Inventory sort: game is not ready');
            return;
        }
        const order = gga.InventoryOrder;
        const quantities = gga.ItemQuantity;
        const maps = gga.ItemMap;
        if (!order || !quantities || !maps) {
            api.log('Inventory sort: inventory is not ready');
            return;
        }
        const owned = Math.max(0, Math.min(Number(gga.InventorySlotsOwned) || order.length, order.length));
        const lockedFlags = gga.LockedSlots;
        const isSlotLocked = (index) => {
            if (isLocked(order[index])) {
                return true;
            }
            return !!lockedFlags && index < lockedFlags.length && Number(lockedFlags[index]) === 1;
        };
        // Locked slots keep their exact position; everything else is sorted
        // into the remaining slots.
        const sortableSlots = [];
        const slots = [];
        for (let index = 0; index < owned; index += 1) {
            if (isSlotLocked(index)) {
                continue;
            }
            sortableSlots.push(index);
            slots.push({ order: order[index], quantity: quantities[index], map: maps[index] });
        }
        const rank = (slot) => {
            const id = String(slot.order == null ? 'Blank' : slot.order);
            if (isBlank(id)) {
                return [2, '', ''];
            }
            const def = defs && defs[id] && defs[id].h;
            const type = def ? String(def.typeGen == null ? '' : def.typeGen) : '';
            const name = def ? String(def.displayName == null ? id : def.displayName) : id;
            return [1, type, name];
        };
        slots.sort((a, b) => {
            const rankA = rank(a);
            const rankB = rank(b);
            return rankA[0] - rankB[0] || rankA[1].localeCompare(rankB[1]) || rankA[2].localeCompare(rankB[2]);
        });
        for (let index = 0; index < sortableSlots.length; index += 1) {
            const slot = sortableSlots[index];
            order[slot] = slots[index].order;
            quantities[slot] = slots[index].quantity;
            maps[slot] = slots[index].map;
        }
        api.log(`Inventory sorted: ${sortableSlots.length} slots (locked slots kept)`);
    }

    function bindHotkey() {
        if (stopHotkey) {
            stopHotkey();
            stopHotkey = null;
        }
        stopHotkey = api.onKey(sortHotkey, (event) => {
            const target = event && event.target;
            const tag = target && target.tagName ? String(target.tagName).toLowerCase() : '';
            if (tag === 'input' || tag === 'textarea' || (target && target.isContentEditable)) {
                return;
            }
            sortInventory();
        });
    }

    function cancelCapture() {
        if (captureCleanup) {
            captureCleanup();
            captureCleanup = null;
        }
    }

    function startCapture() {
        cancelCapture();
        api.log('Sort hotkey: press a key to bind it (Esc cancels)');
        const listener = (event) => {
            if (event.key === 'Escape') {
                cancelCapture();
                api.log('Sort hotkey binding cancelled');
                return;
            }
            const raw = String(event.code || event.key || '').toLowerCase();
            if (!raw || ['shift', 'control', 'alt', 'meta'].includes(raw)) {
                return;
            }
            event.stopPropagation();
            event.preventDefault();
            sortHotkey = raw;
            saveHotkey();
            bindHotkey();
            cancelCapture();
            api.log(`Sort hotkey bound to ${hotkeyLabel()}`);
        };
        window.addEventListener('keydown', listener, true);
        captureCleanup = () => window.removeEventListener('keydown', listener, true);
    }

    bindHotkey();

    api.command('sortinv', sortInventory, 'sort the inventory by item type and name', { world: 'all' });
    api.command('sortinventory', sortInventory, 'sort the inventory by item type and name', { world: 'all' });
    api.command('sortkey', (args) => {
        const text = String(args || '').trim();
        if (!text) {
            api.log(`Sort hotkey: ${hotkeyLabel()}`);
            return;
        }
        sortHotkey = text.toLowerCase();
        saveHotkey();
        bindHotkey();
        api.log(`Sort hotkey bound to ${hotkeyLabel()}`);
    }, 'show or set the hotkey that sorts the inventory', { world: 'all' });
    api.menu('Sort Inventory', sortInventory, 'sort the inventory by item type and name', { world: 'all', keepOpen: true });
    api.menu('Bind Sort Hotkey', startCapture, 'press a key to trigger Sort Inventory', { world: 'all', keepOpen: true });
    api.feature({
        name: 'Sort Inventory',
        world: 'all',
        setup() {
            api.log(`inventory sort ready: ${hotkeyLabel()} hotkey, F8 menu > Sort Inventory, or "sortinv"`);
        },
    });

    api.onCleanup(() => {
        cancelCapture();
        if (stopHotkey) {
            stopHotkey();
            stopHotkey = null;
        }
    });
})();
