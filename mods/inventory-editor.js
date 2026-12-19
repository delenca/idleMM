(function inventoryEditorFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] inventory editor requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const MAX_STACK = 1000000000;
    const STATUE_AMOUNT_KEY = 'idleon-mod-statue-amount';
    const DEFAULT_STATUE_AMOUNT = 20000;
    let statueAmount = readStoredStatueAmount();

    function readStoredStatueAmount() {
        try {
            const stored = Number(window.localStorage.getItem(STATUE_AMOUNT_KEY));
            if (Number.isFinite(stored) && stored >= 1) {
                return Math.min(MAX_STACK, Math.floor(stored));
            }
        } catch {
            // localStorage can be unavailable; fall back to the default.
        }
        return DEFAULT_STATUE_AMOUNT;
    }

    function setStatueAmount(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return statueAmount;
        }
        statueAmount = Math.max(1, Math.min(MAX_STACK, Math.floor(number)));
        try {
            window.localStorage.setItem(STATUE_AMOUNT_KEY, String(statueAmount));
        } catch {
            // Ignore unavailable storage.
        }
        return statueAmount;
    }
    const PICKER_LIMIT = 1000;
    const EXCLUDED_IDS = new Set(['Blank', 'null', 'LockedInvSpace']);
    const EXCLUDED_NAMES = new Set(['ERROR', 'NULL']);
    const SLOT_STAT_KEYS = ['Speed', 'Reach', 'Weapon_Power', 'STR', 'AGI', 'WIS', 'LUK', 'Defence'];

    let root = null;
    let grid = null;
    let detail = null;
    let detailSlot = null;
    let detailName = null;
    let detailMeta = null;
    let qtyInput = null;
    let setButton = null;
    let deleteButton = null;
    let addButton = null;
    let moneyLabel = null;
    let statusLabel = null;
    let picker = null;
    let pickerTitle = null;
    let pickerSearch = null;
    let pickerQty = null;
    let pickerList = null;
    let pickerCount = null;
    let selectedSlot = null;
    let pickerOpen = false;
    let allItems = [];
    let visible = false;

    function normalize(value) {
        return String(value == null ? '' : value).toLowerCase().replace(/[\s_]+/g, '');
    }

    function formatQuantity(value) {
        const number = Number(value) || 0;
        if (number >= 1e12) return number.toExponential(2).replace('+', '');
        if (number >= 1e9) return `${(number / 1e9).toFixed(number >= 1e10 ? 1 : 2)}B`;
        if (number >= 1e6) return `${(number / 1e6).toFixed(number >= 1e7 ? 1 : 2)}M`;
        if (number >= 1e4) return `${(number / 1e3).toFixed(1)}K`;
        return String(Math.round(number));
    }

    function formatMoney(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return 'unknown';
        }
        if (number >= 1e16) {
            return number.toExponential(3).replace('+', '');
        }
        return Math.floor(number).toLocaleString('en-US');
    }

    function clampQuantity(value, fallback = 1) {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return fallback;
        }
        return Math.max(0, Math.min(MAX_STACK, Math.floor(number)));
    }

    function itemInfo(id) {
        const defs = api.getItemDefs() || {};
        const def = defs[id] && defs[id].h;
        const rawName = def && def.displayName != null ? String(def.displayName) : String(id || 'Blank');
        return {
            id,
            name: rawName.replace(/_/g, ' '),
            def: def || null,
        };
    }

    function isBlankId(id) {
        return !id || id === 'Blank' || id === 'null';
    }

    function collectItems() {
        const defs = api.getItemDefs();
        if (!defs) {
            return [];
        }
        const items = [];
        for (const id of Object.keys(defs)) {
            if (EXCLUDED_IDS.has(id)) {
                continue;
            }
            const def = defs[id] && defs[id].h;
            if (!def) {
                continue;
            }
            const display = String(def.displayName == null ? id : def.displayName);
            if (EXCLUDED_NAMES.has(display)) {
                continue;
            }
            items.push({
                id,
                display: display.replace(/_/g, ' '),
                rawName: display,
                internalId: def.ID == null ? '' : String(def.ID),
                type: def.typeGen == null ? '' : String(def.typeGen),
                def,
            });
        }
        items.sort((a, b) => a.display.localeCompare(b.display) || a.id.localeCompare(b.id));
        return items;
    }

    function refreshItems() {
        allItems = collectItems();
    }

    function getSlots() {
        const gga = api.getGGA();
        const order = gga && gga.InventoryOrder;
        const quantities = gga && gga.ItemQuantity;
        if (!order || !quantities) {
            return [];
        }
        const owned = Math.max(0, Math.min(Number(gga.InventorySlotsOwned) || order.length, order.length));
        const slots = [];
        for (let slot = 0; slot < owned; slot++) {
            const id = String(order[slot] == null ? 'Blank' : order[slot]);
            slots.push({
                slot,
                id,
                qty: Number(quantities[slot]) || 0,
                empty: isBlankId(id),
            });
        }
        return slots;
    }

    function resetItemMap(gga, slot, def) {
        const map = gga && gga.ItemMap && gga.ItemMap[slot];
        if (!map || !map.h) {
            return;
        }
        for (const key of SLOT_STAT_KEYS) {
            map.h[key] = 0;
        }
        if (def) {
            for (const key of Object.keys(def)) {
                if (/^UQ\d+(txt|val)$/.test(key)) {
                    map.h[key] = 0;
                }
            }
        }
    }

    function clearSlot(gga, slot) {
        gga.InventoryOrder[slot] = 'Blank';
        gga.ItemQuantity[slot] = 0;
        resetItemMap(gga, slot, null);
    }

    function updateMoneyLabel() {
        if (!moneyLabel) {
            return;
        }
        const gga = api.getGGA();
        moneyLabel.textContent = `Money: ${formatMoney(gga && gga.Money)}`;
    }

    function makeCell(entry) {
        const selected = selectedSlot === entry.slot;
        const info = entry.empty ? null : itemInfo(entry.id);
        const cell = document.createElement('div');
        cell.id = `idleon-mod-inventory-slot-${entry.slot}`;
        cell.title = entry.empty
            ? `Slot ${entry.slot + 1}: empty — click to add an item`
            : `Slot ${entry.slot + 1}: ${info.name} (${entry.id}) x${entry.qty}`;
        Object.assign(cell.style, {
            position: 'relative',
            height: '48px',
            minWidth: '0',
            padding: '4px 5px',
            boxSizing: 'border-box',
            overflow: 'hidden',
            cursor: 'pointer',
            background: entry.empty ? 'rgba(10, 16, 28, 0.8)' : 'rgba(58, 96, 160, 0.24)',
            border: selected
                ? '1px solid #7dffb0'
                : entry.empty
                    ? '1px solid rgba(140, 180, 255, 0.14)'
                    : '1px solid rgba(140, 180, 255, 0.34)',
            borderRadius: '5px',
            boxShadow: selected ? '0 0 0 1px rgba(125, 255, 176, 0.45) inset' : 'none',
            color: entry.empty ? '#61708f' : '#e4ebff',
        });

        const number = document.createElement('div');
        number.textContent = String(entry.slot + 1);
        Object.assign(number.style, {
            position: 'absolute',
            top: '2px',
            right: '4px',
            fontSize: '8px',
            lineHeight: '1',
            color: selected ? '#7dffb0' : '#5f729a',
        });

        const name = document.createElement('div');
        name.textContent = entry.empty ? '+' : info.name;
        Object.assign(name.style, {
            marginTop: '7px',
            fontSize: '9px',
            lineHeight: '1.2',
            fontWeight: entry.empty ? 'normal' : 'bold',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
        });

        const amount = document.createElement('div');
        amount.textContent = entry.empty ? '' : formatQuantity(entry.qty);
        Object.assign(amount.style, {
            marginTop: '2px',
            fontSize: '9px',
            lineHeight: '1.1',
            color: selected ? '#7dffb0' : '#9fb0d0',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
        });

        cell.append(number, name, amount);
        const icon = entry.empty ? null : api.makeItemIcon(entry.id, 18);
        if (icon) {
            Object.assign(icon.style, { position: 'absolute', top: '3px', left: '4px' });
            name.style.marginLeft = '22px';
            cell.appendChild(icon);
        }
        cell.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            selectSlot(entry.slot, entry.empty);
        });
        cell.addEventListener('dblclick', (event) => {
            event.stopPropagation();
            event.preventDefault();
            selectSlot(entry.slot, false);
            openPicker();
        });
        return cell;
    }

    function renderGrid() {
        if (!grid) {
            return;
        }
        grid.textContent = '';
        const slots = getSlots();
        if (!slots.length) {
            const empty = document.createElement('div');
            empty.textContent = 'Inventory is not available yet.';
            Object.assign(empty.style, { padding: '18px 12px', color: '#9fb0d0' });
            grid.appendChild(empty);
            return;
        }
        for (const entry of slots) {
            grid.appendChild(makeCell(entry));
        }
    }

    function currentSlot() {
        const gga = api.getGGA();
        if (!gga || selectedSlot == null) {
            return null;
        }
        const id = String((gga.InventoryOrder && gga.InventoryOrder[selectedSlot]) || 'Blank');
        return {
            slot: selectedSlot,
            id,
            qty: Number(gga.ItemQuantity && gga.ItemQuantity[selectedSlot]) || 0,
            empty: isBlankId(id),
        };
    }

    function setButtonState(enabled) {
        if (setButton) setButton.disabled = !enabled;
        if (deleteButton) deleteButton.disabled = !enabled;
        if (setButton) setButton.style.opacity = enabled ? '1' : '0.4';
        if (deleteButton) deleteButton.style.opacity = enabled ? '1' : '0.4';
    }

    function renderDetail() {
        if (!detail) {
            return;
        }
        const slot = currentSlot();
        if (!slot) {
            detailSlot.textContent = 'NO SLOT SELECTED';
            detailName.textContent = 'Click a slot';
            detailMeta.textContent = 'Click an empty slot to add an item, or click an occupied slot to edit it.';
            qtyInput.value = '1';
            addButton.textContent = 'Add Item…';
            setButtonState(false);
            return;
        }
        detailSlot.textContent = `SLOT ${slot.slot + 1}`;
        if (slot.empty) {
            detailName.textContent = 'Empty slot';
            detailMeta.textContent = 'Click Add Item to choose what goes in this slot.';
            qtyInput.value = '1';
            addButton.textContent = 'Add Item…';
            setButtonState(false);
        } else {
            const info = itemInfo(slot.id);
            detailName.textContent = info.name;
            detailMeta.textContent = `${slot.id} · ${formatQuantity(slot.qty)} in stack`;
            qtyInput.value = String(Math.round(slot.qty));
            addButton.textContent = 'Replace Item…';
            setButtonState(true);
        }
    }

    function selectSlot(slot, openIfEmpty) {
        selectedSlot = slot;
        renderGrid();
        renderDetail();
        if (openIfEmpty) {
            openPicker();
        }
    }

    function applyStack() {
        const gga = api.getGGA();
        const slot = currentSlot();
        if (!gga || !slot || slot.empty) {
            return;
        }
        const quantity = clampQuantity(qtyInput.value, 1);
        if (quantity <= 0) {
            deleteSelectedSlot();
            return;
        }
        gga.ItemQuantity[slot.slot] = quantity;
        api.log(`Inventory: slot ${slot.slot + 1} stack set to ${quantity}`);
        renderGrid();
        renderDetail();
    }

    function deleteSelectedSlot() {
        const gga = api.getGGA();
        const slot = currentSlot();
        if (!gga || !slot || slot.empty) {
            return;
        }
        clearSlot(gga, slot.slot);
        api.log(`Inventory: deleted ${slot.id} from slot ${slot.slot + 1}`);
        renderGrid();
        renderDetail();
    }

    function openPicker() {
        if (!picker || selectedSlot == null) {
            return;
        }
        pickerOpen = true;
        pickerTitle.textContent = `Add Item to Slot ${selectedSlot + 1}`;
        pickerSearch.value = '';
        pickerQty.value = '1';
        picker.style.display = 'flex';
        renderPicker();
        setTimeout(() => pickerSearch && pickerSearch.focus(), 0);
    }

    function closePicker() {
        pickerOpen = false;
        if (picker) {
            picker.style.display = 'none';
        }
        if (grid && grid.querySelector) {
            const selected = grid.querySelector(`#idleon-mod-inventory-slot-${selectedSlot}`);
            if (selected && selected.focus) {
                selected.focus();
            }
        }
    }

    function addPickerRow(item) {
        const row = document.createElement('div');
        Object.assign(row.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '3px 9px',
            cursor: 'pointer',
            borderBottom: '1px solid rgba(140, 180, 255, 0.08)',
            whiteSpace: 'nowrap',
        });

        const name = document.createElement('span');
        name.textContent = item.display;
        name.title = item.display;
        Object.assign(name.style, { flex: '1', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis' });

        const meta = document.createElement('span');
        meta.textContent = `${item.id}${item.type ? ` · ${item.type}` : ''}`;
        Object.assign(meta.style, { flexShrink: '0', color: '#7f90b3', fontSize: '9px' });

        const icon = api.makeItemIcon(item.id, 20);
        if (icon) {
            row.append(icon, name, meta);
        } else {
            row.append(name, meta);
        }
        row.addEventListener('mouseenter', () => {
            row.style.background = 'rgba(100, 150, 255, 0.18)';
        });
        row.addEventListener('mouseleave', () => {
            row.style.background = '';
        });
        row.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            assignItem(item);
        });
        pickerList.appendChild(row);
    }

    function renderPicker() {
        if (!pickerList) {
            return;
        }
        const filter = normalize(pickerSearch.value);
        pickerList.textContent = '';
        let count = 0;
        for (const item of allItems) {
            if (
                filter &&
                !normalize(item.display).includes(filter) &&
                !normalize(item.id).includes(filter) &&
                !normalize(item.internalId).includes(filter) &&
                !normalize(item.type).includes(filter)
            ) {
                continue;
            }
            addPickerRow(item);
            if (++count >= PICKER_LIMIT) {
                break;
            }
        }
        if (!count) {
            const empty = document.createElement('div');
            empty.textContent = 'No items match that filter.';
            Object.assign(empty.style, { padding: '12px', color: '#9fb0d0' });
            pickerList.appendChild(empty);
        }
        if (pickerCount) {
            pickerCount.textContent = `Showing ${count} of ${allItems.length} items`;
        }
    }

    function assignItem(item) {
        const gga = api.getGGA();
        if (!gga || selectedSlot == null) {
            return;
        }
        const quantity = clampQuantity(pickerQty.value, 1) || 1;
        gga.InventoryOrder[selectedSlot] = item.id;
        gga.ItemQuantity[selectedSlot] = quantity;
        resetItemMap(gga, selectedSlot, item.def);
        api.log(`Inventory: slot ${selectedSlot + 1} = ${quantity} x ${item.display} (${item.id})`);
        closePicker();
        renderGrid();
        renderDetail();
    }

    function doubleMoney() {
        const gga = api.getGGA();
        if (!gga) {
            api.log('Double Money: game is not ready');
            return;
        }
        const current = Number(gga.Money);
        if (!Number.isFinite(current)) {
            api.log('Double Money: current money is not a finite number');
            return;
        }
        const next = current * 2;
        if (!Number.isFinite(next)) {
            api.log('Double Money: result is too large');
            return;
        }
        gga.Money = next;
        updateMoneyLabel();
        api.log(`Double Money: ${formatMoney(current)} -> ${formatMoney(next)}`);
    }

    function statueIds() {
        const defs = api.getItemDefs() || {};
        return Object.keys(defs)
            .filter((id) => /^EquipmentStatues\d+$/.test(id) && !EXCLUDED_IDS.has(id))
            .sort((a, b) => Number(a.replace(/\D+/g, '')) - Number(b.replace(/\D+/g, '')));
    }

    function grantStatues() {
        const gga = api.getGGA();
        if (!gga) {
            api.log('Statues: game is not ready');
            return;
        }
        const defs = api.getItemDefs() || {};
        const order = gga.InventoryOrder;
        const quantities = gga.ItemQuantity;
        if (!order || !quantities) {
            api.log('Statues: inventory is not ready');
            return;
        }
        const ids = statueIds();
        if (!ids.length) {
            api.log('Statues: no statue items were found');
            return;
        }
        const owned = Math.max(0, Math.min(Number(gga.InventorySlotsOwned) || order.length, order.length));
        const emptySlots = [];
        for (let slot = 0; slot < owned; slot += 1) {
            if (isBlankId(String(order[slot] == null ? 'Blank' : order[slot]))) {
                emptySlots.push(slot);
            }
        }

        let granted = 0;
        let missingSlots = 0;
        for (const id of ids) {
            let slot = -1;
            for (let candidate = 0; candidate < owned; candidate += 1) {
                if (String(order[candidate]) === id) {
                    slot = candidate;
                    break;
                }
            }
            if (slot < 0) {
                if (!emptySlots.length) {
                    missingSlots += 1;
                    continue;
                }
                slot = emptySlots.shift();
                order[slot] = id;
                quantities[slot] = 0;
            }
            const current = Number(quantities[slot]) || 0;
            quantities[slot] = Math.min(MAX_STACK, current + statueAmount);
            if (current === 0) {
                const def = defs[id] && defs[id].h;
                resetItemMap(gga, slot, def);
            }
            granted += 1;
        }

        renderGrid();
        renderDetail();
        api.log(
            `Statues: added ${statueAmount.toLocaleString('en-US')} to ${granted} statue stack${granted === 1 ? '' : 's'}` +
                (missingSlots ? `; ${missingSlots} had no free inventory slot` : '')
        );
    }

    function block(event) {
        event.stopPropagation();
    }

    function onCaptureKey(event) {
        if (!visible) {
            return;
        }
        if (event.key === 'Escape') {
            event.stopPropagation();
            event.preventDefault();
            if (pickerOpen) {
                closePicker();
            } else {
                hide();
            }
            return;
        }
        const tag = event.target && event.target.tagName ? String(event.target.tagName).toLowerCase() : '';
        if (event.key === 'Delete' && tag !== 'input' && !pickerOpen && selectedSlot != null) {
            event.stopPropagation();
            event.preventDefault();
            deleteSelectedSlot();
            return;
        }
        // Digits and Backspace are let through so the game's own text popups
        // (like the stack-size prompt) can be typed into; our own inputs stop
        // these events themselves.
        if (/^[0-9]$/.test(String(event.key)) || event.key === 'Backspace') {
            return;
        }
        // Stop menu keystrokes before the game sees them. Keyup is deliberately
        // left alone so a held movement key cannot stay "down" after closing.
        event.stopPropagation();
    }

    function makeButton(label, primary) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        Object.assign(button.style, {
            flex: '1',
            minWidth: '0',
            padding: '6px 8px',
            cursor: 'pointer',
            color: primary ? '#07130f' : '#dfe8ff',
            background: primary ? 'linear-gradient(135deg, #7dffb0, #35c47c)' : 'rgba(70, 110, 190, 0.22)',
            border: primary ? '1px solid #7dffb0' : '1px solid rgba(140, 180, 255, 0.35)',
            borderRadius: '5px',
            font: 'inherit',
            fontWeight: 'bold',
        });
        return button;
    }

    function styleInput(input) {
        Object.assign(input.style, {
            width: '100%',
            boxSizing: 'border-box',
            background: 'rgba(20, 28, 44, 0.9)',
            color: '#dfe8ff',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '4px',
            outline: 'none',
            font: 'inherit',
            padding: '5px 7px',
        });
        for (const type of ['click', 'mousedown', 'mouseup', 'keydown', 'wheel', 'input', 'change']) {
            input.addEventListener(type, (event) => {
                if (event && event.stopPropagation) {
                    event.stopPropagation();
                }
            });
        }
    }

    function build() {
        if (root || (!document.body && !document.documentElement)) {
            return;
        }

        root = document.createElement('div');
        root.id = 'idleon-mod-inventory';
        Object.assign(root.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '920px',
            maxWidth: 'calc(100vw - 24px)',
            height: '600px',
            maxHeight: 'calc(100vh - 24px)',
            zIndex: '2147483645',
            background: 'linear-gradient(160deg, rgba(20, 32, 55, 0.98), rgba(8, 12, 20, 0.99))',
            color: '#dfe8ff',
            font: '11px/1.5 Consolas, monospace',
            border: '1px solid rgba(140, 180, 255, 0.45)',
            borderRadius: '9px',
            display: 'none',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 18px 60px rgba(0, 0, 0, 0.7)',
        });

        const header = document.createElement('div');
        Object.assign(header.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '9px 12px',
            background: 'linear-gradient(135deg, rgba(60, 100, 175, 0.32), rgba(12, 20, 36, 0.1))',
            borderBottom: '1px solid rgba(140, 180, 255, 0.24)',
        });
        const title = document.createElement('div');
        title.textContent = 'Inventory Editor';
        Object.assign(title.style, { flex: '1', color: '#a9c8ff', fontSize: '14px', fontWeight: 'bold', letterSpacing: '0.3px' });
        const headerHint = document.createElement('span');
        headerHint.textContent = 'Click a slot to edit';
        Object.assign(headerHint.style, { color: '#8798ba', fontSize: '9px' });
        const back = document.createElement('span');
        back.textContent = '‹ Back';
        back.title = 'Back to mod menu (F8)';
        Object.assign(back.style, {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2px 9px',
            color: '#9fb0d0',
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(140, 180, 255, 0.2)',
            borderRadius: '5px',
            fontSize: '11px',
            fontWeight: 'bold',
            lineHeight: '1.4',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
        });
        back.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            api.showMainMenu();
        });
        header.append(title, headerHint, back);

        const body = document.createElement('div');
        Object.assign(body.style, { flex: '1', minHeight: '0', display: 'flex' });

        const gridWrap = document.createElement('div');
        Object.assign(gridWrap.style, { flex: '1', minWidth: '0', overflowY: 'auto', padding: '8px' });
        grid = document.createElement('div');
        grid.id = 'idleon-mod-inventory-grid';
        Object.assign(grid.style, {
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            gap: '4px',
        });
        gridWrap.appendChild(grid);

        detail = document.createElement('div');
        Object.assign(detail.style, {
            flexShrink: '0',
            width: '236px',
            display: 'flex',
            flexDirection: 'column',
            gap: '7px',
            padding: '10px 11px',
            boxSizing: 'border-box',
            borderLeft: '1px solid rgba(140, 180, 255, 0.2)',
            background: 'rgba(8, 14, 26, 0.55)',
        });

        detailSlot = document.createElement('div');
        Object.assign(detailSlot.style, { color: '#8ab4ff', fontSize: '9px', fontWeight: 'bold', letterSpacing: '1px' });

        detailName = document.createElement('div');
        Object.assign(detailName.style, { color: '#e4ebff', fontSize: '13px', fontWeight: 'bold', lineHeight: '1.2' });

        detailMeta = document.createElement('div');
        Object.assign(detailMeta.style, { color: '#8798ba', fontSize: '9px', minHeight: '26px' });

        const qtyLabel = document.createElement('div');
        qtyLabel.textContent = 'Stack size';
        Object.assign(qtyLabel.style, { color: '#9fb0d0', fontSize: '9px' });

        qtyInput = document.createElement('input');
        qtyInput.type = 'number';
        qtyInput.min = '0';
        qtyInput.max = String(MAX_STACK);
        qtyInput.step = '1';
        qtyInput.value = '1';
        styleInput(qtyInput);
        qtyInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                applyStack();
            }
        });

        const stackRow = document.createElement('div');
        Object.assign(stackRow.style, { display: 'flex', gap: '6px' });
        setButton = makeButton('Set Stack', true);
        setButton.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            applyStack();
        });
        stackRow.appendChild(setButton);

        deleteButton = makeButton('Delete', false);
        Object.assign(deleteButton.style, { color: '#ff9f9f', border: '1px solid rgba(255, 120, 120, 0.5)' });
        deleteButton.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            deleteSelectedSlot();
        });

        addButton = makeButton('Add Item…', false);
        addButton.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            openPicker();
        });

        const hint = document.createElement('div');
        hint.textContent = 'Click a slot to select it. Click an empty slot, or Add Item, to place an item there.';
        Object.assign(hint.style, { marginTop: 'auto', color: '#7386ab', fontSize: '9px', lineHeight: '1.4' });

        detail.append(detailSlot, detailName, detailMeta, qtyLabel, qtyInput, stackRow, deleteButton, addButton, hint);
        body.append(gridWrap, detail);

        const footer = document.createElement('div');
        Object.assign(footer.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '6px 12px',
            color: '#8798ba',
            background: 'rgba(8, 12, 20, 0.7)',
            borderTop: '1px solid rgba(140, 180, 255, 0.2)',
            fontSize: '9px',
        });
        moneyLabel = document.createElement('span');
        Object.assign(moneyLabel.style, { color: '#c9ffe1', fontWeight: 'bold' });
        statusLabel = document.createElement('span');
        statusLabel.textContent = 'Changes are client-side only; the server may correct them after a reload.';
        Object.assign(statusLabel.style, { flex: '1', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
        const moneyButton = makeButton('Double Money', true);
        Object.assign(moneyButton.style, { flex: '0 0 auto', padding: '3px 10px' });
        moneyButton.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            doubleMoney();
        });
        const statueButton = makeButton('Give Statues', false);
        Object.assign(statueButton.style, { flex: '0 0 auto', padding: '3px 10px' });
        statueButton.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            grantStatues();
        });
        footer.append(moneyLabel, statusLabel, statueButton, moneyButton);

        root.append(header, body, footer);

        picker = document.createElement('div');
        picker.id = 'idleon-mod-inventory-picker';
        Object.assign(picker.style, {
            position: 'absolute',
            top: '0',
            left: '0',
            right: '0',
            bottom: '0',
            zIndex: '3',
            display: 'none',
            flexDirection: 'column',
            background: 'rgba(8, 12, 20, 0.99)',
        });

        const pickerHeader = document.createElement('div');
        Object.assign(pickerHeader.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '9px 12px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.24)',
        });
        pickerTitle = document.createElement('div');
        Object.assign(pickerTitle.style, { flex: '1', color: '#a9c8ff', fontSize: '13px', fontWeight: 'bold' });

        const backButton = document.createElement('button');
        backButton.type = 'button';
        backButton.textContent = '← Back';
        Object.assign(backButton.style, {
            padding: '3px 9px',
            cursor: 'pointer',
            color: '#dfe8ff',
            background: 'rgba(70, 110, 190, 0.22)',
            border: '1px solid rgba(140, 180, 255, 0.35)',
            borderRadius: '5px',
            font: 'inherit',
        });
        backButton.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            closePicker();
        });
        pickerHeader.append(pickerTitle, backButton);

        const pickerControls = document.createElement('div');
        Object.assign(pickerControls.style, {
            flexShrink: '0',
            display: 'flex',
            gap: '8px',
            padding: '8px 12px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.15)',
        });

        pickerSearch = document.createElement('input');
        pickerSearch.placeholder = 'Filter items by name, id, or type...';
        styleInput(pickerSearch);
        Object.assign(pickerSearch.style, { flex: '1', width: 'auto' });
        pickerSearch.addEventListener('input', renderPicker);

        const qtyWrap = document.createElement('div');
        Object.assign(qtyWrap.style, { display: 'flex', alignItems: 'center', gap: '6px', flexShrink: '0' });
        const pickerQtyLabel = document.createElement('span');
        pickerQtyLabel.textContent = 'Amount:';
        pickerQty = document.createElement('input');
        pickerQty.type = 'number';
        pickerQty.min = '1';
        pickerQty.max = String(MAX_STACK);
        pickerQty.step = '1';
        pickerQty.value = '1';
        styleInput(pickerQty);
        Object.assign(pickerQty.style, { width: '100px' });
        qtyWrap.append(pickerQtyLabel, pickerQty);

        pickerControls.append(pickerSearch, qtyWrap);

        pickerList = document.createElement('div');
        Object.assign(pickerList.style, { flex: '1', minHeight: '0', overflowY: 'auto', padding: '4px 0' });

        const pickerFooter = document.createElement('div');
        Object.assign(pickerFooter.style, {
            flexShrink: '0',
            display: 'flex',
            gap: '10px',
            padding: '6px 12px',
            borderTop: '1px solid rgba(140, 180, 255, 0.25)',
            color: '#9fb0d0',
            fontSize: '9px',
        });
        pickerCount = document.createElement('span');
        const pickerHint = document.createElement('span');
        pickerHint.textContent = 'Click an item to place it in the selected slot. Esc goes back.';
        pickerFooter.append(pickerCount, pickerHint);

        picker.append(pickerHeader, pickerControls, pickerList, pickerFooter);
        root.appendChild(picker);

        (document.body || document.documentElement).appendChild(root);
        api.makeDraggable(root, header);
        api.makeDraggable(root, pickerHeader);

        for (const type of ['mousedown', 'mouseup', 'click', 'wheel']) {
            root.addEventListener(type, block);
        }
        window.addEventListener('keydown', onCaptureKey, true);

        api.onCleanup(() => {
            window.removeEventListener('keydown', onCaptureKey, true);
            root && root.remove();
            root = null;
            grid = null;
            detail = null;
            picker = null;
        });
    }

    function buildWhenReady() {
        if (document.body || document.documentElement) {
            build();
            return;
        }
        const timer = setInterval(() => {
            if (document.body || document.documentElement) {
                clearInterval(timer);
                build();
            }
        }, 50);
        api.onCleanup(() => clearInterval(timer));
    }
    buildWhenReady();

    api.registerOverlay('inventory-editor', { hide, isVisible: () => visible });

    function show() {
        visible = true;
        if (!root) {
            return;
        }
        refreshItems();
        if (selectedSlot == null) {
            const slots = getSlots();
            const first = slots.find((entry) => !entry.empty);
            selectedSlot = first ? first.slot : slots.length ? slots[0].slot : null;
        }
        pickerOpen = false;
        if (picker) {
            picker.style.display = 'none';
        }
        root.style.display = 'flex';
        renderGrid();
        renderDetail();
        updateMoneyLabel();
    }

    function hide() {
        visible = false;
        pickerOpen = false;
        if (root) {
            root.style.display = 'none';
        }
    }

    api.menu('Inventory Editor', show, 'view and edit inventory slots', { world: 'all' });
    api.menu('Double Money', doubleMoney, 'double your current coins', { world: 'all', keepOpen: true });
    api.menu('Give Statues', grantStatues, 'add the configured amount to every statue stack', { world: 'all', keepOpen: true });
    api.menu('Statue Amount', () => api.log(`Statue Amount: ${statueAmount}`), 'input sets how many of each statue to give', {
        world: 'all',
        control: 'number',
        min: 1,
        max: MAX_STACK,
        step: 1000,
        getValue: () => statueAmount,
        setValue: setStatueAmount,
        format: (value) => `x${Number(value).toLocaleString('en-US')}`,
    });
    api.command('inventory', show, 'open the Inventory Editor', { world: 'all' });
    api.command('inveditor', show, 'open the Inventory Editor', { world: 'all' });
    api.command('invmenu', show, 'open the Inventory Editor', { world: 'all' });
    api.command('doublemoney', doubleMoney, 'double your current coins', { world: 'all' });
    api.command('doublecoins', doubleMoney, 'double your current coins', { world: 'all' });
    api.command('statues', (args) => {
        const text = String(args || '').trim();
        if (text) {
            setStatueAmount(text);
        }
        grantStatues();
    }, 'give the configured amount of every statue (statues <n> sets the amount)', { world: 'all' });
    api.command('20kstatues', grantStatues, 'give the configured amount of every statue', { world: 'all' });
    api.command('statueamount', (args) => {
        api.log(`Statue Amount: ${setStatueAmount(args)}`);
    }, 'set how many of each statue Give Statues adds', { world: 'all' });

    api.onTick(() => {
        if (visible) {
            updateMoneyLabel();
        }
    }, 1000);

    api.feature({
        name: 'Inventory Editor',
        setup() {
            refreshItems();
            api.log('inventory editor ready: open via F8 menu > Inventory Editor');
        },
    });
})();
