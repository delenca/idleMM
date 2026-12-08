import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import {
    CdpClient,
    findGamePage,
    findGamePid,
    makeLogger,
    patchGameScript,
    sleep,
    startGame,
    waitForCdp,
} from './src/cdp.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));
const log = makeLogger(config.logLevel);
const attachOnly = process.argv.includes('--attach');

// The choice from the first-run dialog is stored outside the extracted EXE so
// it survives rebuilds. A source checkout also writes it back to config.json.
const userConfigPath = path.join(process.env.LOCALAPPDATA || os.homedir(), 'IdleOnMod', 'config.json');

function readJson(filePath) {
    try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function saveGameExePath(gamePath) {
    const sourceCheckout = fs.existsSync(path.join(root, 'package.json')) && fs.existsSync(path.join(root, 'README.md'));
    const targets = [userConfigPath];
    if (sourceCheckout) {
        targets.unshift(path.join(root, 'config.json'));
    }
    for (const target of targets) {
        try {
            fs.mkdirSync(path.dirname(target), { recursive: true });
            const existing = readJson(target);
            fs.writeFileSync(target, `${JSON.stringify({ ...existing, gameExePath: gamePath }, null, 2)}\n`);
        } catch (error) {
            log('warn', `Could not save game path to ${target}: ${error.message}`);
        }
    }
}

function promptForGameExe() {
    if (process.platform !== 'win32') {
        return null;
    }
    const script = [
        'Add-Type -AssemblyName System.Windows.Forms',
        '$dialog = New-Object System.Windows.Forms.OpenFileDialog',
        "$dialog.Title = 'Locate LegendsOfIdleon.exe'",
        "$dialog.Filter = 'Legends of Idleon (LegendsOfIdleon.exe)|LegendsOfIdleon.exe'",
        '$dialog.CheckFileExists = $true',
        'if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Write($dialog.FileName) }',
    ].join('; ');
    try {
        const value = execFileSync('powershell', ['-NoProfile', '-Sta', '-Command', script], {
            encoding: 'utf8',
            timeout: 300000,
            windowsHide: false,
        }).trim();
        return value && fs.existsSync(value) ? value : null;
    } catch (error) {
        log('warn', `Game location prompt was cancelled or failed: ${error.message}`);
        return null;
    }
}

function resolveGameExePath() {
    const steamFolder = 'Steam\\steamapps\\common\\Legends of Idleon\\LegendsOfIdleon.exe';
    const userConfig = readJson(userConfigPath);
    const candidates = [
        config.gameExePath,
        userConfig.gameExePath,
        process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], steamFolder),
        process.env.ProgramFiles && path.join(process.env.ProgramFiles, steamFolder),
        process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, steamFolder),
    ];
    const found = candidates.find((candidate) => candidate && fs.existsSync(candidate));
    if (found) {
        return found;
    }
    if (attachOnly) {
        return config.gameExePath || userConfig.gameExePath || '';
    }
    log('info', 'Game path is not configured; choose LegendsOfIdleon.exe');
    const picked = promptForGameExe();
    if (!picked) {
        throw new Error('No Legends of Idleon executable was selected');
    }
    saveGameExePath(picked);
    return picked;
}

let resolvedConfig;
try {
    resolvedConfig = { ...config, gameExePath: resolveGameExePath() };
} catch (error) {
    log('error', error.message);
    process.exit(1);
}
if (resolvedConfig.gameExePath !== config.gameExePath) {
    log('info', `Game path: ${resolvedConfig.gameExePath}`);
}

// Holding Shift while launching is the opt-in to auto-open the F8 menu. The
// key may already be down before the game page exists, so read the physical
// modifier state here and pass it into the injected bundle.
function shiftHeldAtLaunch() {
    if (process.platform !== 'win32') {
        return false;
    }
    try {
        const value = execFileSync(
            'powershell',
            [
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                'Add-Type -AssemblyName System.Windows.Forms; [int][System.Windows.Forms.Control]::ModifierKeys -band 1',
            ],
            { encoding: 'utf8', timeout: 2000, windowsHide: true }
        ).trim();
        return value === '1';
    } catch {
        return false;
    }
}

const shiftLoadPrefix = shiftHeldAtLaunch() ? 'window.__idleonLoadShift = true;\n' : '';
if (shiftLoadPrefix) {
    log('info', 'Shift held at launch: the F8 menu will open automatically');
}

// Launch.bat can run this script through the game's own Electron runtime
// (ELECTRON_RUN_AS_NODE=1) so Node does not need to be installed. The game we
// spawn next must not inherit that flag or it would start as Node as well.
delete process.env.ELECTRON_RUN_AS_NODE;

function buildBundle() {
    return (
        config.bundle
            .map((relativePath) => {
                const filePath = path.join(root, relativePath);
                return `/* ===== ${relativePath} ===== */\n${fs.readFileSync(filePath, 'utf8')}`;
            })
            .join('\n') + '\n'
    );
}

// Firebase/Firestore permission-denied noise is expected in this offline game
// session and is not a mod failure, so keep it out of the launcher log.
function isIgnorableGameNoise(text) {
    const value = String(text || '');
    return (
        /PERMISSION_DENIED/i.test(value) ||
        /permission[-_ ]denied/i.test(value) ||
        /missing or insufficient permissions/i.test(value)
    );
}

