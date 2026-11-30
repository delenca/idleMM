(function installIdleonModRuntime() {
    'use strict';

    const KEY = '__idleonMod';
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
    }

    function menu(name, handler, description = '', options = {}) {
        menuItems.set(String(name), {
            name: String(name),
            handler,
            description,
            world: options.world,
            worlds: options.worlds,
            control: options.control,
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
        try {
            await entry.handler(api);
        } catch (error) {
            log(`Menu item ${name} failed: ${error.message}`);
        }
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
        })
        .catch((error) => log('game never became ready:', error.message));
})();
