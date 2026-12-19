(function backupFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] backup feature requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const GROUP = 'Backup';
    const MAX_DEPTH = 14;

    function toPlain(value, depth) {
        if (depth > MAX_DEPTH) {
            return null;
        }
        if (value === null || value === undefined) {
            return value === undefined ? null : value;
        }
        const type = typeof value;
        if (type === 'number') {
            return Number.isFinite(value) ? value : null;
        }
        if (type === 'string' || type === 'boolean') {
            return value;
        }
        if (type !== 'object') {
            return null;
        }
        if (Array.isArray(value)) {
            return value.map((entry) => toPlain(entry, depth + 1));
        }
        // Haxe maps/objects store their data in .h.
        if (value.h && typeof value.h === 'object') {
            const out = {};
            for (const key of Object.keys(value.h)) {
                out[key] = toPlain(value.h[key], depth + 1);
            }
            return out;
        }
        const out = {};
        for (const key of Object.keys(value)) {
            if (key.startsWith('__') || key === 'nameMap') {
                continue;
            }
            out[key] = toPlain(value[key], depth + 1);
        }
        return out;
    }

    function exportSave() {
        const engine = api.getEngine();
        const gga = api.getGGA();
        if (!engine || !gga) {
            api.log('Save backup: game is not ready');
            return;
        }
        // The real local save is the game's localStorage shared-object entry
        // (index.html:mySave). Mod settings are skipped so the backup only
        // contains game data.
        const entries = {};
        let entryCount = 0;
        try {
            const storage = window.localStorage;
            for (let index = 0; index < storage.length; index += 1) {
                const key = storage.key(index);
                if (!key || key.startsWith('idleon-mod-') || key.startsWith('idleon-free-') || key.startsWith('firebase:')) {
                    continue;
                }
                entries[key] = storage.getItem(key);
                entryCount += 1;
            }
        } catch (error) {
            api.log(`Save backup failed to read localStorage: ${error.message}`);
            return;
        }
        if (!entryCount) {
            api.log('Save backup: no local save entries found');
            return;
        }
        const savable = engine.savableAttributes && engine.savableAttributes.h;
        const names = savable
            ? Object.keys(savable).filter((name) => Number(savable[name]) !== 0 && Object.prototype.hasOwnProperty.call(gga, name))
            : [];
        const snapshot = {};
        for (const name of names) {
            try {
                snapshot[name] = toPlain(gga[name], 0);
            } catch {
                snapshot[name] = null;
            }
        }
        let json = '';
        try {
            json = JSON.stringify({ exportedAt: new Date().toISOString(), localSaveEntries: entries, attributes: snapshot });
        } catch (error) {
            api.log(`Save backup failed: ${error.message}`);
            return;
        }
        try {
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `idleon-save-backup-${Date.now()}.json`;
            (document.body || document.documentElement).appendChild(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
            api.log(`Save backup exported: ${Math.round(json.length / 1024)} KB, ${entryCount} local save entries`);
        } catch (error) {
            api.log(`Save backup download failed: ${error.message}`);
        }
    }

    api.command('exportsave', exportSave, 'export the local save as a JSON backup', { world: GROUP });
    api.command('backupsave', exportSave, 'export the local save as a JSON backup', { world: GROUP });
    api.menu('Export Save Backup', exportSave, 'download the local save as a JSON file', { world: GROUP });
    api.feature({
        name: 'Backup',
        world: GROUP,
        setup() {
            api.log('Backup ready: F8 menu > Backup > Export Save Backup');
        },
    });
})();