async function main() {
    const gameChild = attachOnly ? null : await startGame(resolvedConfig, log);
    if (gameChild) {
        // Closing the game should also release the hidden portable launcher
        // process instead of leaving it in the background.
        gameChild.once('exit', () => {
            log('info', 'Game closed; stopping launcher');
            process.exit(0);
        });
    }

    let closingGame = false;
    async function closeGameProcess(reason) {
        if (closingGame) {
            return;
        }
        closingGame = true;
        const pid = (gameChild && gameChild.pid) || findGamePid(config.cdpPort);
        if (!pid) {
            log('warn', 'Close requested, but the game process was not found');
            closingGame = false;
            return;
        }
        log('info', `${reason}; closing game process ${pid}`);
        try {
            execFileSync('taskkill', ['/PID', String(pid), '/F'], { stdio: 'ignore', windowsHide: true });
        } catch {
            try {
                process.kill(pid);
            } catch {
                // Already gone.
            }
        }
        await sleep(500);
        process.exit(0);
    }

    await waitForCdp(config.cdpPort, config.startTimeoutMs, log);
    const page = await findGamePage(config.cdpPort, config.pageTimeoutMs, log);
    const client = new CdpClient(page.webSocketDebuggerUrl);
    await client.connect();

    await client.send('Runtime.enable');
    try {
        await client.send('Runtime.addBinding', { name: '__idleonCloseRequest' });
        client.on('Runtime.bindingCalled', (event) => {
            if (event.name === '__idleonCloseRequest') {
                closeGameProcess('Close button pressed');
            }
        });
    } catch {
        // Older CDP builds use the console fallback below.
    }
    await client.send('Page.enable');
    await client.send('Network.enable');
    await client.send('Network.setCacheDisabled', { cacheDisabled: true });

    client.on('Fetch.requestPaused', async (event) => {
        const { requestId, request, responseStatusCode, responseHeaders, responseStatusText } = event;
        try {
            const isGameScript = String(request?.url || '').endsWith('/N.js') || String(request?.url || '').includes('N.js');
            if (!isGameScript || responseStatusCode === undefined) {
                await client.send('Fetch.continueRequest', { requestId });
                return;
            }

            const bodyResult = await client.send('Fetch.getResponseBody', { requestId });
            const original = bodyResult.base64Encoded
                ? Buffer.from(bodyResult.body, 'base64').toString('utf8')
                : bodyResult.body;
            const patched = patchGameScript(original);
            const headers = (responseHeaders || []).filter(
                ({ name }) =>
                    !['content-length', 'content-encoding', 'transfer-encoding'].includes(name.toLowerCase())
            );
            headers.push({ name: 'Content-Length', value: String(Buffer.byteLength(patched, 'utf8')) });

            await client.send('Fetch.fulfillRequest', {
                requestId,
                responseCode: responseStatusCode,
                responsePhrase: responseStatusText || undefined,
                responseHeaders: headers,
                body: Buffer.from(patched, 'utf8').toString('base64'),
            });
            log('info', 'Patched N.js: __idleonGame, Mystery stone hook, stat selection, Gem Shop 1-gem cost hook and Universal 6* Cardifier hook exposed');
        } catch (error) {
            log('error', 'N.js patch failed:', error.message);
            try {
                await client.send('Fetch.continueRequest', { requestId });
            } catch {
                // The request may already be gone.
            }
        }
    });

    await client.send('Fetch.enable', {
        patterns: [{ urlPattern: config.scriptUrlPattern, resourceType: 'Script', requestStage: 'Response' }],
    });

    client.on('Runtime.consoleAPICalled', (event) => {
        const text = event.args
            .map((argument) => argument.value ?? argument.description ?? argument.type)
            .join(' ');
        if (isIgnorableGameNoise(text)) {
            return;
        }
        if (text.includes('[idleon-mod] close requested')) {
            closeGameProcess('Close button pressed');
            return;
        }
        if (text.includes('[idleon-mod]')) {
            log('info', `game: ${text}`);
        } else if (config.logLevel === 'debug') {
            log('debug', `game: ${text}`);
        }
    });

    client.on('Runtime.exceptionThrown', (event) => {
        const details = event.exceptionDetails || {};
        const message = details.exception?.description || details.text || 'unknown';
        if (isIgnorableGameNoise(message) || isIgnorableGameNoise(details.text)) {
            return;
        }
        const location = details.url ? ` at ${details.url}:${(details.lineNumber || 0) + 1}` : '';
        log('error', `game exception${location}:`, message);
    });

    let scriptIdentifier = null;
    async function inject() {
        const source = shiftLoadPrefix + buildBundle();
        if (scriptIdentifier) {
            await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptIdentifier });
        }
        const added = await client.send('Page.addScriptToEvaluateOnNewDocument', { source });
        scriptIdentifier = added.identifier;

        const result = await client.send('Runtime.evaluate', {
            expression: source,
            awaitPromise: true,
            allowUnsafeEvalBlockedByCSP: true,
        });
        if (result.exceptionDetails) {
            log('error', 'Injection error:', result.exceptionDetails.text);
        } else {
            log('info', 'Mod bundle injected');
        }
    }

    await inject();

    if (config.reloadOnStart) {
        log('info', 'Reloading page so the patched N.js is used');
        await client.send('Page.reload', { ignoreCache: true });
    }

    if (config.hotReload) {
        const timers = new Map();
        for (const relativePath of config.bundle) {
            const filePath = path.join(root, relativePath);
            fs.watch(filePath, () => {
                clearTimeout(timers.get(relativePath));
                timers.set(
                    relativePath,
                    setTimeout(() => {
                        log('info', `File changed: ${relativePath}`);
                        inject().catch((error) => log('error', 'Reload failed:', error.message));
                    }, 200)
                );
            });
        }
        log('info', 'Hot reload enabled');
    }

    process.on('SIGINT', async () => {
        await client.close();
        process.exit(0);
    });

    log('info', 'Mod launcher running. Press Ctrl+C to stop.');
}

main().catch((error) => {
    console.error('[fatal]', error.message);
    process.exitCode = 1;
});
