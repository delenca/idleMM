(function installIdleonModRuntime() {
    'use strict';

    const KEY = '__idleonMod';
    const TOGGLE_STORAGE_KEY = 'idleon-mod-enabled-toggles';
    const previous = window[KEY];
    if (previous && typeof previous.dispose === 'function') {
        previous.dispose();
    }

    const cleanups = [];
    const features = [];
    const commands = new Map();
    const menuItems = new Map();
    const logBuffer = [];
    const logListeners = new Set();
    let ready = false;
    let disposed = false;
    let lastToggleState = '';
    let lastToggleMapId = null;

    function formatArg(value) {
        if (typeof value === 'string') {
            return value;
        }
        if (value instanceof Error) {
            return value.stack || value.message;
        }
        try {
            const text = JSON.stringify(value);
            return text && text.length > 2000 ? `${text.slice(0, 2000)}...` : String(text);
        } catch {
            return String(value);
        }
    }

    function log(...args) {
        const text = args.map(formatArg).join(' ');
        logBuffer.push(text);
        if (logBuffer.length > 500) {
            logBuffer.shift();
        }
        for (const listener of [...logListeners]) {
            try {
                listener(text);
            } catch {
                // A broken listener must not break logging.
            }
        }
        console.log('[idleon-mod]', ...args);
    }

    function onLog(listener) {
        logListeners.add(listener);
        const stop = () => logListeners.delete(listener);
        cleanups.push(stop);
        return stop;
    }

    function getLog() {
        return logBuffer.slice();
    }

    function command(name, handler, description = '', options = {}) {
        commands.set(String(name).toLowerCase(), {
            handler,
            description,
            world: options.world,
            worlds: options.worlds,
        });
    }

    function getCommands() {
        return new Map([...commands].map(([name, entry]) => [name, { ...entry }]));
    }

    async function runCommand(input) {
        const raw = String(input || '').trim();
        if (!raw) {
            return;
        }
        const [name, ...args] = raw.split(/\s+/);
        const entry = commands.get(name.toLowerCase());
        if (!entry) {
            log(`Unknown command: ${name}. Type "help".`);
            return;
        }
        try {
            await entry.handler(args.join(' '), api);
        } catch (error) {
            log(`Command ${name} failed: ${error.message}`);
        }
        saveEnabledToggles();
    }

    function menu(name, handler, description = '', options = {}) {
        menuItems.set(String(name), {
            name: String(name),
            handler,
            description,
            world: options.world,
            worlds: options.worlds,
            control: options.control,
            options: options.options,
            min: options.min,
            max: options.max,
            step: options.step,
            getValue: options.getValue,
            setValue: options.setValue,
            format: options.format,
            keepOpen: !!options.keepOpen,
        });
    }

    function getMenu() {
        return Array.from(menuItems.values()).map((entry) => ({ ...entry }));
    }

    async function runMenuItem(name) {
        const entry = menuItems.get(String(name));
        if (!entry) {
            log(`Unknown menu item: ${name}`);
            return;
        }
        const toggle = isToggleMenuEntry(entry);
        const wasActive = toggle ? isMenuEntryActive(entry) : false;
        try {
            await entry.handler(api);
        } catch (error) {
            log(`Menu item ${name} failed: ${error.message}`);
        }
        if (toggle) {
            if (isMenuEntryActive(entry) || wasActive) {
                // Turned on, or the user just switched it off: manual clicks
                // are authoritative, so drop any queued auto-restore.
                clearPendingToggle(entry.name);
            } else {
                // Clicked on, but the feature needs a scene object that is not
                // ready yet. Keep the request queued so it retries later.
                queuePendingToggle(entry.name);
            }
        }
        saveEnabledToggles();
    }

    // Overlays (submenus, browser panels, the status menu) register themselves
    // so the main menu can close them instead of stacking windows on top.
    const overlays = new Map();

    function registerOverlay(name, controller = {}) {
        const key = String(name);
        overlays.set(key, {
            name: key,
            hide: typeof controller.hide === 'function' ? controller.hide : () => {},
            isVisible: typeof controller.isVisible === 'function' ? controller.isVisible : () => false,
        });
        const unregister = () => overlays.delete(key);
        cleanups.push(unregister);
        return unregister;
    }

    function isOverlayVisible(entry) {
        try {
            return !!(entry && entry.isVisible && entry.isVisible());
        } catch {
            return false;
        }
    }

    function getOpenOverlays() {
        const open = [];
        for (const [name, entry] of overlays) {
            if (isOverlayVisible(entry)) {
                open.push(name);
            }
        }
        return open;
    }

    function hideOverlays(exceptName = null) {
        const except = exceptName == null ? null : String(exceptName);
        const hidden = [];
        for (const [name, entry] of overlays) {
            if (except != null && name === except) {
                continue;
            }
            if (!isOverlayVisible(entry)) {
                continue;
            }
            try {
                entry.hide();
                hidden.push(name);
            } catch (error) {
                log(`overlay ${name} hide failed: ${error.message}`);
            }
        }
        return hidden;
    }

    // The main mod menu is not a submenu overlay, but submenus need a way to
    // return to it. The menu registers itself here so Back buttons stay
    // decoupled from the module that builds the main menu.
    let mainMenuController = null;

    function registerMainMenu(controller = {}) {
        const entry = {
            show: typeof controller.show === 'function' ? controller.show : () => {},
            hide: typeof controller.hide === 'function' ? controller.hide : () => {},
            isVisible: typeof controller.isVisible === 'function' ? controller.isVisible : () => false,
        };
        mainMenuController = entry;
        const unregister = () => {
            if (mainMenuController === entry) {
                mainMenuController = null;
            }
        };
        cleanups.push(unregister);
        return unregister;
    }

    function showMainMenu() {
        hideOverlays();
        if (!mainMenuController) {
            return false;
        }
        try {
            mainMenuController.show();
            return true;
        } catch (error) {
            log(`main menu show failed: ${error.message}`);
            return false;
        }
    }

    // Lets an overlay window be dragged by its header, the same way the main
    // menu title bar moves the menu. Works with any element that is positioned
    // with position: fixed (the overlays are centered with a transform, which
    // is replaced by explicit left/top coordinates on the first drag).
    function makeDraggable(element, handle) {
        if (!element || !handle || typeof handle.addEventListener !== 'function') {
            return () => {};
        }
        let drag = null;

        function onMouseUp() {
            drag = null;
            window.removeEventListener('mousemove', onMouseMove, true);
            window.removeEventListener('mouseup', onMouseUp, true);
        }

        function onMouseMove(event) {
            if (!drag) {
                return;
            }
            const width = Math.min(Number(element.offsetWidth) || 0, 80);
            const maxLeft = Math.max(0, (Number(window.innerWidth) || 0) - width);
            const maxTop = Math.max(0, (Number(window.innerHeight) || 0) - 40);
            const left = Math.max(0, Math.min(maxLeft, drag.left + (Number(event.clientX) || 0) - drag.startX));
            const top = Math.max(0, Math.min(maxTop, drag.top + (Number(event.clientY) || 0) - drag.startY));
            element.style.left = `${Math.round(left)}px`;
            element.style.top = `${Math.round(top)}px`;
        }

        function onMouseDown(event) {
            if (!event || event.button !== 0) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            const rect = typeof element.getBoundingClientRect === 'function'
                ? element.getBoundingClientRect()
                : { left: 0, top: 0 };
            element.style.transform = 'none';
            element.style.left = `${Math.round(Number(rect.left) || 0)}px`;
            element.style.top = `${Math.round(Number(rect.top) || 0)}px`;
            drag = {
                startX: Number(event.clientX) || 0,
                startY: Number(event.clientY) || 0,
                left: Number(rect.left) || 0,
                top: Number(rect.top) || 0,
            };
            window.addEventListener('mousemove', onMouseMove, true);
            window.addEventListener('mouseup', onMouseUp, true);
        }

        handle.addEventListener('mousedown', onMouseDown);
        const cleanup = () => {
            onMouseUp();
            handle.removeEventListener('mousedown', onMouseDown);
        };
        cleanups.push(cleanup);
        return cleanup;
    }

    // Toggle persistence: menu entries that also have a matching feature with
    // an active() probe are treated as on/off switches. Their state is saved to
    // localStorage after every command/menu action and re-applied after load.
    // Some toggles need scene objects that do not exist yet (for example the
    // anvil helper), so failed restores stay queued and retry on a backoff and
    // whenever the map changes.
    const pendingToggles = new Map();
    const toggleRetryCounts = new Map();

    function findFeatureByName(name) {
        return features.find((feature) => feature && feature.name === name) || null;
    }

    function isToggleMenuEntry(entry) {
        if (!entry || entry.control === 'number') {
            return false;
        }
        const feature = findFeatureByName(entry.name);
        return !!(feature && typeof feature.active === 'function');
    }

    function isMenuEntryActive(entry) {
        try {
            const feature = findFeatureByName(entry.name);
            return !!(feature && typeof feature.active === 'function' && feature.active(api));
        } catch {
            return false;
        }
    }

    function collectEnabledToggles() {
        const names = [];
        for (const entry of menuItems.values()) {
            if (isToggleMenuEntry(entry) && isMenuEntryActive(entry)) {
                names.push(entry.name);
            }
        }
        return names;
    }

    function desiredToggleNames() {
        const names = collectEnabledToggles();
        for (const name of pendingToggles.keys()) {
            if (!names.includes(name)) {
                names.push(name);
            }
        }
        return names.sort();
    }

    function saveEnabledToggles() {
        if (disposed) {
            return;
        }
        const text = JSON.stringify(desiredToggleNames());
        if (text === lastToggleState) {
            return;
        }
        lastToggleState = text;
        try {
            window.localStorage.setItem(TOGGLE_STORAGE_KEY, text);
        } catch {
            // localStorage may be unavailable or full; persistence is optional.
        }
    }

    function readEnabledToggles() {
        try {
            const text = window.localStorage.getItem(TOGGLE_STORAGE_KEY);
            const parsed = text ? JSON.parse(text) : [];
            return Array.isArray(parsed) ? parsed.filter((name) => typeof name === 'string') : [];
        } catch {
            return [];
        }
    }

    function clearPendingToggle(name) {
        pendingToggles.delete(name);
        toggleRetryCounts.delete(name);
    }

    function finishPendingToggle(name) {
        const entry = menuItems.get(name);
        if (entry && isMenuEntryActive(entry)) {
            clearPendingToggle(name);
            saveEnabledToggles();
        }
    }

    function queuePendingToggle(name) {
        const attempts = toggleRetryCounts.get(name) || 0;
        toggleRetryCounts.set(name, attempts + 1);
        const delay = Math.min(60000, 5000 * Math.pow(2, Math.min(attempts, 4)));
        pendingToggles.set(name, Date.now() + delay);
    }

    function runToggleHandler(name, entry) {
        try {
            const result = entry.handler(api);
            if (result && typeof result.then === 'function') {
                result.then(() => finishPendingToggle(name)).catch((error) => {
                    log(`restore toggle ${name} failed: ${error.message}`);
                });
            }
            return true;
        } catch (error) {
            log(`restore toggle ${name} failed: ${error.message}`);
            return false;
        }
    }

    function restoreEnabledToggles() {
        const saved = readEnabledToggles();
        let restored = 0;
        for (const name of saved) {
            const entry = menuItems.get(name);
            if (!entry || !isToggleMenuEntry(entry)) {
                continue;
            }
            if (isMenuEntryActive(entry)) {
                restored += 1;
                continue;
            }
            runToggleHandler(name, entry);
            if (isMenuEntryActive(entry)) {
                restored += 1;
            } else {
                pendingToggles.set(name, Date.now() + 5000);
            }
        }
        saveEnabledToggles();
        if (restored > 0) {
            log(`restored ${restored} saved toggle(s)`);
        }
        if (pendingToggles.size) {
            log(`${pendingToggles.size} saved toggle(s) waiting for their scene`);
        }
    }

    function retryPendingToggles(force = false) {
        if (!pendingToggles.size) {
            return;
        }
        const now = Date.now();
        for (const [name, dueAt] of [...pendingToggles]) {
            if (!force && now < dueAt) {
                continue;
            }
            const entry = menuItems.get(name);
            if (!entry || !isToggleMenuEntry(entry) || isMenuEntryActive(entry)) {
                clearPendingToggle(name);
                continue;
            }
            runToggleHandler(name, entry);
            if (isMenuEntryActive(entry)) {
                clearPendingToggle(name);
            } else {
                queuePendingToggle(name);
            }
        }
        saveEnabledToggles();
    }

    function tickTogglePersistence() {
        let mapId = null;
        try {
            mapId = getCurrentMapId();
        } catch {
            mapId = null;
        }
        const mapChanged = mapId !== null && mapId !== lastToggleMapId;
        if (mapId !== null) {
            lastToggleMapId = mapId;
        }
        retryPendingToggles(mapChanged);
        saveEnabledToggles();
    }

    function waitFor(predicate, { interval = 100, timeout = 180000 } = {}) {
        return new Promise((resolve, reject) => {
            const started = Date.now();
            const timer = setInterval(() => {
                if (disposed) {
                    clearInterval(timer);
                    reject(new Error('Runtime disposed'));
                    return;
                }
                let value;
                try {
                    value = predicate();
                } catch (error) {
                    clearInterval(timer);
                    reject(error);
                    return;
                }
                if (value) {
                    clearInterval(timer);
                    resolve(value);
                    return;
                }
                if (Date.now() - started > timeout) {
                    clearInterval(timer);
                    reject(new Error('Timed out waiting for game readiness'));
                }
            }, interval);
        });
    }

    function getGame() {
        return window.__idleonGame || null;
    }

    function getEngine() {
        const game = getGame();
        const holder = game && game['com.stencyl.Engine'];
        return (holder && holder.engine) || null;
    }

    // Item icons are packed inside the game assets. The game's Script helper
    // hands them out as bitmaps whose underlying source is an already decoded
    // HTMLImageElement; a small canvas copy of it can be shown in overlays.
    // Results (including misses) are cached.
    const itemIconCache = new Map();

    function getItemIconSource(itemName) {
        const name = String(itemName || '');
        if (!name) {
            return null;
        }
        if (itemIconCache.has(name)) {
            return itemIconCache.get(name);
        }
        let source = null;
        try {
            const game = getGame();
            const script = game && game['com.stencyl.behavior.Script'];
            const assets = game && game['openfl.utils.Assets'];
            if (script && typeof script.getExternalImage === 'function') {
                for (const suffix of ['_x1.png', '.png']) {
                    const assetName = `assets/data/${name}${suffix}`;
                    if (assets && typeof assets.exists === 'function' && !assets.exists(assetName)) {
                        continue;
                    }
                    const bitmap = script.getExternalImage(name + suffix);
                    const image = bitmap && bitmap.image && bitmap.image.buffer && bitmap.image.buffer.__srcImage;
                    if (image) {
                        source = image;
                        break;
                    }
                }
            }
        } catch {
            source = null;
        }
        itemIconCache.set(name, source);
        return source;
    }

    function makeItemIcon(itemName, size = 24) {
        const source = getItemIconSource(itemName);
        if (!source) {
            return null;
        }
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext && canvas.getContext('2d');
        if (!context) {
            return null;
        }
        context.imageSmoothingEnabled = false;
        context.drawImage(source, 0, 0, size, size);
        Object.assign(canvas.style, {
            width: `${size}px`,
            height: `${size}px`,
            flexShrink: '0',
            imageRendering: 'pixelated',
        });
        return canvas;
    }

    function getGGA() {
        const engine = getEngine();
        return (engine && engine.gameAttributes && engine.gameAttributes.h) || null;
    }

    const WORLD_BLOCK = 50;

    function normalizeWorld(value) {
        if (value == null) {
            return null;
        }
        const text = String(value).trim().toLowerCase();
        if (text === 'all' || text === '*' || text === 'any') {
            return 'all';
        }
        const match = /^(?:w(?:orld)?\s*)?([1-9]\d*)$/.exec(text);
        return match ? `W${Number(match[1])}` : null;
    }

    function getCurrentMapId() {
        const gga = getGGA();
        const id = Number(gga && gga.CurrentMap);
        return Number.isFinite(id) && id >= 0 ? id : null;
    }

    function getCurrentWorld() {
        const id = getCurrentMapId();
        return id == null ? null : `W${Math.floor(id / WORLD_BLOCK) + 1}`;
    }

    function declaredWorlds(entry) {
        if (!entry) {
            return [];
        }
        const raw = entry.worlds !== undefined ? entry.worlds : entry.world;
        const list = Array.isArray(raw) ? raw : [raw];
        return list.map(normalizeWorld).filter(Boolean);
    }

    function matchesWorld(entry, world = getCurrentWorld()) {
        const declared = declaredWorlds(entry);
        if (!declared.length || declared.includes('all')) {
            return true;
        }
        if (world == null) {
            return true;
        }
        const current = normalizeWorld(world);
        return current != null && declared.includes(current);
    }

    function getVisibleMenu(world = getCurrentWorld()) {
        return getMenu().filter((entry) => matchesWorld(entry, world));
    }

    function getVisibleCommands(world = getCurrentWorld()) {
        const result = new Map();
        for (const [name, entry] of commands) {
            if (matchesWorld(entry, world)) {
                result.set(name, { ...entry });
            }
        }
        return result;
    }

    function getCList() {
        const gga = getGGA();
        return (gga && gga.CustomLists && gga.CustomLists.h) || null;
    }

    function getItemDefs() {
        const gga = getGGA();
        return (gga && gga.ItemDefinitionsGET && gga.ItemDefinitionsGET.h) || null;
    }

    function getMonsterDefs() {
        const gga = getGGA();
        return (gga && gga.MonsterDefinitionsGET && gga.MonsterDefinitionsGET.h) || null;
    }

    function whenReady() {
        return waitFor(
            () => {
                const engine = getEngine();
                if (!engine || !engine.sceneInitialized) {
                    return false;
                }
                const firstBehavior = engine.behaviors && engine.behaviors.behaviors && engine.behaviors.behaviors[0];
                const script = firstBehavior && firstBehavior.script;
                return !!script && script._CloudLoadComplete === 1;
            },
            { interval: 250, timeout: 240000 }
        ).then(() => {
            ready = true;
            return getEngine();
        });
    }

    function onTick(fn, ms = 1000) {
        const id = setInterval(() => {
            try {
                fn();
            } catch (error) {
                log('tick error:', error);
            }
        }, ms);
        const stop = () => clearInterval(id);
        cleanups.push(stop);
        return stop;
    }

    function onKey(key, fn) {
        const wanted = String(key).toLowerCase();
        const handler = (event) => {
            const actual = String(event.key || '').toLowerCase();
            const code = String(event.code || '').toLowerCase();
            if (actual === wanted || code === wanted) {
                try {
                    fn(event);
                } catch (error) {
                    log('key handler error:', error);
                }
            }
        };
        window.addEventListener('keydown', handler);
        const stop = () => window.removeEventListener('keydown', handler);
        cleanups.push(stop);
        return stop;
    }

    let panelCount = 0;
    function panel({ title = 'Mod', lines = [], x = 16, y = 16, width = 260 } = {}) {
        panelCount += 1;
        const el = document.createElement('div');
        el.id = `idleon-mod-panel-${panelCount}`;
        Object.assign(el.style, {
            position: 'fixed',
            left: `${x}px`,
            top: `${y}px`,
            width: `${width}px`,
            zIndex: '2147483647',
            background: 'rgba(10, 14, 22, 0.88)',
            color: '#e8eefc',
            font: '12px/1.5 Consolas, monospace',
            padding: '8px 10px',
            border: '1px solid rgba(140, 180, 255, 0.35)',
            borderRadius: '6px',
            pointerEvents: 'none',
            whiteSpace: 'pre-wrap',
            boxShadow: '0 4px 18px rgba(0, 0, 0, 0.35)',
        });

        const header = document.createElement('div');
        header.textContent = title;
        Object.assign(header.style, { fontWeight: 'bold', color: '#8ab4ff', marginBottom: '4px' });
        const body = document.createElement('div');
        el.append(header, body);
        (document.body || document.documentElement).appendChild(el);

        const set = (next) => {
            body.textContent = Array.isArray(next) ? next.join('\n') : String(next);
        };
        set(lines);

        const destroy = () => el.remove();
        cleanups.push(destroy);

        return {
            el,
            set,
            destroy,
            show: () => {
                el.style.display = '';
            },
            hide: () => {
                el.style.display = 'none';
            },
            toggle: () => {
                el.style.display = el.style.display === 'none' ? '' : 'none';
            },
        };
    }

    function startFeature(definition) {
        try {
            if (typeof definition.setup === 'function') {
                definition.setup(api);
            }
            log('feature enabled:', definition.name || '(unnamed)');
        } catch (error) {
            log('feature failed:', definition.name || '(unnamed)', error);
        }
    }

    function feature(definition) {
        features.push(definition);
        if (ready && !disposed) {
            startFeature(definition);
        }
        return definition;
    }

    function onCleanup(fn) {
        cleanups.push(fn);
        return fn;
    }

    function dispose() {
        disposed = true;
        while (cleanups.length) {
            try {
                cleanups.pop()();
            } catch (error) {
                log('cleanup error:', error);
            }
        }
        if (window[KEY] === api) {
            delete window[KEY];
        }
        if (window.IdleonMod === api) {
            delete window.IdleonMod;
        }
        log('runtime disposed');
    }

    const api = {
        KEY,
        log,
        onLog,
        getLog,
        command,
        getCommands,
        getVisibleCommands,
        runCommand,
        menu,
        getMenu,
        getVisibleMenu,
        runMenuItem,
        registerOverlay,
        getOpenOverlays,
        hideOverlays,
        registerMainMenu,
        showMainMenu,
        makeDraggable,
        waitFor,
        getGame,
        getEngine,
        getGGA,
        getCurrentMapId,
        getCurrentWorld,
        normalizeWorld,
        matchesWorld,
        getCList,
        getItemDefs,
        getMonsterDefs,
        makeItemIcon,
        whenReady,
        onTick,
        onKey,
        panel,
        feature,
        onCleanup,
        dispose,
        get features() {
            return features.slice();
        },
    };

    window[KEY] = api;
    window.IdleonMod = api;

    whenReady()
        .then(() => {
            if (disposed) {
                return;
            }
            log('game ready; starting', features.length, 'feature(s)');
            features.forEach(startFeature);
            restoreEnabledToggles();
            onTick(tickTogglePersistence, 2000);
        })
        .catch((error) => log('game never became ready:', error.message));
})();
