(function modMenuFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] mod menu requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const HOTKEY = 'f8';
    let root = null;
    let nav = null;
    let pageHost = null;
    let topElement = null;
    let titleElement = null;
    let subtitleElement = null;
    let list = null;
    let mountedPage = null;
    let mountedPageSaved = null;
    let mountedPageParent = null;
    let searchInput = null;
    let searchText = '';
    let visible = false;
    let inputBlockUntil = 0;
    let geometry = null;
    let activePointerCleanup = null;
    let pointerInsideMenu = false;
    let lastRenderKey = null;
    let selectedGroup = readStoredSelection();
    let navWidth = readStoredNavWidth();
    let pinnedGroups = readStoredPinned();
    const paneCollapsedGroups = new Set();
    let trackingLoadShift = true;
    let shiftHeldDuringLoad = window.__idleonLoadShift === true;
    let loadShiftAutoShown = false;
    const GEOMETRY_KEY = 'idleon-mod-menu-geometry';
    const LAYOUT_KEY = 'idleon-mod-menu-layout';
    const SELECTED_KEY = 'idleon-mod-menu-selected';
    const PINNED_KEY = 'idleon-mod-menu-pinned';
    const NAV_WIDTH_KEY = 'idleon-mod-menu-nav-width';
    const THEME_KEY = 'idleon-mod-menu-theme';
    const TEXT_KEY = 'idleon-mod-menu-text-colour';
    const DARK_KEY = 'idleon-mod-menu-darkness';
    const THEMES = [
        { id: 'default', label: 'IdleOn Blue', accent: '#7dffb0', accentBg: 'rgba(80, 220, 150, 0.12)', title: '#a9c8ff', heading: '#8aa9ee' },
        { id: 'cyan', label: 'Cyan', accent: '#7de8ff', accentBg: 'rgba(80, 200, 220, 0.12)', title: '#a9e6ff', heading: '#7fc8e6' },
        { id: 'gold', label: 'Gold', accent: '#ffd36e', accentBg: 'rgba(220, 180, 80, 0.12)', title: '#ffe1a9', heading: '#e6c87f' },
        { id: 'amethyst', label: 'Amethyst', accent: '#c79bff', accentBg: 'rgba(160, 100, 220, 0.12)', title: '#d6b8ff', heading: '#b48fe6' },
        { id: 'crimson', label: 'Crimson', accent: '#ff8a8a', accentBg: 'rgba(220, 80, 80, 0.12)', title: '#ffb8b8', heading: '#e68f8f' },
        { id: 'mono', label: 'Mono', accent: '#dfe8ff', accentBg: 'rgba(180, 200, 230, 0.1)', title: '#dfe8ff', heading: '#9fb0d0' },
        { id: 'nord', label: 'Nord', accent: '#88c0d0', accentBg: 'rgba(136, 192, 208, 0.12)', title: '#eceff4', heading: '#81a1c1' },
        { id: 'dracula', label: 'Dracula', accent: '#bd93f9', accentBg: 'rgba(189, 147, 249, 0.12)', title: '#f8f8f2', heading: '#ff79c6' },
        { id: 'solarized', label: 'Solarized', accent: '#b58900', accentBg: 'rgba(181, 137, 0, 0.12)', title: '#eee8d5', heading: '#2aa198' },
        { id: 'gruvbox', label: 'Gruvbox', accent: '#fe8019', accentBg: 'rgba(254, 128, 25, 0.12)', title: '#ebdbb2', heading: '#fabd2f' },
        { id: 'tokyo', label: 'Tokyo Night', accent: '#7aa2f7', accentBg: 'rgba(122, 162, 247, 0.12)', title: '#c0caf5', heading: '#bb9af7' },
        { id: 'catppuccin', label: 'Catppuccin', accent: '#cba6f7', accentBg: 'rgba(203, 166, 247, 0.12)', title: '#cdd6f4', heading: '#f5c2e7' },
        { id: 'monokai', label: 'Monokai', accent: '#a6e22e', accentBg: 'rgba(166, 226, 46, 0.12)', title: '#f8f8f2', heading: '#f92672' },
        { id: 'discord', label: 'Discord', accent: '#5865f2', accentBg: 'rgba(88, 101, 242, 0.14)', title: '#ffffff', heading: '#7289da' },
        { id: 'spring', label: 'Spring', accent: '#7dd87d', accentBg: 'rgba(80, 200, 120, 0.12)', title: '#d9ffd9', heading: '#a8e6a0' },
        { id: 'summer', label: 'Summer', accent: '#ffd166', accentBg: 'rgba(240, 190, 80, 0.12)', title: '#fff3c4', heading: '#ffe08a' },
        { id: 'autumn', label: 'Autumn', accent: '#ff9f43', accentBg: 'rgba(230, 140, 60, 0.12)', title: '#ffe3c2', heading: '#ffb86b' },
        { id: 'winter', label: 'Winter', accent: '#7fd8ff', accentBg: 'rgba(120, 200, 230, 0.12)', title: '#e8f7ff', heading: '#a5d8ff' },
        { id: 'dark', label: 'Dark Mode', accent: '#9b8cff', accentBg: 'rgba(120, 100, 220, 0.14)', title: '#ffffff', heading: '#b0a4ff' },
    ];
    let themeId = readStoredTheme();
    let textColour = readStoredTextColour();
    let darkness = readStoredDarkness();

    function readStoredTextColour() {
        try {
            const stored = window.localStorage.getItem(TEXT_KEY);
            if (stored && /^#[0-9a-f]{6}$/i.test(stored)) {
                return stored;
            }
        } catch {
            // Ignore storage failures.
        }
        return '';
    }

    function readStoredDarkness() {
        try {
            const stored = Number(window.localStorage.getItem(DARK_KEY));
            if (Number.isFinite(stored)) {
                return Math.max(0, Math.min(100, stored));
            }
        } catch {
            // Ignore storage failures.
        }
        return 0;
    }

    function setTextColour(value) {
        const text = String(value || '');
        textColour = /^#[0-9a-f]{6}$/i.test(text) ? text : '';
        try {
            window.localStorage.setItem(TEXT_KEY, textColour);
        } catch {
            // Ignore storage failures.
        }
        if (coloursSwatches) {
            renderTextSwatches();
        }
        applyTheme();
        lastRenderKey = null;
        render();
    }

    function setDarkness(value) {
        const number = Number(value);
        darkness = Number.isFinite(number) ? Math.max(0, Math.min(100, Math.round(number))) : 0;
        try {
            window.localStorage.setItem(DARK_KEY, String(darkness));
        } catch {
            // Ignore storage failures.
        }
        if (coloursDarkInput) {
            coloursDarkInput.value = String(darkness);
        }
        if (coloursDarkLabel) {
            coloursDarkLabel.textContent = `Background Darkness: ${darkness}%`;
        }
        applyTheme();
        lastRenderKey = null;
        render();
    }

    function themeTitle() {
        return textColour || currentTheme().title;
    }

    function themeHeading() {
        return textColour || currentTheme().heading;
    }

    function readStoredTheme() {
        try {
            const stored = window.localStorage.getItem(THEME_KEY);
            if (stored && THEMES.some((theme) => theme.id === stored)) {
                return stored;
            }
        } catch {
            // Ignore storage failures.
        }
        return THEMES[0].id;
    }

    function currentTheme() {
        return THEMES.find((theme) => theme.id === themeId) || THEMES[0];
    }

    function setTheme(id) {
        if (!THEMES.some((theme) => theme.id === id)) {
            return;
        }
        themeId = id;
        try {
            window.localStorage.setItem(THEME_KEY, id);
        } catch {
            // Ignore storage failures.
        }
        applyTheme();
        lastRenderKey = null;
        render();
        renderColoursPage();
    }

    function hexToRgba(hex, alpha) {
        const text = String(hex || '').replace('#', '');
        const full = text.length === 3 ? text.split('').map((ch) => ch + ch).join('') : text;
        const number = parseInt(full, 16);
        if (!Number.isFinite(number)) {
            return `rgba(125, 255, 176, ${alpha})`;
        }
        const r = (number >> 16) & 255;
        const g = (number >> 8) & 255;
        const b = number & 255;
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    function mixWithBase(hex, weight) {
        const text = String(hex || '').replace('#', '');
        const full = text.length === 3 ? text.split('').map((ch) => ch + ch).join('') : text;
        const number = parseInt(full, 16);
        if (!Number.isFinite(number)) {
            return [8, 12, 20];
        }
        const accentR = (number >> 16) & 255;
        const accentG = (number >> 8) & 255;
        const accentB = number & 255;
        return [
            Math.round(accentR * weight + 8 * (1 - weight)),
            Math.round(accentG * weight + 12 * (1 - weight)),
            Math.round(accentB * weight + 20 * (1 - weight)),
        ];
    }

    function applyTheme() {
        const theme = currentTheme();
        const ratio = darkness / 100;
        const shade = 1 - ratio;
        // The theme tints both the window background and the frame (title
        // bar, sidebar, footer); the darkness slider then fades to black.
        const panelBase = mixWithBase(theme.accent, 0.2);
        const frameBase = mixWithBase(theme.accent, 0.34);
        const panel = panelBase.map((value) => Math.round(value * shade));
        const frame = frameBase.map((value) => Math.round(value * shade));
        // 0% = frosted glass (see-through with blur), 100% = solid black.
        const panelAlpha = 0.55 + 0.45 * ratio;
        const frameAlpha = 0.6 + 0.4 * ratio;
        const blur = Math.round(12 * (1 - ratio));
        const accentAlpha = 0.16 * (1 - ratio);
        const panelRgba = `rgba(${panel[0]}, ${panel[1]}, ${panel[2]}, ${panelAlpha})`;
        const frameRgba = `rgba(${frame[0]}, ${frame[1]}, ${frame[2]}, ${frameAlpha})`;
        // The accent is only a tint on top; the base colour below it is always
        // opaque enough that 100% darkness is solid black.
        const accentFade = (alpha) =>
            `linear-gradient(160deg, ${hexToRgba(theme.accent, alpha)}, ${hexToRgba(theme.accent, 0)})`;
        if (root) {
            root.style.background = `${accentFade(accentAlpha)}, ${panelRgba}`;
            root.style.backdropFilter = blur > 0 ? `blur(${blur}px)` : '';
            root.style.webkitBackdropFilter = blur > 0 ? `blur(${blur}px)` : '';
            root.style.color = textColour || '';
        }
        if (topElement) {
            topElement.style.background = `${accentFade(0.3 * (1 - ratio))}, ${frameRgba}`;
        }
        if (nav) {
            nav.style.background = frameRgba;
            nav.style.borderRight = `1px solid ${hexToRgba(theme.accent, 0.25)}`;
        }
        if (footerElement) {
            footerElement.style.background = frameRgba;
            footerElement.style.borderTop = `1px solid ${hexToRgba(theme.accent, 0.25)}`;
        }
        if (pageHost) {
            pageHost.style.borderLeft = `1px solid ${hexToRgba(theme.accent, 0.12)}`;
        }
        if (titleElement) {
            titleElement.style.color = themeTitle();
        }
        if (subtitleElement) {
            subtitleElement.style.color = textColour || '#8798ba';
        }
    }
    const KEYBINDS_KEY = 'idleon-mod-keybinds';
    const NAV_COLLAPSED_KEY = 'idleon-mod-menu-nav-collapsed';
    const FAVOURITES_KEY = 'idleon-mod-menu-favourites';
    const FAVOURITES_GROUP = '★ Favourites';
    const DEFAULT_FOOTER = '☑ toggle    › open    # value    ↑↓ categories    right-click a row to bind a key    shift+right-click a row to favourite it    Esc / F8 close';
    let keybinds = readStoredKeybinds();
    let favouriteItems = readStoredFavourites();

    function readStoredFavourites() {
        try {
            const raw = window.localStorage.getItem(FAVOURITES_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed.map(String) : [];
        } catch {
            return [];
        }
    }

    function storeFavourites() {
        try {
            window.localStorage.setItem(FAVOURITES_KEY, JSON.stringify(favouriteItems));
        } catch {
            // Ignore storage failures.
        }
    }

    function toggleFavouriteItem(name) {
        favouriteItems = favouriteItems.includes(name)
            ? favouriteItems.filter((entry) => entry !== name)
            : [...favouriteItems, name];
        storeFavourites();
        lastRenderKey = null;
        render();
    }
    const navCollapsedGroups = new Set(readStoredNavCollapsed());

    function readStoredNavCollapsed() {
        try {
            const raw = window.localStorage.getItem(NAV_COLLAPSED_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed.map(String) : [];
        } catch {
            return [];
        }
    }

    function storeNavCollapsed() {
        try {
            window.localStorage.setItem(NAV_COLLAPSED_KEY, JSON.stringify([...navCollapsedGroups]));
        } catch {
            // Ignore storage failures.
        }
    }

    function hasNavHiddenAncestor(group) {
        const segments = groupSegments(group);
        for (let depth = 1; depth < segments.length; depth += 1) {
            if (navCollapsedGroups.has(segments.slice(0, depth).join('/'))) {
                return true;
            }
        }
        return false;
    }

    function toggleNavGroup(group) {
        if (navCollapsedGroups.has(group)) {
            navCollapsedGroups.delete(group);
        } else {
            navCollapsedGroups.add(group);
        }
        storeNavCollapsed();
        lastRenderKey = null;
        render();
    }
    let capturingKeyFor = null;
    let captureCleanup = null;
    let footerElement = null;

    function readStoredKeybinds() {
        try {
            const raw = window.localStorage.getItem(KEYBINDS_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            return {};
        }
    }

    function storeKeybinds() {
        try {
            window.localStorage.setItem(KEYBINDS_KEY, JSON.stringify(keybinds));
        } catch {
            // Ignore storage failures.
        }
    }

    function keyLabel(code) {
        const text = String(code || '');
        if (/^key./i.test(text)) {
            return text.slice(3).toUpperCase();
        }
        if (/^digit./i.test(text)) {
            return text.slice(5);
        }
        return text.toUpperCase();
    }

    function cancelKeyCapture() {
        if (captureCleanup) {
            captureCleanup();
        }
        captureCleanup = null;
        capturingKeyFor = null;
        if (footerElement) {
            footerElement.textContent = DEFAULT_FOOTER;
        }
        lastRenderKey = null;
        render();
    }

    function startKeyCapture(name) {
        cancelKeyCapture();
        capturingKeyFor = name;
        if (footerElement) {
            footerElement.textContent = `Press a key for "${name}" - Esc cancels, Backspace clears`;
        }
        const listener = (event) => {
            event.stopPropagation();
            event.preventDefault();
            if (event.key === 'Escape') {
                cancelKeyCapture();
                return;
            }
            if (event.key === 'Backspace' || event.key === 'Delete') {
                delete keybinds[name];
                storeKeybinds();
                cancelKeyCapture();
                return;
            }
            const code = String(event.code || event.key || '').toLowerCase();
            if (!code || ['shift', 'control', 'alt', 'meta'].includes(code)) {
                return;
            }
            keybinds[name] = code;
            storeKeybinds();
            cancelKeyCapture();
        };
        window.addEventListener('keydown', listener, true);
        captureCleanup = () => window.removeEventListener('keydown', listener, true);
    }

    function onBoundKey(event) {
        if (capturingKeyFor) {
            return;
        }
        const target = event.target;
        const tag = target && target.tagName ? String(target.tagName).toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || (target && target.isContentEditable)) {
            return;
        }
        const code = String(event.code || event.key || '').toLowerCase();
        const entry = Object.entries(keybinds).find(([, bound]) => bound === code);
        if (entry) {
            api.runMenuItem(entry[0]);
        }
    }
    window.addEventListener('keydown', onBoundKey);
    api.onCleanup(() => window.removeEventListener('keydown', onBoundKey));

    function readStoredSelection() {
        try {
            const value = window.localStorage.getItem(SELECTED_KEY);
            return value ? String(value) : null;
        } catch {
            return null;
        }
    }

    function storeSelection(group) {
        try {
            window.localStorage.setItem(SELECTED_KEY, String(group));
        } catch {
            // Ignore storage failures.
        }
    }

    function readStoredPinned() {
        try {
            const raw = window.localStorage.getItem(PINNED_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed.map(String) : [];
        } catch {
            return [];
        }
    }

    function storePinned() {
        try {
            window.localStorage.setItem(PINNED_KEY, JSON.stringify(pinnedGroups));
        } catch {
            // Ignore storage failures.
        }
    }

    function readStoredNavWidth() {
        try {
            const value = Number(window.localStorage.getItem(NAV_WIDTH_KEY));
            if (Number.isFinite(value) && value >= 100) {
                return Math.min(320, value);
            }
        } catch {
            // Ignore storage failures.
        }
        return 150;
    }

    function storeNavWidth() {
        try {
            window.localStorage.setItem(NAV_WIDTH_KEY, String(navWidth));
        } catch {
            // Ignore storage failures.
        }
    }
    // Manual layout: groups overrides where an entry lives, order keeps the
    // user's sequence inside each group. Both are saved in localStorage.
    let menuLayout = loadMenuLayout();

    function block(event) {
        event.stopPropagation();
    }

    const SHORT_NAMES = {
        'Flurbo Star Talents Max on Purchase': 'Flurbo Stars Max Buy',
        'Free Sneaking Building Upgrades': 'Free Sneaking Upgrades',
        '6* Cardifier Universal Upgrade': '6* Cardifier All Cards',
        'Max Shrine Effects (All Maps)': 'Max Shrine Effects',
        'Dungeon Star Talents Max Rank': 'Dungeon Stars Max Rank',
        'Disable All Monster Statuses': 'Clear Monster Statuses',
        'Always Win Summoning Battles': 'Win Summoning Battles',
        'Obol Upgrade Always Succeeds': 'Obol Upgrade Succeeds',
        'Gaming Snail Always Succeeds': 'Gaming Snail Succeeds',
        'Free Farming Market Upgrades': 'Free Farming Market',
        'Guild Point Multiplier Value': 'Guild Point Value',
        'Breeding Teams Share Health': 'Teams Share Health',
        'Giant Monsters Always Spawn': 'Giants Always Spawn',
        'Max Forge Speed & Capacity': 'Max Forge Speed',
        'Free P2W Cauldron Upgrades': 'Free P2W Cauldron',
        'Weekly Starbooks Max Level': 'Weekly Books Max Level',
        '100% Upgrade Stone Success': '100% Stone Success',
        'Free Arcade Gold Ball Shop': 'Free Arcade Gold Balls',
        'Infinite Dungeon HP & Mana': 'Infinite Dungeon HP',
        'TD Free Towers & Upgrades': 'TD Free Towers',
        'Max Fishing Power & Speed': 'Max Fishing Power',
        'Obol Combine Needs 1 Obol': 'Combine Needs 1 Obol',
        'Limited Specials 99 Stock': 'Specials 99 Stock',
        'Gaming Log No Skull Cards': 'Gaming Log No Skulls',
        'Always Roll Rare Plushie': 'Always Rare Plushie',
        'Free Event Shop Upgrades': 'Free Event Shop',
        'Free Spelunking Upgrades': 'Free Spelunking',
    };
    const NAME_LIMIT = 24;

    function displayName(name) {
        const text = String(name);
        if (SHORT_NAMES[text]) {
            return SHORT_NAMES[text];
        }
        if (text.length <= NAME_LIMIT) {
            return text;
        }
        return text.slice(0, NAME_LIMIT - 3).trimEnd() + '…';
    }

    function stopInputEvents(input) {
        for (const type of ['click', 'mousedown', 'mouseup', 'keydown', 'wheel', 'input', 'change']) {
            input.addEventListener(type, (event) => {
                if (event && event.stopPropagation) {
                    event.stopPropagation();
                }
            });
        }
    }

    function viewportSize() {
        const width = Number(window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 0);
        const height = Number(window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0);
        return {
            width: width > 0 ? width : 1280,
            height: height > 0 ? height : 720,
        };
    }

    function clampGeometry(next) {
        const view = viewportSize();
        const width = Math.max(320, Math.min(Number(next.width) || 470, view.width - 16));
        const height = Math.max(240, Math.min(Number(next.height) || 520, view.height - 16));
        return {
            width,
            height,
            left: Math.max(0, Math.min(Number(next.left) || 0, view.width - width)),
            top: Math.max(0, Math.min(Number(next.top) || 0, view.height - height)),
        };
    }

    function defaultGeometry() {
        const view = viewportSize();
        return clampGeometry({
            width: 470,
            height: Math.min(620, Math.max(300, view.height * 0.78)),
            left: (view.width - 470) / 2,
            top: (view.height - Math.min(620, Math.max(300, view.height * 0.78))) / 2,
        });
    }

    function loadGeometry() {
        try {
            const storage = window.localStorage;
            const saved = storage && storage.getItem(GEOMETRY_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed && Number.isFinite(parsed.left) && Number.isFinite(parsed.top)) {
                    return clampGeometry(parsed);
                }
            }
        } catch {
            // Storage can be unavailable in embedded contexts; use defaults.
        }
        return defaultGeometry();
    }

    function saveGeometry() {
        if (!geometry) {
            return;
        }
        try {
            const storage = window.localStorage;
            if (storage) {
                storage.setItem(GEOMETRY_KEY, JSON.stringify(geometry));
            }
        } catch {
            // Ignore storage failures; the current session still keeps the size.
        }
    }

    function onLoadShiftKey(event) {
        if (!trackingLoadShift) {
            return;
        }
        if (event.type === 'keydown' && (event.key === 'Shift' || event.shiftKey)) {
            shiftHeldDuringLoad = true;
        } else if (event.type === 'keyup' && event.key === 'Shift') {
            shiftHeldDuringLoad = false;
        }
    }

    function onLoadBlur() {
        if (trackingLoadShift) {
            shiftHeldDuringLoad = false;
        }
    }

    function startLoadShiftTracking() {
        window.addEventListener('keydown', onLoadShiftKey, true);
        window.addEventListener('keyup', onLoadShiftKey, true);
        window.addEventListener('blur', onLoadBlur, true);
        api.onCleanup(() => {
            trackingLoadShift = false;
            window.removeEventListener('keydown', onLoadShiftKey, true);
            window.removeEventListener('keyup', onLoadShiftKey, true);
            window.removeEventListener('blur', onLoadBlur, true);
        });
    }

    function finishLoadShiftTracking() {
        if (!trackingLoadShift) {
            return;
        }
        trackingLoadShift = false;
        window.removeEventListener('keydown', onLoadShiftKey, true);
        window.removeEventListener('keyup', onLoadShiftKey, true);
        window.removeEventListener('blur', onLoadBlur, true);
        // Holding Shift during loading is the opt-in to auto-open the menu.
        // Without it the menu stays hidden until F8 is pressed.
        if (shiftHeldDuringLoad && !loadShiftAutoShown && window.IdleonMod === api && root) {
            loadShiftAutoShown = true;
            show();
        }
    }

    function hookAppCloseButton() {
        if ((window.top && window.top !== window) || window.__idleonCloseHooked) {
            return;
        }
        const topWindow = window.top || window;
        const topDocument = topWindow.document;
        if (!topDocument || !topDocument.addEventListener) {
            return;
        }
        window.__idleonCloseHooked = true;
        const onClick = (event) => {
            const target = event.target;
            const button = target && target.closest ? target.closest('.closeButton') : null;
            if (!button) {
                return;
            }
            // The game's frameless window ignores WM_CLOSE/Browser.close in
            // this session. Ask the launcher to close the process directly.
            try {
                if (typeof topWindow.__idleonCloseRequest === 'function') {
                    topWindow.__idleonCloseRequest();
                }
            } catch {
                // Fall back to the console marker below.
            }
            try {
                console.log('[idleon-mod] close requested');
            } catch {
                // Ignore console failures.
            }
        };
        topDocument.addEventListener('click', onClick, true);
        api.onCleanup(() => {
            topDocument.removeEventListener('click', onClick, true);
            window.__idleonCloseHooked = false;
        });
    }

    function applyGeometry() {
        if (!root || !geometry) {
            return;
        }
        root.style.transform = 'none';
        root.style.maxWidth = 'none';
        root.style.maxHeight = 'none';
        root.style.left = `${Math.round(geometry.left)}px`;
        root.style.top = `${Math.round(geometry.top)}px`;
        root.style.width = `${Math.round(geometry.width)}px`;
        root.style.height = `${Math.round(geometry.height)}px`;
    }

    function onWindowResize() {
        if (!geometry) {
            return;
        }
        geometry = clampGeometry(geometry);
        applyGeometry();
    }

    function startPointerDrag(event, mode) {
        if (!geometry || !event || event.button !== 0) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();

        const dragWindow = window;
        const startX = Number(event.clientX) || 0;
        const startY = Number(event.clientY) || 0;
        const start = { ...geometry };

        function onMove(moveEvent) {
            const dx = (Number(moveEvent.clientX) || 0) - startX;
            const dy = (Number(moveEvent.clientY) || 0) - startY;
            geometry = mode === 'resize'
                ? clampGeometry({
                    left: start.left,
                    top: start.top,
                    width: start.width + dx,
                    height: start.height + dy,
                })
                : clampGeometry({
                    left: start.left + dx,
                    top: start.top + dy,
                    width: start.width,
                    height: start.height,
                });
            applyGeometry();
        }

        function onEnd() {
            if (activePointerCleanup) {
                activePointerCleanup();
            }
            saveGeometry();
        }

        activePointerCleanup = () => {
            dragWindow.removeEventListener('mousemove', onMove, true);
            dragWindow.removeEventListener('mouseup', onEnd, true);
            activePointerCleanup = null;
        };
        dragWindow.addEventListener('mousemove', onMove, true);
        dragWindow.addEventListener('mouseup', onEnd, true);
    }

    function onKeyDown(event) {
        const key = String(event.key || '').toLowerCase();
        if (key !== HOTKEY) {
            return;
        }
        event.stopPropagation();
        event.preventDefault();
        // F8 always belongs to this menu. Close any open submenu first and
        // bring the main menu back rather than stacking a second window.
        if (typeof event.stopImmediatePropagation === 'function') {
            event.stopImmediatePropagation();
        }
        const open = typeof api.getOpenOverlays === 'function' ? api.getOpenOverlays() : [];
        if (open.length) {
            api.hideOverlays();
            if (!visible) {
                show();
            }
            return;
        }
        toggle();
    }

    function onCaptureKey(event) {
        if (!visible) {
            return;
        }
        if (event.key === 'Escape') {
            event.stopPropagation();
            event.preventDefault();
            // Esc goes back: close any open submenu/page first, and only
            // close the main menu when nothing else is open.
            const open = typeof api.getOpenOverlays === 'function' ? api.getOpenOverlays() : [];
            if (open.length) {
                api.hideOverlays();
                unmountPage();
            } else {
                hide();
            }
            return;
        }
        const key = String(event.key || '').toLowerCase();
        if (key === 'arrowdown' || key === 'arrowup') {
            event.stopPropagation();
            event.preventDefault();
            moveSelection(key === 'arrowdown' ? 1 : -1);
            return;
        }
        // Digits and Backspace pass through so the game's own text popups
        // (like the stack-size prompt) can be typed into; the mod inputs stop
        // these events themselves.
        if (/^[0-9]$/.test(String(event.key)) || event.key === 'Backspace') {
            return;
        }
        // Never let menu keystrokes start game movement, including keys typed
        // into the numeric or search inputs. Stopping propagation still allows
        // normal input editing; only game listeners are kept from seeing it.
        event.stopPropagation();
    }

    function moveSelection(direction) {
        const items = api.getMenu ? api.getMenu() : [];
        const allGroups = usedGroupNames(items);
        if (!allGroups.length) {
            return;
        }
        const index = allGroups.indexOf(selectedGroup);
        const next = Math.max(0, Math.min(allGroups.length - 1, index + direction));
        if (next === index) {
            return;
        }
        selectedGroup = allGroups[next];
        storeSelection(selectedGroup);
        searchText = '';
        if (searchInput) {
            searchInput.value = '';
        }
        lastRenderKey = null;
        render();
    }

    function declaredWorld(item) {
        const raw = item && (item.worlds !== undefined ? item.worlds : item.world);
        const values = Array.isArray(raw) ? raw : [raw];
        for (const value of values) {
            // Nested group paths such as "Global/Obols" are used as-is.
            if (value != null && String(value).includes('/')) {
                return String(value)
                    .split('/')
                    .map((part) => part.trim())
                    .filter(Boolean)
                    .join('/');
            }
            const world = api.normalizeWorld ? api.normalizeWorld(value) : null;
            if (world && world !== 'all') {
                return world;
            }
        }
        return 'Global';
    }

    function worldSortKey(group) {
        if (group === 'Global') {
            return 0;
        }
        const match = /^W(\d+)$/.exec(group);
        return match ? 100 + Number(match[1]) : 999;
    }

    function groupSegments(group) {
        return String(group || '').split('/').filter(Boolean);
    }

    function compareGroups(a, b) {
        const order = (menuLayout && menuLayout.groupOrder) || [];
        const segmentsA = groupSegments(a);
        const segmentsB = groupSegments(b);
        const count = Math.min(segmentsA.length, segmentsB.length);
        for (let depth = 0; depth < count; depth += 1) {
            const pathA = segmentsA.slice(0, depth + 1).join('/');
            const pathB = segmentsB.slice(0, depth + 1).join('/');
            if (pathA === pathB) {
                continue;
            }
            const indexA = order.indexOf(pathA);
            const indexB = order.indexOf(pathB);
            if (indexA >= 0 || indexB >= 0) {
                if (indexA < 0) {
                    return 1;
                }
                if (indexB < 0) {
                    return -1;
                }
                return indexA - indexB;
            }
            const keyA = worldSortKey(pathA);
            const keyB = worldSortKey(pathB);
            if (keyA !== keyB) {
                return keyA - keyB;
            }
            return pathA.localeCompare(pathB);
        }
        return segmentsA.length - segmentsB.length;
    }

    // Global settings are shown in a deliberate order so related entries sit
    // together (windows, then item actions, guild, Gem Shop family, general
    // cheats). Anything not listed falls back to alphabetical order.
    const GLOBAL_ITEM_ORDER = [
        'Teleport',
        'Give Item',
        'Quest Log',
        'Skill / Class Levels',
        'Inventory Editor',
        'Death Note HUD',
        'Double Money',
        'Give Statues',
        'Statue Amount',
        'Slab: Next Missing Item',
        'Easy Guild Tasks',
        'Guild Point Multiplier',
        'Guild Point Multiplier Value',
        'Free Gem Shop',
        'Limited Specials 99 Stock',
        'Mystery Stone Stat',
        '100% Upgrade Stone Success',
        '6* Cardifier Universal Upgrade',
        'Free Candy',
        'Free Candy Hours',
        'Free Crafting',
        'Free Shops',
        'Easy Kills',
        'Guaranteed Observations',
        'Crystal Mobs 100% Spawn',
        'Free Arcade Gold Ball Shop',
    ];
    const GLOBAL_ITEM_RANK = new Map(GLOBAL_ITEM_ORDER.map((name, index) => [name, index]));

    function compareGlobalItems(a, b) {
        const rankA = GLOBAL_ITEM_RANK.has(a.name) ? GLOBAL_ITEM_RANK.get(a.name) : GLOBAL_ITEM_ORDER.length;
        const rankB = GLOBAL_ITEM_RANK.has(b.name) ? GLOBAL_ITEM_RANK.get(b.name) : GLOBAL_ITEM_ORDER.length;
        return rankA - rankB || a.name.localeCompare(b.name);
    }

    function loadMenuLayout() {
        const empty = { groups: {}, order: {}, groupOrder: [] };
        try {
            const storage = window.localStorage;
            const raw = storage && storage.getItem(LAYOUT_KEY);
            if (!raw) {
                return empty;
            }
            const parsed = JSON.parse(raw);
            return {
                groups: parsed && typeof parsed.groups === 'object' && parsed.groups ? parsed.groups : {},
                order: parsed && typeof parsed.order === 'object' && parsed.order ? parsed.order : {},
                groupOrder: parsed && Array.isArray(parsed.groupOrder) ? parsed.groupOrder : [],
            };
        } catch {
            return empty;
        }
    }

    function saveMenuLayout() {
        try {
            const storage = window.localStorage;
            if (storage) {
                storage.setItem(LAYOUT_KEY, JSON.stringify(menuLayout));
            }
        } catch {
            // Ignore storage failures; the layout still applies this session.
        }
    }

    function effectiveGroup(item) {
        const override = item && menuLayout.groups[item.name];
        return override || declaredWorld(item);
    }

    function compareGroupItems(group, a, b) {
        const order = menuLayout.order[group];
        if (Array.isArray(order)) {
            const indexA = order.indexOf(a.name);
            const indexB = order.indexOf(b.name);
            if (indexA >= 0 || indexB >= 0) {
                if (indexA < 0) {
                    return 1;
                }
                if (indexB < 0) {
                    return -1;
                }
                return indexA - indexB;
            }
        }
        return group === 'Global' ? compareGlobalItems(a, b) : a.name.localeCompare(b.name);
    }

    function sortedGroupItems(group, items) {
        return items.slice().sort((a, b) => compareGroupItems(group, a, b));
    }

    function materializeGroupOrder(group, groups) {
        const list = sortedGroupItems(group, groups.get(group) || []).map((item) => item.name);
        menuLayout.order[group] = list;
        return list;
    }

    function collectGroups(items) {
        const groups = new Map();
        for (const item of items) {
            const itemGroup = effectiveGroup(item);
            if (!groups.has(itemGroup)) {
                groups.set(itemGroup, []);
            }
            groups.get(itemGroup).push(item);
        }
        return groups;
    }

    function moveItemTo(name, targetGroup, beforeIndex) {
        const items = api.getMenu ? api.getMenu() : [];
        const entry = items.find((item) => item.name === name);
        if (!entry) {
            return;
        }
        const groups = collectGroups(items);
        const sourceGroup = effectiveGroup(entry);
        const sourceList = materializeGroupOrder(sourceGroup, groups);
        const sourceIndex = sourceList.indexOf(name);
        if (sourceIndex < 0) {
            return;
        }
        sourceList.splice(sourceIndex, 1);
        menuLayout.order[sourceGroup] = sourceList;
        const targetList = sourceGroup === targetGroup ? sourceList : materializeGroupOrder(targetGroup, groups);
        let index = beforeIndex == null || beforeIndex < 0 ? targetList.length : beforeIndex;
        if (sourceGroup === targetGroup && sourceIndex < index) {
            index -= 1;
        }
        index = Math.max(0, Math.min(index, targetList.length));
        targetList.splice(index, 0, name);
        menuLayout.order[targetGroup] = targetList;
        menuLayout.groups[name] = targetGroup;
        ensureGroupOrdered(targetGroup);
        saveMenuLayout();
        lastRenderKey = null;
        render();
        renderLayoutEditor();
    }


    function worldLabel(group) {
        if (group === 'Global') {
            return 'GLOBAL';
        }
        const match = /^W(\d+)$/.exec(group);
        if (!match) {
            return String(group).toUpperCase();
        }
        const current = api.getCurrentWorld ? api.getCurrentWorld() : null;
        return `WORLD ${match[1]}${current === group ? '  (current)' : ''}`;
    }

    function groupLabel(group) {
        const segments = groupSegments(group);
        if (segments.length <= 1) {
            return worldLabel(group);
        }
        return segments[segments.length - 1];
    }

    function toggleFeatureFor(item) {
        const features = api.features || [];
        return features.find((feature) => feature.name === item.name && typeof feature.active === 'function') || null;
    }

    function isChecked(feature) {
        if (!feature) {
            return false;
        }
        try {
            return !!feature.active(api);
        } catch {
            return false;
        }
    }

    function matchesSearch(item, group) {
        if (!searchText) {
            return true;
        }
        const haystack = [item.name, item.description, worldLabel(group), group]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
        return haystack.includes(searchText);
    }

    function makeTickbox(checked) {
        const box = document.createElement('span');
        box.textContent = checked ? '☑' : '☐';
        Object.assign(box.style, {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '18px',
            height: '18px',
            flexShrink: '0',
            marginRight: '2px',
            color: checked ? '#07130f' : '#8a98b8',
            background: checked ? 'linear-gradient(135deg, #7dffb0, #35c47c)' : 'rgba(20, 30, 50, 0.9)',
            border: checked ? '1px solid #7dffb0' : '1px solid rgba(140, 180, 255, 0.35)',
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: 'bold',
            lineHeight: '1',
        });
        return box;
    }

    function makeActionIcon(numberControl) {
        const icon = document.createElement('span');
        icon.textContent = numberControl ? '#' : '›';
        Object.assign(icon.style, {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '18px',
            height: '18px',
            flexShrink: '0',
            marginRight: '2px',
            color: '#8ab4ff',
            background: 'rgba(70, 110, 190, 0.18)',
            border: '1px solid rgba(140, 180, 255, 0.28)',
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: 'bold',
            lineHeight: '1',
        });
        return icon;
    }

    function makeBadge(text, checked) {
        const badge = document.createElement('span');
        badge.textContent = text;
        Object.assign(badge.style, {
            flexShrink: '0',
            padding: '2px 7px',
            color: checked ? '#7dffb0' : '#8a98b8',
            background: checked ? 'rgba(60, 220, 140, 0.12)' : 'rgba(140, 160, 200, 0.08)',
            border: `1px solid ${checked ? 'rgba(125, 255, 176, 0.35)' : 'rgba(140, 180, 255, 0.18)'}`,
            borderRadius: '999px',
            fontSize: '9px',
            fontWeight: 'bold',
            letterSpacing: '0.7px',
        });
        return badge;
    }

    function makeRow(item, feature, checked, index) {
        const numberControl = item.control === 'number' && typeof item.setValue === 'function';
        const selectControl = item.control === 'select' && Array.isArray(item.options) && typeof item.setValue === 'function';
        const row = document.createElement('div');
        // Tiles fade out with the background darkness so 100% is solid black.
        const darkFactor = 1 - darkness / 100;
        const baseBackground = checked
            ? hexToRgba(currentTheme().accent, 0.35 * darkFactor)
            : `rgba(70, 110, 190, ${0.1 * darkFactor})`;
        Object.assign(row.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            minHeight: '76px',
            margin: '3px 8px',
            padding: '7px 10px',
            background: baseBackground,
            border: `1px solid ${checked ? hexToRgba(currentTheme().accent, 0.9 * darkFactor) : `rgba(140, 180, 255, ${0.18 * darkFactor})`}`,
            boxShadow: checked ? `inset 0 0 14px ${hexToRgba(currentTheme().accent, 0.4 * darkFactor)}` : 'none',
            borderRadius: '6px',
            cursor: numberControl || selectControl ? 'default' : 'pointer',
        });

        if (!feature) {
            row.appendChild(makeActionIcon(numberControl || selectControl));
        }

        const content = document.createElement('div');
        Object.assign(content.style, { flex: '1', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '4px' });

        const titleRow = document.createElement('div');
        Object.assign(titleRow.style, { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', minWidth: '0' });

        const title = document.createElement('div');
        title.textContent = displayName(item.name);
        title.title = item.name;
        Object.assign(title.style, {
            flex: '1',
            minWidth: '0',
            textAlign: 'center',
            color: checked ? currentTheme().accent : textColour || '#e4ebff',
            fontWeight: 'bold',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
        });

        titleRow.appendChild(title);
        content.appendChild(titleRow);
        row.appendChild(content);

        if (selectControl) {
            const select = document.createElement('select');
            const initial = typeof item.getValue === 'function' ? item.getValue() : '';
            for (const choice of item.options) {
                const option = document.createElement('option');
                option.value = String(choice.value);
                option.textContent = String(choice.label);
                option.selected = option.value === String(initial);
                select.appendChild(option);
            }
            Object.assign(select.style, {
                width: '100%',
                boxSizing: 'border-box',
                flexShrink: '0',
                background: 'rgba(20, 30, 50, 0.9)',
                color: '#dfe8ff',
                border: '1px solid rgba(140, 180, 255, 0.35)',
                borderRadius: '5px',
                font: 'inherit',
                padding: '3px 5px',
            });
            stopInputEvents(select);
            select.addEventListener('change', () => {
                const value = select.value;
                item.setValue(value);
                api.log(`${item.name}: ${item.format ? item.format(value) : value}`);
            });
            content.appendChild(select);
        } else if (numberControl) {
            const input = document.createElement('input');
            input.type = 'number';
            if (item.min !== undefined) input.min = String(item.min);
            if (item.max !== undefined) input.max = String(item.max);
            if (item.step !== undefined) input.step = String(item.step);
            const initial = typeof item.getValue === 'function' ? item.getValue() : 1;
            input.value = String(initial);
            Object.assign(input.style, {
                width: '100%',
                boxSizing: 'border-box',
                flexShrink: '0',
                background: 'rgba(20, 30, 50, 0.9)',
                color: '#dfe8ff',
                border: '1px solid rgba(140, 180, 255, 0.35)',
                borderRadius: '5px',
                font: 'inherit',
                padding: '3px 6px',
                textAlign: 'right',
            });
            stopInputEvents(input);
            input.addEventListener('change', () => {
                let value = Number(input.value);
                if (!Number.isFinite(value)) {
                    value = Number(initial) || 1;
                }
                if (item.min !== undefined) {
                    value = Math.max(Number(item.min), value);
                }
                if (item.max !== undefined) {
                    value = Math.min(Number(item.max), value);
                }
                item.setValue(value);
                input.value = String(value);
                api.log(`${item.name}: ${item.format ? item.format(value) : value}`);
            });
            content.appendChild(input);
            row.style.cursor = 'pointer';
            row.addEventListener('mouseenter', () => {
                row.style.background = 'rgba(105, 150, 255, 0.18)';
            });
            row.addEventListener('mouseleave', () => {
                row.style.background = baseBackground;
            });
            row.addEventListener('click', (event) => {
                if (event.target === input) {
                    return;
                }
                event.stopPropagation();
                event.preventDefault();
                api.runMenuItem(item.name);
                render();
            });
        } else {
            row.addEventListener('mouseenter', () => {
                row.style.background = 'rgba(105, 150, 255, 0.18)';
            });
            row.addEventListener('mouseleave', () => {
                row.style.background = baseBackground;
            });
            row.addEventListener('click', (event) => {
                event.stopPropagation();
                event.preventDefault();
                if (!feature) {
                    if (PAGE_ROOTS[item.name]) {
                        openPage(item);
                    } else {
                        if (!item.keepOpen) {
                            hide();
                        }
                        api.runMenuItem(item.name);
                    }
                    return;
                }
                api.runMenuItem(item.name);
                render();
            });
        }

        const boundKey = keybinds[item.name];
        if (boundKey) {
            const badge = makeBadge(keyLabel(boundKey), true);
            badge.title = 'Bound key - press it anywhere to run this setting';
            row.appendChild(badge);
        }
        if (favouriteItems.includes(item.name)) {
            const favourite = document.createElement('span');
            favourite.textContent = '★';
            Object.assign(favourite.style, { flexShrink: '0', color: '#ffd39b', fontSize: '10px' });
            favourite.title = 'Favourite - Shift+Right-click to remove';
            row.appendChild(favourite);
        }
        row.addEventListener('contextmenu', (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (event.shiftKey) {
                toggleFavouriteItem(item.name);
                return;
            }
            startKeyCapture(item.name);
        });
        return row;
    }

    function renderKey(items, current) {
        const rows = items.map((item) => {
            const feature = toggleFeatureFor(item);
            let value = null;
            try {
                value = typeof item.getValue === 'function' ? item.getValue() : null;
            } catch {
                value = null;
            }
            return [
                item.name,
                item.control || '',
                item.worlds !== undefined ? item.worlds : item.world !== undefined ? item.world : null,
                feature ? isChecked(feature) : null,
                value,
                keybinds[item.name] || '',
            ];
        });
        return JSON.stringify([searchText, current, selectedGroup, favouriteItems, rows]);
    }

    function render() {
        if (!list || !nav) {
            return;
        }
        const items = api.getMenu ? api.getMenu() : [];
        const current = api.getCurrentWorld ? api.getCurrentWorld() : null;
        const searching = !!searchText;
        const groups = new Map();
        for (const item of items) {
            const group = effectiveGroup(item);
            if (!matchesSearch(item, group)) {
                continue;
            }
            if (!groups.has(group)) {
                groups.set(group, []);
            }
            groups.get(group).push(item);
        }
        const allGroups = usedGroupNames(items);
        if (!selectedGroup || (!allGroups.includes(selectedGroup) && selectedGroup !== FAVOURITES_GROUP)) {
            selectedGroup = allGroups.includes(current) ? current : allGroups[0] || 'Global';
        }

        // Refresh at most when something actually changed.
        const key = renderKey(items, current);
        if (key === lastRenderKey) {
            return;
        }
        lastRenderKey = key;

        // Left sidebar: pinned entries first, then every category in order.
        const navScroll = Number(nav.scrollTop) || 0;
        nav.textContent = '';
        const addNavEntry = (group, depth) => {
            const selected = !searching && group === selectedGroup;
            const entry = document.createElement('div');
            entry.textContent = groupLabel(group);
            Object.assign(entry.style, {
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: `6px 6px 6px ${10 + 12 * depth}px`,
                cursor: 'pointer',
                fontSize: '10px',
                fontWeight: selected ? 'bold' : 'normal',
                color: selected ? currentTheme().accent : group === current ? currentTheme().accent : textColour || '#9fb0d0',
                background: selected ? currentTheme().accentBg : 'transparent',
                borderLeft: `2px solid ${selected ? currentTheme().accent : 'transparent'}`,
                userSelect: 'none',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
            });
            const pinned = pinnedGroups.includes(group);
            const star = document.createElement('span');
            star.textContent = pinned ? '★' : '☆';
            Object.assign(star.style, { flexShrink: '0', marginLeft: 'auto', color: pinned ? '#ffd39b' : '#5f729a', padding: '0 2px' });
            star.title = pinned ? 'Unpin category' : 'Pin category to the top';
            star.addEventListener('mousedown', (event) => event.stopPropagation());
            star.addEventListener('click', (event) => {
                event.stopPropagation();
                event.preventDefault();
                pinnedGroups = pinned ? pinnedGroups.filter((name) => name !== group) : [...pinnedGroups, group];
                storePinned();
                lastRenderKey = null;
                render();
            });
            const hasChildren = allGroups.some((other) => other.startsWith(group + '/'));
            if (hasChildren) {
                const collapsed = navCollapsedGroups.has(group);
                const marker = document.createElement('span');
                marker.textContent = collapsed ? '▸' : '▾';
                Object.assign(marker.style, { flexShrink: '0', color: '#8aa9ee', padding: '0 2px' });
                marker.title = collapsed ? 'Expand this category' : 'Minimize this category';
                marker.addEventListener('mousedown', (event) => event.stopPropagation());
                marker.addEventListener('click', (event) => {
                    event.stopPropagation();
                    event.preventDefault();
                    toggleNavGroup(group);
                });
                entry.appendChild(marker);
            }
            entry.title = group;
            entry.addEventListener('mousedown', (event) => event.stopPropagation());
            entry.addEventListener('click', (event) => {
                event.stopPropagation();
                event.preventDefault();
                unmountPage();
                selectedGroup = group;
                storeSelection(group);
                searchText = '';
                if (searchInput) {
                    searchInput.value = '';
                }
                lastRenderKey = null;
                render();
            });
            entry.appendChild(star);
            nav.appendChild(entry);
        };
        const pinnedVisible = pinnedGroups.filter((group) => allGroups.includes(group));
        if (pinnedVisible.length) {
            const pinnedLabel = document.createElement('div');
            pinnedLabel.textContent = 'PINNED';
            Object.assign(pinnedLabel.style, { padding: '4px 8px 2px', color: '#6f7f9f', fontSize: '9px', letterSpacing: '1px' });
            nav.appendChild(pinnedLabel);
            for (const group of pinnedVisible) {
                addNavEntry(group, 0);
            }
        }
        for (const group of allGroups) {
            if (hasNavHiddenAncestor(group)) {
                continue;
            }
            addNavEntry(group, groupSegments(group).length - 1);
        }
        // Virtual "Favourites" category for settings saved with
        // Shift+Right-click.
        const favouritesEntry = document.createElement('div');
        favouritesEntry.textContent = FAVOURITES_GROUP;
        const favouritesSelected = !searching && selectedGroup === FAVOURITES_GROUP;
        Object.assign(favouritesEntry.style, {
            padding: '6px 10px',
            cursor: 'pointer',
            fontSize: '10px',
            fontWeight: favouritesSelected ? 'bold' : 'normal',
            color: favouritesSelected ? '#c9ffe1' : '#ffd39b',
            background: favouritesSelected ? currentTheme().accentBg : 'transparent',
            borderLeft: `2px solid ${favouritesSelected ? currentTheme().accent : 'transparent'}`,
            borderTop: '1px solid rgba(140, 180, 255, 0.12)',
            marginTop: '4px',
            userSelect: 'none',
        });
        favouritesEntry.title = `${favouriteItems.length} favourite setting${favouriteItems.length === 1 ? '' : 's'}`;
        favouritesEntry.addEventListener('mousedown', (event) => event.stopPropagation());
        favouritesEntry.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            unmountPage();
            selectedGroup = FAVOURITES_GROUP;
            storeSelection(selectedGroup);
            searchText = '';
            if (searchInput) {
                searchInput.value = '';
            }
            lastRenderKey = null;
            render();
        });
        nav.appendChild(favouritesEntry);
        nav.scrollTop = navScroll;

        // Right pane: settings of the selected category (or search results).
        const scrollTop = Number(list.scrollTop) || 0;
        list.textContent = '';
        let rowIndex = 0;
        if (!items.length) {
            const empty = document.createElement('div');
            empty.textContent = 'No menu items registered.';
            Object.assign(empty.style, { padding: '18px 12px', color: '#9fb0d0', textAlign: 'center', gridColumn: '1 / -1' });
            list.appendChild(empty);
            return;
        }
        if (!groups.size) {
            const empty = document.createElement('div');
            empty.textContent = `No settings match "${String(searchInput && searchInput.value ? searchInput.value : searchText)}".`;
            Object.assign(empty.style, { padding: '18px 12px', color: '#9fb0d0', textAlign: 'center', gridColumn: '1 / -1' });
            list.appendChild(empty);
            return;
        }
        const displayGroups = !searching && selectedGroup === FAVOURITES_GROUP
            ? [FAVOURITES_GROUP]
            : searching
                ? [...groups.keys()].sort(compareGroups)
                : [...groups.keys()].filter((group) => group === selectedGroup || group.startsWith(selectedGroup + '/')).sort(compareGroups);
        for (const group of displayGroups) {
            const groupItems = group === FAVOURITES_GROUP
                ? items.filter((item) => favouriteItems.includes(item.name)).sort((a, b) => a.name.localeCompare(b.name))
                : sortedGroupItems(group, groups.get(group));
            if (displayGroups.length > 1 || searching) {
                const collapsed = paneCollapsedGroups.has(group);
                const heading = document.createElement('div');
                heading.textContent = `${collapsed ? '▸' : '▾'} ${groupLabel(group)}  ·  ${groupItems.length}`;
                Object.assign(heading.style, {
                    position: 'sticky',
                    top: '0px',
                    zIndex: '1',
                    gridColumn: '1 / -1',
                    padding: '6px 12px',
                    color: themeHeading(),
                    background: 'rgba(10, 16, 29, 0.97)',
                    borderBottom: '1px solid rgba(140, 180, 255, 0.18)',
                    fontSize: '10px',
                    fontWeight: 'bold',
                    letterSpacing: '1px',
                    cursor: 'pointer',
                    userSelect: 'none',
                });
                heading.title = collapsed ? 'Click to expand' : 'Click to collapse';
                heading.addEventListener('click', (event) => {
                    event.stopPropagation();
                    if (paneCollapsedGroups.has(group)) {
                        paneCollapsedGroups.delete(group);
                    } else {
                        paneCollapsedGroups.add(group);
                    }
                    lastRenderKey = null;
                    render();
                });
                list.appendChild(heading);
                if (collapsed) {
                    continue;
                }
            }
            for (const item of groupItems) {
                const feature = toggleFeatureFor(item);
                const checked = isChecked(feature);
                list.appendChild(makeRow(item, feature, checked, rowIndex++));
            }
        }
        if (!displayGroups.length) {
            const empty = document.createElement('div');
            empty.textContent = 'Nothing here yet - pick a submenu on the left.';
            Object.assign(empty.style, { padding: '18px 12px', color: '#9fb0d0', textAlign: 'center', gridColumn: '1 / -1' });
            list.appendChild(empty);
        }
        list.scrollTop = scrollTop;
    }

    const PAGE_ROOTS = {
        'Teleport': 'idleon-mod-map-browser',
        'Give Item': 'idleon-mod-give-item',
        'Quest Log': 'idleon-mod-quest-log',
        'Skill / Class Levels': 'idleon-mod-skill-levels',
        'Inventory Editor': 'idleon-mod-inventory',
        'Buff Browser': 'idleon-mod-buffs',
        'Monster Status Control': 'idleon-mod-monster-status',
        'Achievements': 'idleon-mod-achievements',
        'Colosseum Wave Editor': 'idleon-mod-colosseum',
        'Dev Commands': 'idleon-mod-dev-commands',
        'Menu Colours': 'idleon-mod-menu-colours',
        'Companion Picker': 'idleon-mod-companions',
    };
    const PAGE_STYLE_PROPS = ['position', 'top', 'left', 'right', 'bottom', 'transform', 'width', 'height', 'maxWidth', 'maxHeight', 'margin', 'border', 'borderRadius', 'boxShadow', 'background', 'zIndex'];

    function mountPage(pageRoot) {
        if (!pageHost || !pageRoot || mountedPage === pageRoot) {
            return;
        }
        unmountPage();
        const saved = {};
        for (const prop of PAGE_STYLE_PROPS) {
            saved[prop] = pageRoot.style[prop];
        }
        Object.assign(pageRoot.style, {
            position: 'static',
            top: 'auto',
            left: 'auto',
            right: 'auto',
            bottom: 'auto',
            transform: 'none',
            width: '100%',
            height: '100%',
            maxWidth: 'none',
            maxHeight: 'none',
            margin: '0',
            border: 'none',
            borderRadius: '0',
            boxShadow: 'none',
            background: 'transparent',
            zIndex: 'auto',
        });
        mountedPage = pageRoot;
        mountedPageSaved = saved;
        mountedPageParent = pageRoot.parentNode || document.body || document.documentElement;
        pageHost.appendChild(pageRoot);
        pageHost.style.display = 'flex';
        if (list) {
            list.style.display = 'none';
        }
    }

    function unmountPage() {
        if (!mountedPage) {
            return;
        }
        const pageRoot = mountedPage;
        const saved = mountedPageSaved;
        const parent = mountedPageParent;
        mountedPage = null;
        mountedPageSaved = null;
        mountedPageParent = null;
        try {
            if (pageHost && pageHost.removeChild) {
                pageHost.removeChild(pageRoot);
            }
        } catch {
            // Already detached.
        }
        for (const prop of PAGE_STYLE_PROPS) {
            pageRoot.style[prop] = saved && saved[prop] !== undefined ? saved[prop] : '';
        }
        pageRoot.style.display = 'none';
        if (parent && parent.appendChild) {
            parent.appendChild(pageRoot);
        }
        if (pageHost) {
            pageHost.style.display = 'none';
        }
        if (list) {
            list.style.display = 'grid';
        }
    }

    function openPage(item) {
        const rootId = PAGE_ROOTS[item.name];
        api.runMenuItem(item.name);
        const pageRoot = rootId && document.getElementById ? document.getElementById(rootId) : null;
        if (pageRoot) {
            mountPage(pageRoot);
        }
    }

    function show() {
        unmountPage();
        visible = true;
        if (root) {
            root.style.display = 'flex';
            render();
            if (searchInput && searchInput.focus) {
                searchInput.focus();
            }
        }
    }

    function disableAllMods() {
        let turnedOff = 0;
        for (const item of api.getMenu ? api.getMenu() : []) {
            const feature = toggleFeatureFor(item);
            if (!feature || typeof feature.active !== 'function') {
                continue;
            }
            let active = false;
            try {
                active = !!feature.active(api);
            } catch {
                active = false;
            }
            if (!active) {
                continue;
            }
            try {
                api.runMenuItem(item.name);
                turnedOff++;
            } catch (error) {
                api.log(`${item.name} could not be turned off: ${error.message}`);
            }
        }
        lastRenderKey = null;
        render();
        api.log(`All mods turned off (${turnedOff} setting${turnedOff === 1 ? '' : 's'})`);
    }

    function swallowPointerEvents() {
        let done = false;
        const swallow = (event) => {
            event.stopPropagation();
            event.preventDefault();
            if (event.type === 'click') {
                cleanup();
            }
        };
        const cleanup = () => {
            if (done) {
                return;
            }
            done = true;
            clearTimeout(timer);
            window.removeEventListener('pointerup', swallow, true);
            window.removeEventListener('mouseup', swallow, true);
            window.removeEventListener('mousedown', swallow, true);
            window.removeEventListener('click', swallow, true);
        };
        window.addEventListener('pointerup', swallow, true);
        window.addEventListener('mouseup', swallow, true);
        window.addEventListener('mousedown', swallow, true);
        window.addEventListener('click', swallow, true);
        const timer = setTimeout(cleanup, 500);
    }

    function hideFromPointer(event) {
        if (!visible) {
            if (event) {
                event.stopPropagation();
                event.preventDefault();
            }
            return;
        }
        if (event) {
            event.stopPropagation();
            event.preventDefault();
        }
        // The menu disappears on press instead of waiting for the full
        // click cycle, so it feels immediate even when the game loop is busy.
        // Swallow the matching mouseup/click so the game does not receive a
        // stray input where the menu used to be.
        if (!event || event.type === 'pointerdown' || event.type === 'mousedown') {
            swallowPointerEvents();
        }
        hide();
    }

    function hide() {
        visible = false;
        // Keep swallowing game input briefly so the key that closed the
        // menu (Escape) cannot also open or close the game's own menus.
        inputBlockUntil = Date.now() + 300;
        pointerInsideMenu = false;
        if (root) {
            root.style.display = 'none';
        }
    }

    function toggle() {
        if (visible) {
            hide();
        } else {
            show();
        }
    }

    function build() {
        if (root) {
            return;
        }
        root = document.createElement('div');
        root.id = 'idleon-mod-menu';
        geometry = loadGeometry();
        Object.assign(root.style, {
            position: 'fixed',
            top: `${Math.round(geometry.top)}px`,
            left: `${Math.round(geometry.left)}px`,
            width: `${Math.round(geometry.width)}px`,
            height: `${Math.round(geometry.height)}px`,
            maxWidth: 'none',
            maxHeight: 'none',
            transform: 'none',
            zIndex: '2147483644',
            background: 'linear-gradient(160deg, rgba(20, 32, 55, 0.98), rgba(8, 12, 20, 0.98))',
            color: '#dfe8ff',
            font: '12px/1.5 "Segoe UI", Tahoma, sans-serif',
            border: '1px solid rgba(140, 180, 255, 0.42)',
            borderRadius: '10px',
            display: 'none',
            flexDirection: 'column',
            overflow: 'hidden',
            backdropFilter: 'blur(10px)',
            boxShadow: '0 18px 60px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        });

        const top = document.createElement('div');
        topElement = top;
        Object.assign(top.style, {
            flexShrink: '0',
            padding: '12px 14px 10px',
            background: 'linear-gradient(135deg, rgba(60, 100, 175, 0.35), rgba(12, 20, 36, 0.1))',
            borderBottom: '1px solid rgba(140, 180, 255, 0.22)',
        });

        const titleRow = document.createElement('div');
        Object.assign(titleRow.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            cursor: 'move',
            userSelect: 'none',
        });
        titleRow.addEventListener('mousedown', (event) => {
            if (event.target === close || event.target === hotkey || event.target === editorButton || event.target === allOffButton || event.target === cogButton) {
                return;
            }
            startPointerDrag(event, 'move');
        });

        const title = document.createElement('div');
        title.textContent = 'IdleOn Mod Menu';
        titleElement = title;
        Object.assign(title.style, { flex: '1', color: themeTitle(), fontSize: '15px', fontWeight: 'bold', letterSpacing: '0.4px' });

        const hotkey = document.createElement('span');
        hotkey.textContent = 'F8';
        Object.assign(hotkey.style, {
            padding: '1px 7px',
            color: '#8ab4ff',
            background: 'rgba(80, 120, 210, 0.18)',
            border: '1px solid rgba(140, 180, 255, 0.32)',
            borderRadius: '999px',
            fontSize: '10px',
            fontWeight: 'bold',
        });

        const editorButton = document.createElement('span');
        editorButton.textContent = 'E';
        editorButton.title = 'Open the Menu Layout Editor';
        Object.assign(editorButton.style, {
            width: '26px',
            height: '26px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: '0',
            color: '#cfdcff',
            background: 'rgba(255, 255, 255, 0.07)',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '5px',
            fontSize: '14px',
            fontWeight: 'bold',
            lineHeight: '1',
            cursor: 'pointer',
        });
        editorButton.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            showLayoutEditor();
        });
        stopInputEvents(editorButton);

        const close = document.createElement('span');
        close.textContent = '×';
        close.title = 'Close (Esc or F8)';
        Object.assign(close.style, {
            width: '26px',
            height: '26px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: '0',
            color: '#cfdcff',
            background: 'rgba(255, 255, 255, 0.07)',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '5px',
            fontSize: '19px',
            lineHeight: '1',
            cursor: 'pointer',
        });
        close.addEventListener('pointerdown', (event) => {
            if (event.button !== 0) {
                return;
            }
            hideFromPointer(event);
        });
        close.addEventListener('mousedown', (event) => {
            if (event.button !== 0) {
                return;
            }
            hideFromPointer(event);
        });
        close.addEventListener('click', (event) => {
            hideFromPointer(event);
        });
        stopInputEvents(close);

        const cogButton = document.createElement('span');
        cogButton.textContent = '⚙';
        cogButton.title = 'Menu Settings';
        Object.assign(cogButton.style, {
            width: '26px',
            height: '26px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: '0',
            color: '#cfdcff',
            background: 'rgba(255, 255, 255, 0.07)',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '5px',
            fontSize: '14px',
            lineHeight: '1',
            cursor: 'pointer',
        });
        cogButton.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            showColoursPage();
        });
        stopInputEvents(cogButton);

        const allOffButton = document.createElement('span');
        allOffButton.textContent = 'Off';
        allOffButton.title = 'Turn off every mod';
        Object.assign(allOffButton.style, {
            height: '26px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: '0',
            padding: '0 8px',
            color: '#ffc9c9',
            background: 'rgba(255, 90, 90, 0.12)',
            border: '1px solid rgba(255, 140, 140, 0.35)',
            borderRadius: '5px',
            fontSize: '11px',
            fontWeight: 'bold',
            lineHeight: '1',
            cursor: 'pointer',
        });
        allOffButton.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            disableAllMods();
        });
        stopInputEvents(allOffButton);

        titleRow.append(title, hotkey, allOffButton, cogButton, editorButton, close);

        const subtitle = document.createElement('div');
        subtitle.textContent = 'Every setting, grouped by world. Click a row to toggle or open it.';
        subtitleElement = subtitle;
        Object.assign(subtitle.style, { marginTop: '5px', color: '#8798ba', fontSize: '10px' });

        searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.placeholder = 'Search settings, worlds, or commands…';
        Object.assign(searchInput.style, {
            width: '100%',
            boxSizing: 'border-box',
            marginTop: '10px',
            padding: '6px 9px',
            color: '#dfe8ff',
            background: 'rgba(8, 14, 26, 0.85)',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '6px',
            font: 'inherit',
            outline: 'none',
        });
        stopInputEvents(searchInput);
        searchInput.addEventListener('input', () => {
            searchText = String(searchInput.value || '').toLowerCase().trim();
            if (list) {
                list.scrollTop = 0;
            }
            render();
        });

        top.append(titleRow, subtitle, searchInput);

        nav = document.createElement('div');
        nav.id = 'idleon-mod-menu-nav';
        Object.assign(nav.style, {
            width: `${navWidth}px`,
            flexShrink: '0',
            overflowY: 'auto',
            scrollbarWidth: 'thin',
            padding: '4px 0',
            background: 'rgba(6, 10, 18, 0.35)',
        });

        list = document.createElement('div');
        list.id = 'idleon-mod-menu-list';
        Object.assign(list.style, {
            flex: '1',
            minHeight: '0',
            overflowY: 'auto',
            scrollbarWidth: 'thin',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            alignContent: 'start',
            gap: '4px',
            padding: '6px 8px',
        });

        const divider = document.createElement('div');
        divider.id = 'idleon-mod-menu-divider';
        divider.title = 'Drag to resize the category list';
        Object.assign(divider.style, {
            width: '4px',
            flexShrink: '0',
            cursor: 'col-resize',
            background: 'rgba(140, 180, 255, 0.12)',
        });
        divider.addEventListener('mousedown', (event) => {
            if (!event || event.button !== 0) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            const startX = Number(event.clientX) || 0;
            const startWidth = navWidth;
            const onMove = (moveEvent) => {
                navWidth = Math.max(100, Math.min(320, startWidth + (Number(moveEvent.clientX) || 0) - startX));
                nav.style.width = `${navWidth}px`;
            };
            const onEnd = () => {
                window.removeEventListener('mousemove', onMove, true);
                window.removeEventListener('mouseup', onEnd, true);
                storeNavWidth();
            };
            window.addEventListener('mousemove', onMove, true);
            window.addEventListener('mouseup', onEnd, true);
        });

        const bodyRow = document.createElement('div');
        Object.assign(bodyRow.style, {
            display: 'flex',
            flex: '1',
            minHeight: '0',
        });

        pageHost = document.createElement('div');
        pageHost.id = 'idleon-mod-menu-page';
        Object.assign(pageHost.style, {
            flex: '1',
            minHeight: '0',
            minWidth: '0',
            display: 'none',
            flexDirection: 'column',
        });
        bodyRow.append(nav, divider, list, pageHost);

        const footer = document.createElement('div');
        Object.assign(footer.style, {
            flexShrink: '0',
            display: 'flex',
            gap: '12px',
            padding: '6px 14px',
            color: textColour || '#8798ba',
            background: 'rgba(8, 12, 20, 0.7)',
            borderTop: '1px solid rgba(140, 180, 255, 0.2)',
            fontSize: '10px',
        });
        footerElement = footer;
        footer.textContent = DEFAULT_FOOTER;

        const resize = document.createElement('div');
        resize.id = 'idleon-mod-menu-resize';
        resize.title = 'Drag to resize';
        Object.assign(resize.style, {
            position: 'absolute',
            right: '0px',
            bottom: '0px',
            width: '18px',
            height: '18px',
            cursor: 'nwse-resize',
            zIndex: '2',
            background: 'linear-gradient(135deg, transparent 48%, rgba(140, 180, 255, 0.55) 50%, transparent 54%, transparent 68%, rgba(140, 180, 255, 0.55) 70%, transparent 74%)',
        });
        resize.addEventListener('mousedown', (event) => startPointerDrag(event, 'resize'));

        root.append(top, bodyRow, footer, resize);
        (document.body || document.documentElement).appendChild(root);

        root.addEventListener('mouseenter', () => {
            pointerInsideMenu = true;
        });
        root.addEventListener('mouseleave', () => {
            pointerInsideMenu = false;
        });

        for (const type of ['mousedown', 'mouseup', 'click', 'wheel']) {
            root.addEventListener(type, block);
        }

        // While the menu is open, mouse input outside the mod UI must not
        // reach the game.
        const isModUiTarget = (target) => {
            let node = target;
            while (node) {
                if (node.id && String(node.id).startsWith('idleon-mod-')) {
                    return true;
                }
                node = node.parentNode;
            }
            return false;
        };
        const blockGameInput = (event) => {
            if (!visible) {
                return;
            }
            if (isModUiTarget(event.target)) {
                return;
            }
            event.stopPropagation();
            if (event.cancelable && event.preventDefault) {
                event.preventDefault();
            }
        };
        const blockedInputs = ['mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'contextmenu'];
        for (const type of blockedInputs) {
            window.addEventListener(type, blockGameInput, true);
        }
        // Keys keep being swallowed for a moment after closing so the
        // Escape that closed the menu cannot also toggle the game's menus.
        const blockGameKeys = (event) => {
            if (visible || Date.now() > inputBlockUntil) {
                return;
            }
            if (event.type === 'keyup' && event.key !== 'Escape') {
                return;
            }
            event.stopPropagation();
        };
        window.addEventListener('keydown', blockGameKeys, true);
        window.addEventListener('keyup', blockGameKeys, true);
        window.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('keydown', onCaptureKey, true);
        window.addEventListener('resize', onWindowResize);
        applyGeometry();
        applyTheme();

        api.onCleanup(() => {
            window.removeEventListener('keydown', onKeyDown, true);
            window.removeEventListener('keydown', onCaptureKey, true);
            window.removeEventListener('resize', onWindowResize);
            for (const type of blockedInputs) {
                window.removeEventListener(type, blockGameInput, true);
            }
            window.removeEventListener('keydown', blockGameKeys, true);
            window.removeEventListener('keyup', blockGameKeys, true);
            if (activePointerCleanup) {
                activePointerCleanup();
            }
            root && root.remove();
        });
    }

    // ---------------------------------------------------------------------
    // Menu layout editor: temporary dev tool for arranging the F8 menu.
    // Delete this block, its overlay registration and the 'Menu Layout
    // Editor' menu entry once the layout is final.
    let layoutRoot = null;
    let layoutList = null;
    let layoutNav = null;
    let layoutSelected = null;
    let layoutSearch = null;
    let layoutNewGroup = null;
    let layoutStatus = null;
    let layoutVisible = false;
    let draggedItemName = null;
    let draggedGroupName = null;

    function usedGroupNames(items) {
        const names = new Set();
        const addPath = (name) => {
            const segments = groupSegments(name);
            for (let depth = 1; depth <= segments.length; depth += 1) {
                names.add(segments.slice(0, depth).join('/'));
            }
        };
        for (const name of menuLayout.groupOrder || []) {
            addPath(name);
        }
        for (const name of Object.values(menuLayout.groups || {})) {
            addPath(name);
        }
        for (const item of items) {
            addPath(effectiveGroup(item));
        }
        return [...names].sort(compareGroups);
    }

    function renameGroup(oldPath, newPath) {
        const prefix = oldPath + '/';
        const rename = (name) => {
            if (name === oldPath) {
                return newPath;
            }
            if (String(name).startsWith(prefix)) {
                return newPath + '/' + String(name).slice(prefix.length);
            }
            return name;
        };
        menuLayout.groupOrder = (menuLayout.groupOrder || []).map(rename);
        for (const [item, group] of Object.entries(menuLayout.groups || {})) {
            menuLayout.groups[item] = rename(group);
        }
        const order = {};
        for (const [group, list] of Object.entries(menuLayout.order || {})) {
            order[rename(group)] = list;
        }
        menuLayout.order = order;
    }

    function addGroupPath(name) {
        const segments = groupSegments(name);
        for (let depth = 1; depth <= segments.length; depth += 1) {
            ensureGroupOrdered(segments.slice(0, depth).join('/'));
        }
    }

    function nestGroup(source, target) {
        if (!source || !target || source === target) {
            return;
        }
        if (target === source || target.startsWith(source + '/')) {
            return;
        }
        const last = groupSegments(source).pop();
        const newPath = target + '/' + last;
        if (newPath === source) {
            return;
        }
        renameGroup(source, newPath);
        addGroupPath(newPath);
        setLayoutStatus(`${source} is now inside ${target}`);
        saveMenuLayout();
        lastRenderKey = null;
        render();
        renderLayoutEditor();
    }

    function unnestGroup(group) {
        const segments = groupSegments(group);
        if (segments.length <= 1) {
            return;
        }
        const last = segments.pop();
        renameGroup(group, last);
        addGroupPath(last);
        setLayoutStatus(`${group} moved to the top level`);
        saveMenuLayout();
        lastRenderKey = null;
        render();
        renderLayoutEditor();
    }

    function ensureGroupOrdered(group) {
        if (!Array.isArray(menuLayout.groupOrder)) {
            menuLayout.groupOrder = [];
        }
        if (!menuLayout.groupOrder.includes(group)) {
            menuLayout.groupOrder.push(group);
        }
    }

    function setLayoutStatus(text) {
        if (layoutStatus) {
            layoutStatus.textContent = text;
        }
    }

    function refreshAfterLayoutChange() {
        saveMenuLayout();
        lastRenderKey = null;
        render();
        renderLayoutEditor();
    }

    function makeLayoutButton(label, title, onClick) {
        const button = document.createElement('span');
        button.textContent = label;
        button.title = title;
        Object.assign(button.style, {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1px 7px',
            color: '#9fb0d0',
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(140, 180, 255, 0.2)',
            borderRadius: '4px',
            fontSize: '10px',
            fontWeight: 'bold',
            lineHeight: '1.4',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            userSelect: 'none',
        });
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            onClick(event);
        });
        return button;
    }

    function addLayoutGroupRow(group, items) {
        const row = document.createElement('div');
        const selected = layoutSelected === group;
        const baseBackground = selected ? 'rgba(80, 220, 150, 0.12)' : 'rgba(60, 100, 175, 0.12)';
        const depth = groupSegments(group).length - 1;
        Object.assign(row.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            margin: '2px 6px',
            padding: `4px 6px 4px ${6 + 12 * depth}px`,
            borderRadius: '5px',
            borderLeft: `2px solid ${selected ? '#7dffb0' : 'transparent'}`,
            background: baseBackground,
            cursor: 'grab',
        });
        row.addEventListener('click', (event) => {
            event.stopPropagation();
            layoutSelected = group;
            renderLayoutEditor();
        });
        row.draggable = true;
        row.addEventListener('dragstart', (event) => {
            draggedGroupName = group;
            if (event.dataTransfer && event.dataTransfer.setData) {
                event.dataTransfer.setData('text/plain', group);
            }
        });
        row.addEventListener('dragend', () => {
            draggedGroupName = null;
        });
        const moveGroup = (direction, toExtreme) => {
            const items = api.getMenu ? api.getMenu() : [];
            const displayed = usedGroupNames(items);
            const index = displayed.indexOf(group);
            if (index < 0) {
                return;
            }
            // Materialize the whole visible order so a move always has a
            // neighbour to swap with (a partial groupOrder used to clamp and
            // do nothing).
            const order = displayed.slice();
            order.splice(index, 1);
            const target = toExtreme
                ? direction < 0
                    ? 0
                    : order.length
                : Math.max(0, Math.min(order.length, index + direction));
            order.splice(target, 0, group);
            menuLayout.groupOrder = order;
            refreshAfterLayoutChange();
        };
        const name = document.createElement('span');
        name.textContent = group;
        Object.assign(name.style, { flex: '1', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 'bold', color: '#a9c8ff' });
        const count = document.createElement('span');
        const total = items.filter((item) => effectiveGroup(item) === group).length;
        count.textContent = `${total} setting${total === 1 ? '' : 's'}`;
        Object.assign(count.style, { flexShrink: '0', color: '#7688ad', fontSize: '9px' });
        row.append(
            makeLayoutButton('▲', 'Move submenu up (Shift: to top)', (event) => moveGroup(-1, !!(event && event.shiftKey))),
            makeLayoutButton('▼', 'Move submenu down (Shift: to bottom)', (event) => moveGroup(1, !!(event && event.shiftKey))),
            makeLayoutButton(pinnedGroups.includes(group) ? '★' : '☆', pinnedGroups.includes(group) ? 'Unpin this submenu' : 'Pin this submenu to the top of the sidebar', () => {
                pinnedGroups = pinnedGroups.includes(group)
                    ? pinnedGroups.filter((entry) => entry !== group)
                    : [...pinnedGroups, group];
                storePinned();
                lastRenderKey = null;
                render();
                renderLayoutEditor();
            }),
            name,
            count,
        );
        row.addEventListener('dragover', (event) => {
            event.preventDefault();
            row.style.background = draggedGroupName ? 'rgba(255, 200, 105, 0.3)' : 'rgba(105, 150, 255, 0.28)';
        });
        row.addEventListener('dragleave', () => {
            row.style.background = baseBackground;
        });
        row.addEventListener('drop', (event) => {
            event.preventDefault();
            event.stopPropagation();
            row.style.background = baseBackground;
            if (draggedGroupName) {
                nestGroup(draggedGroupName, group);
            } else if (draggedItemName) {
                moveItemTo(draggedItemName, group, null);
            }
        });
        layoutNav.appendChild(row);
    }

    function addLayoutItemRow(item, group, displayIndex) {
        const row = document.createElement('div');
        Object.assign(row.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            margin: '3px 8px',
            padding: '5px 10px',
            background: 'rgba(70, 110, 190, 0.1)',
            border: '1px solid rgba(140, 180, 255, 0.18)',
            borderRadius: '6px',
            borderTop: '2px solid transparent',
            whiteSpace: 'nowrap',
            cursor: 'grab',
        });
        row.draggable = true;
        const name = document.createElement('span');
        name.textContent = item.name;
        name.title = item.name;
        Object.assign(name.style, { flex: '1', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis' });
        const hint = document.createElement('span');
        hint.textContent = 'drag';
        Object.assign(hint.style, { flexShrink: '0', color: '#5f729a', fontSize: '9px' });
        row.append(name, hint);
        row.addEventListener('dragstart', (event) => {
            draggedItemName = item.name;
            if (event.dataTransfer && event.dataTransfer.setData) {
                event.dataTransfer.setData('text/plain', item.name);
            }
        });
        row.addEventListener('dragend', () => {
            draggedItemName = null;
        });
        row.addEventListener('dragover', (event) => {
            event.preventDefault();
            row.style.borderTop = '2px solid #7dffb0';
        });
        row.addEventListener('dragleave', () => {
            row.style.borderTop = '2px solid transparent';
        });
        row.addEventListener('drop', (event) => {
            event.preventDefault();
            event.stopPropagation();
            row.style.borderTop = '2px solid transparent';
            if (draggedItemName && draggedItemName !== item.name) {
                moveItemTo(draggedItemName, group, displayIndex);
            }
        });
        layoutList.appendChild(row);
    }

    function renderLayoutEditor() {
        if (!layoutList || !layoutNav) {
            return;
        }
        const items = api.getMenu ? api.getMenu() : [];
        const filter = String(layoutSearch && layoutSearch.value ? layoutSearch.value : '').toLowerCase().replace(/[\s_]+/g, '');
        const groups = usedGroupNames(items);
        if (!layoutSelected || !groups.includes(layoutSelected)) {
            layoutSelected = groups[0] || null;
        }

        // Left: the submenu tree.
        const navScroll = Number(layoutNav.scrollTop) || 0;
        layoutNav.textContent = '';
        const rootDrop = document.createElement('div');
        rootDrop.textContent = 'Top level (drop a submenu here)';
        Object.assign(rootDrop.style, {
            margin: '4px 6px',
            padding: '5px 6px',
            color: '#5f729a',
            fontSize: '9px',
            border: '1px dashed rgba(140, 180, 255, 0.2)',
            borderRadius: '5px',
        });
        rootDrop.addEventListener('dragover', (event) => {
            if (draggedGroupName) {
                event.preventDefault();
                rootDrop.style.color = '#ffd39b';
            }
        });
        rootDrop.addEventListener('dragleave', () => {
            rootDrop.style.color = '#5f729a';
        });
        rootDrop.addEventListener('drop', (event) => {
            event.preventDefault();
            rootDrop.style.color = '#5f729a';
            if (draggedGroupName) {
                unnestGroup(draggedGroupName);
            }
        });
        layoutNav.appendChild(rootDrop);
        for (const group of groups) {
            addLayoutGroupRow(group, items);
        }
        layoutNav.scrollTop = navScroll;

        // Right: the settings of the selected submenu.
        const scrollTop = Number(layoutList.scrollTop) || 0;
        layoutList.textContent = '';
        const groupItems = layoutSelected
            ? sortedGroupItems(layoutSelected, items.filter((item) => effectiveGroup(item) === layoutSelected))
            : [];
        const visibleItems = filter
            ? groupItems.filter((item) => item.name.toLowerCase().replace(/[\s_]+/g, '').includes(filter))
            : groupItems;
        const heading = document.createElement('div');
        heading.textContent = `${layoutSelected || 'All settings'}  ·  ${visibleItems.length} setting${visibleItems.length === 1 ? '' : 's'}`;
        Object.assign(heading.style, {
            padding: '6px 12px',
            color: '#8aa9ee',
            fontSize: '10px',
            fontWeight: 'bold',
            letterSpacing: '1px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.14)',
        });
        layoutList.appendChild(heading);
        if (!layoutSelected) {
            const empty = document.createElement('div');
            empty.textContent = 'Pick a submenu on the left.';
            Object.assign(empty.style, { padding: '18px 12px', color: '#9fb0d0', textAlign: 'center' });
            layoutList.appendChild(empty);
        } else {
            for (const item of visibleItems) {
                addLayoutItemRow(item, layoutSelected, groupItems.indexOf(item));
            }
            if (!visibleItems.length) {
                const empty = document.createElement('div');
                empty.textContent = 'No settings match that filter.';
                Object.assign(empty.style, { padding: '18px 12px', color: '#9fb0d0', textAlign: 'center' });
                layoutList.appendChild(empty);
            }
        }
        layoutList.scrollTop = scrollTop;
    }
    function showLayoutEditor() {
        layoutVisible = true;
        if (!layoutRoot) {
            buildLayoutEditor();
        }
        if (layoutRoot) {
            layoutRoot.style.display = 'flex';
            renderLayoutEditor();
            mountPage(layoutRoot);
            if (layoutSearch && layoutSearch.focus) {
                layoutSearch.focus();
            }
        }
    }

    function hideLayoutEditor() {
        layoutVisible = false;
        if (layoutRoot) {
            layoutRoot.style.display = 'none';
        }
    }

    function onLayoutKey(event) {
        if (!layoutVisible) {
            return;
        }
        if (event.key === 'Escape') {
            event.stopPropagation();
            event.preventDefault();
            hideLayoutEditor();
            return;
        }
        event.stopPropagation();
    }

    function startLayoutResize(event) {
        if (!layoutRoot || !event || event.button !== 0) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        const startX = Number(event.clientX) || 0;
        const startY = Number(event.clientY) || 0;
        const rect = layoutRoot.getBoundingClientRect ? layoutRoot.getBoundingClientRect() : null;
        const startWidth = Number(rect && rect.width) || 620;
        const startHeight = Number(rect && rect.height) || 540;
        function onMove(moveEvent) {
            const width = Math.max(
                360,
                Math.min((Number(window.innerWidth) || 1280) - 16, startWidth + (Number(moveEvent.clientX) || 0) - startX),
            );
            const height = Math.max(
                260,
                Math.min((Number(window.innerHeight) || 720) - 16, startHeight + (Number(moveEvent.clientY) || 0) - startY),
            );
            layoutRoot.style.width = `${Math.round(width)}px`;
            layoutRoot.style.height = `${Math.round(height)}px`;
        }
        function onEnd() {
            window.removeEventListener('mousemove', onMove, true);
            window.removeEventListener('mouseup', onEnd, true);
        }
        window.addEventListener('mousemove', onMove, true);
        window.addEventListener('mouseup', onEnd, true);
    }

    function buildLayoutEditor() {
        if (layoutRoot || (!document.body && !document.documentElement)) {
            return;
        }
        layoutRoot = document.createElement('div');
        layoutRoot.id = 'idleon-mod-layout-editor';
        Object.assign(layoutRoot.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '620px',
            maxWidth: 'calc(100vw - 24px)',
            height: '540px',
            maxHeight: 'calc(100vh - 24px)',
            zIndex: '2147483646',
            background: 'linear-gradient(160deg, rgba(20, 32, 55, 0.98), rgba(8, 12, 20, 0.99))',
            color: '#dfe8ff',
            font: '12px/1.5 "Segoe UI", Tahoma, sans-serif',
            border: '1px solid rgba(140, 180, 255, 0.45)',
            borderRadius: '10px',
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
            padding: '10px 12px',
            background: 'linear-gradient(135deg, rgba(60, 100, 175, 0.35), rgba(12, 20, 36, 0.1))',
            borderBottom: '1px solid rgba(140, 180, 255, 0.22)',
        });
        const title = document.createElement('div');
        title.textContent = 'Menu Layout Editor';
        Object.assign(title.style, { flex: '1', color: '#a9c8ff', fontSize: '14px', fontWeight: 'bold' });
        const note = document.createElement('span');
        note.textContent = 'temporary dev tool';
        Object.assign(note.style, { color: '#8798ba', fontSize: '9px' });
        const back = makeLayoutButton('‹ Back', 'Close the editor', () => {
            hideLayoutEditor();
            unmountPage();
        });
        header.append(title, note, back);

        const controls = document.createElement('div');
        Object.assign(controls.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 12px',
            borderBottom: '1px solid rgba(140, 180, 255, 0.15)',
        });
        layoutSearch = document.createElement('input');
        layoutSearch.placeholder = 'Filter settings…';
        Object.assign(layoutSearch.style, {
            flex: '1',
            background: 'rgba(8, 14, 26, 0.85)',
            color: '#dfe8ff',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '5px',
            outline: 'none',
            font: 'inherit',
            padding: '4px 8px',
            boxSizing: 'border-box',
        });
        stopInputEvents(layoutSearch);
        layoutSearch.addEventListener('input', renderLayoutEditor);
        layoutNewGroup = document.createElement('input');
        layoutNewGroup.placeholder = 'New submenu (Parent/Child)';
        Object.assign(layoutNewGroup.style, {
            width: '150px',
            background: 'rgba(8, 14, 26, 0.85)',
            color: '#dfe8ff',
            border: '1px solid rgba(140, 180, 255, 0.3)',
            borderRadius: '5px',
            outline: 'none',
            font: 'inherit',
            padding: '4px 8px',
            boxSizing: 'border-box',
        });
        stopInputEvents(layoutNewGroup);
        const addGroup = makeLayoutButton('Add Submenu', 'Create a new submenu (use Parent/Child to nest)', () => {
            const name = String(layoutNewGroup.value || '').trim();
            if (!name) {
                return;
            }
            addGroupPath(name);
            layoutNewGroup.value = '';
            setLayoutStatus(`Created submenu ${name}`);
            refreshAfterLayoutChange();
        });
        controls.append(layoutSearch, layoutNewGroup, addGroup);

        layoutNav = document.createElement('div');
        let layoutNavWidth = 180;
        try {
            const stored = Number(window.localStorage.getItem('idleon-mod-layout-nav-width'));
            if (Number.isFinite(stored) && stored >= 100) {
                layoutNavWidth = Math.min(320, stored);
            }
        } catch {
            // Ignore storage failures.
        }
        Object.assign(layoutNav.style, {
            width: `${layoutNavWidth}px`,
            flexShrink: '0',
            overflowY: 'auto',
            scrollbarWidth: 'thin',
            background: 'rgba(6, 10, 18, 0.35)',
        });
        layoutList = document.createElement('div');
        Object.assign(layoutList.style, { flex: '1', minHeight: '0', minWidth: '0', overflowY: 'auto', scrollbarWidth: 'thin' });
        const layoutDivider = document.createElement('div');
        Object.assign(layoutDivider.style, {
            width: '4px',
            flexShrink: '0',
            cursor: 'col-resize',
            background: 'rgba(140, 180, 255, 0.12)',
        });
        layoutDivider.title = 'Drag to resize the submenu list';
        layoutDivider.addEventListener('mousedown', (event) => {
            if (!event || event.button !== 0) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            const startX = Number(event.clientX) || 0;
            const startWidth = layoutNavWidth;
            const onMove = (moveEvent) => {
                layoutNavWidth = Math.max(100, Math.min(320, startWidth + (Number(moveEvent.clientX) || 0) - startX));
                layoutNav.style.width = `${layoutNavWidth}px`;
            };
            const onEnd = () => {
                window.removeEventListener('mousemove', onMove, true);
                window.removeEventListener('mouseup', onEnd, true);
                try {
                    window.localStorage.setItem('idleon-mod-layout-nav-width', String(layoutNavWidth));
                } catch {
                    // Ignore storage failures.
                }
            };
            window.addEventListener('mousemove', onMove, true);
            window.addEventListener('mouseup', onEnd, true);
        });
        const layoutBody = document.createElement('div');
        Object.assign(layoutBody.style, { flex: '1', minHeight: '0', display: 'flex' });
        layoutBody.append(layoutNav, layoutDivider, layoutList);

        const footer = document.createElement('div');
        Object.assign(footer.style, {
            flexShrink: '0',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '6px 12px',
            borderTop: '1px solid rgba(140, 180, 255, 0.2)',
            background: 'rgba(8, 12, 20, 0.7)',
            fontSize: '10px',
        });
        layoutStatus = document.createElement('span');
        Object.assign(layoutStatus.style, { flex: '1', minWidth: '0', color: '#7dffb0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
        layoutStatus.textContent = 'Drag a setting onto another one (or a submenu) to move it. Shift+arrow jumps to the edge.';
        const reset = makeLayoutButton('Reset Layout', 'Restore the default menu order, pins and sidebar width', () => {
            menuLayout = { groups: {}, order: {}, groupOrder: [] };
            pinnedGroups = [];
            storePinned();
            selectedGroup = null;
            try {
                window.localStorage.removeItem(SELECTED_KEY);
            } catch {
                // Ignore storage failures.
            }
            navCollapsedGroups.clear();
            storeNavCollapsed();
            navWidth = 150;
            storeNavWidth();
            if (nav) {
                nav.style.width = `${navWidth}px`;
            }
            setLayoutStatus('Layout reset');
            refreshAfterLayoutChange();
        });
        footer.append(layoutStatus, reset);

        const resize = document.createElement('div');
        resize.id = 'idleon-mod-layout-resize';
        resize.title = 'Drag to resize';
        Object.assign(resize.style, {
            position: 'absolute',
            right: '0px',
            bottom: '0px',
            width: '18px',
            height: '18px',
            cursor: 'nwse-resize',
            zIndex: '2',
            background: 'linear-gradient(135deg, transparent 48%, rgba(140, 180, 255, 0.55) 50%, transparent 54%, transparent 68%, rgba(140, 180, 255, 0.55) 70%, transparent 74%)',
        });
        resize.addEventListener('mousedown', startLayoutResize);

        layoutRoot.append(header, controls, layoutBody, footer, resize);
        (document.body || document.documentElement).appendChild(layoutRoot);
        api.makeDraggable(layoutRoot, header);

        for (const type of ['mousedown', 'mouseup', 'click', 'wheel']) {
            layoutRoot.addEventListener(type, block);
        }
        window.addEventListener('keydown', onLayoutKey, true);
        api.onCleanup(() => {
            window.removeEventListener('keydown', onLayoutKey, true);
            layoutRoot && layoutRoot.remove();
            layoutRoot = null;
            layoutList = null;
        });
    }

    // ---------------------------------------------------------------------
    // Menu colour themes page.
    let coloursRoot = null;
    let coloursGrid = null;
    let coloursSwatches = null;
    let coloursTransparentButton = null;
    let coloursDarkInput = null;
    let coloursDarkLabel = null;
    let coloursVisible = false;

    function showColoursPage() {
        coloursVisible = true;
        if (!coloursRoot) {
            buildColoursPage();
        }
        if (coloursRoot) {
            coloursRoot.style.display = 'flex';
            renderColoursPage();
            mountPage(coloursRoot);
        }
    }

    function hideColoursPage() {
        coloursVisible = false;
        if (coloursRoot) {
            coloursRoot.style.display = 'none';
        }
    }

    function renderTextSwatches() {
        if (!coloursSwatches) {
            return;
        }
        coloursSwatches.textContent = '';
        for (const theme of THEMES) {
            const selected = String(textColour).toLowerCase() === String(theme.title).toLowerCase();
            const button = document.createElement('span');
            // The label itself is the sample text, drawn in that theme's colour.
            button.textContent = theme.label;
            button.title = `Use ${theme.label} text colour (${theme.title})`;
            Object.assign(button.style, {
                padding: '2px 6px',
                borderRadius: '4px',
                cursor: 'pointer',
                color: theme.title,
                background: selected ? theme.accentBg : 'rgba(20, 30, 50, 0.6)',
                border: `1px solid ${selected ? theme.accent : 'rgba(140, 180, 255, 0.22)'}`,
                fontSize: '10px',
                fontWeight: 'bold',
                flexShrink: '0',
            });
            button.addEventListener('click', (event) => {
                event.stopPropagation();
                setTextColour(theme.title);
            });
            coloursSwatches.appendChild(button);
        }
    }

    function renderColoursPage() {
        if (!coloursGrid) {
            return;
        }
        coloursGrid.textContent = '';
        for (const theme of THEMES) {
            const selected = theme.id === themeId;
            const tile = document.createElement('div');
            Object.assign(tile.style, {
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 10px',
                cursor: 'pointer',
                borderRadius: '6px',
                background: selected ? theme.accentBg : 'rgba(70, 110, 190, 0.1)',
                border: `1px solid ${selected ? theme.accent : 'rgba(140, 180, 255, 0.18)'}`,
            });
            const swatch = document.createElement('span');
            Object.assign(swatch.style, { width: '16px', height: '16px', borderRadius: '50%', background: theme.accent, flexShrink: '0' });
            const label = document.createElement('span');
            label.textContent = theme.label;
            Object.assign(label.style, { flex: '1', fontWeight: 'bold', fontSize: '10px', color: selected ? theme.accent : '#e4ebff' });
            const check = document.createElement('span');
            check.textContent = selected ? '✓' : '';
            Object.assign(check.style, { color: theme.accent, flexShrink: '0' });
            tile.append(swatch, label, check);
            tile.addEventListener('click', (event) => {
                event.stopPropagation();
                setTheme(theme.id);
            });
            coloursGrid.appendChild(tile);
        }
    }

    function buildColoursPage() {
        if (coloursRoot || (!document.body && !document.documentElement)) {
            return;
        }
        coloursRoot = document.createElement('div');
        coloursRoot.id = 'idleon-mod-menu-colours';
        Object.assign(coloursRoot.style, {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '420px',
            maxWidth: 'calc(100vw - 24px)',
            maxHeight: 'calc(100vh - 24px)',
            zIndex: '2147483646',
            background: 'linear-gradient(160deg, rgba(20, 32, 55, 0.98), rgba(8, 12, 20, 0.99))',
            color: '#dfe8ff',
            font: '12px/1.5 "Segoe UI", Tahoma, sans-serif',
            border: '1px solid rgba(140, 180, 255, 0.45)',
            borderRadius: '10px',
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
            padding: '10px 12px',
            background: 'linear-gradient(135deg, rgba(60, 100, 175, 0.35), rgba(12, 20, 36, 0.1))',
            borderBottom: '1px solid rgba(140, 180, 255, 0.22)',
        });
        const title = document.createElement('div');
        title.textContent = 'Menu Settings';
        Object.assign(title.style, { flex: '1', color: themeTitle(), fontSize: '14px', fontWeight: 'bold' });
        const back = makeLayoutButton('‹ Back', 'Back to the menu', () => api.showMainMenu());
        header.append(title, back);
        coloursGrid = document.createElement('div');
        Object.assign(coloursGrid.style, {
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
            gridAutoRows: 'min-content',
            alignContent: 'start',
            gap: '4px',
            padding: '8px',
        });
        const extras = document.createElement('div');
        Object.assign(extras.style, {
            flexShrink: '0',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            padding: '10px 12px',
            borderTop: '1px solid rgba(140, 180, 255, 0.15)',
        });

        const textRow = document.createElement('div');
        Object.assign(textRow.style, { display: 'flex', alignItems: 'center', gap: '8px' });
        const textLabel = document.createElement('span');
        textLabel.textContent = 'Text Colour';
        Object.assign(textLabel.style, { flexShrink: '0' });
        coloursSwatches = document.createElement('div');
        Object.assign(coloursSwatches.style, { flex: '1', display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center' });
        textRow.append(textLabel, coloursSwatches);

        const darkRow = document.createElement('div');
        Object.assign(darkRow.style, { display: 'flex', alignItems: 'center', gap: '8px' });
        coloursDarkLabel = document.createElement('span');
        coloursDarkLabel.textContent = `Background Darkness: ${darkness}%`;
        Object.assign(coloursDarkLabel.style, { flexShrink: '0', width: '150px' });
        coloursDarkInput = document.createElement('input');
        coloursDarkInput.type = 'range';
        coloursDarkInput.min = '0';
        coloursDarkInput.max = '100';
        coloursDarkInput.step = '1';
        coloursDarkInput.value = String(darkness);
        Object.assign(coloursDarkInput.style, { flex: '1', cursor: 'pointer' });
        coloursDarkInput.addEventListener('input', () => setDarkness(coloursDarkInput.value));
        for (const type of ['click', 'mousedown', 'mouseup', 'keydown', 'wheel', 'input', 'change']) {
            coloursDarkInput.addEventListener(type, (event) => event.stopPropagation());
        }
        darkRow.append(coloursDarkLabel, coloursDarkInput);

        extras.append(textRow, darkRow);

        renderTextSwatches();

        const coloursBody = document.createElement('div');
        Object.assign(coloursBody.style, { flex: '1', minHeight: '0', overflowY: 'auto', display: 'flex', flexDirection: 'column' });
        coloursBody.append(coloursGrid, extras);
        coloursRoot.append(header, coloursBody);
        (document.body || document.documentElement).appendChild(coloursRoot);
        api.makeDraggable(coloursRoot, header);
        for (const type of ['mousedown', 'mouseup', 'click', 'wheel']) {
            coloursRoot.addEventListener(type, block);
        }
        const onKey = (event) => {
            if (!coloursVisible) {
                return;
            }
            if (event.key === 'Escape') {
                event.stopPropagation();
                event.preventDefault();
                hideColoursPage();
                return;
            }
            event.stopPropagation();
        };
        window.addEventListener('keydown', onKey, true);
        api.onCleanup(() => {
            window.removeEventListener('keydown', onKey, true);
            coloursRoot && coloursRoot.remove();
            coloursRoot = null;
            coloursGrid = null;
        });
    }

    function buildWhenReady() {
        const finish = () => {
            build();
            if (shiftHeldDuringLoad) {
                show();
            }
            // Give keys pressed while the page was still loading a moment to
            // arrive, then stop listening. Game readiness is not required: the
            // menu is usable before the first map finishes loading.
            const timer = setTimeout(finishLoadShiftTracking, 1000);
            api.onCleanup(() => clearTimeout(timer));
        };
        if (document.body || document.documentElement) {
            finish();
            return;
        }
        const timer = setInterval(() => {
            if (document.body || document.documentElement) {
                clearInterval(timer);
                finish();
            }
        }, 50);
        api.onCleanup(() => clearInterval(timer));
    }
    hookAppCloseButton();
    startLoadShiftTracking();
    buildWhenReady();

    api.command('menureset', () => {
        menuLayout = { groups: {}, order: {}, groupOrder: [] };
        saveMenuLayout();
        lastRenderKey = null;
        render();
        api.log('Mod menu layout reset to the default order');
    }, 'reset the manual mod menu order');

    api.onTick(() => {
        // The page's own Back/Esc hides it; drop the mounted copy then.
        if (mountedPage && mountedPage.style.display === 'none') {
            unmountPage();
        }
    }, 500);

    api.registerOverlay('menu-layout', { hide: hideLayoutEditor, isVisible: () => layoutVisible });

    api.registerMainMenu({
        show,
        hide,
        isVisible: () => visible,
    });

    api.onTick(() => {
        // Rebuilding rows while the pointer is over the menu can swallow a
        // click (the pressed element is replaced before mouseup), so refresh
        // only when the pointer is elsewhere. render() also skips unchanged
        // state, so a still menu does no DOM work.
        if (visible && !pointerInsideMenu) {
            render();
        }
    }, 1000);

    api.feature({
        name: 'Mod Menu',
        setup() {
            api.log('mod menu ready: F8 to open');
        },
    });
})();
