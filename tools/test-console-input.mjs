import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { CdpClient, findGamePage, waitForCdp } from '../src/cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));

const launcher = spawn(process.execPath, [path.join(root, 'launcher.mjs')], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
launcher.stdout.on('data', (chunk) => (output += chunk.toString()));
launcher.stderr.on('data', (chunk) => (output += chunk.toString()));

const openProbe = `(() => {
    const api = window.IdleonMod;
    const box = document.getElementById('idleon-mod-console');
    const input = box && box.querySelector('input');
    if (!api || !input) return { ready: false };
    if (box.style.display === 'none') {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F9', bubbles: true, cancelable: true }));
    }
    return { ready: true, display: box.style.display };
})()`;

const focusProbe = `(() => {
    const box = document.getElementById('idleon-mod-console');
    const input = box.querySelector('input');
    const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
    input.dispatchEvent(event);
    return {
        display: box.style.display,
        focused: document.activeElement === input,
        defaultPrevented: event.defaultPrevented,
    };
})()`;

async function main() {
    const deadline = Date.now() + 180000;
    while (Date.now() < deadline && !output.includes('Patched N.js')) {
        if (launcher.exitCode !== null) break;
        await sleep(500);
    }
    await sleep(10000);

    await waitForCdp(config.cdpPort, 10000);
    const page = await findGamePage(config.cdpPort, 10000);
    const client = new CdpClient(page.webSocketDebuggerUrl);
    await client.connect();
    const contexts = new Map();
    client.on('Runtime.executionContextCreated', ({ context }) => contexts.set(context.id, context));
    await client.send('Runtime.enable');

    let gameContextId = null;
    for (const [id] of contexts) {
        const result = await client.send('Runtime.evaluate', { expression: openProbe, contextId: id, returnByValue: true });
        if (result.result?.value?.ready) {
            gameContextId = id;
            break;
        }
    }
    await sleep(300);

    let state = null;
    if (gameContextId != null) {
        const result = await client.send('Runtime.evaluate', { expression: focusProbe, contextId: gameContextId, returnByValue: true });
        state = result.result.value;
    }

    console.log('Console input state:', JSON.stringify(state, null, 2));

    if (gameContextId != null) {
        await client.send('Input.insertText', { text: 'help' });
        await sleep(300);
        const typed = await client.send('Runtime.evaluate', {
            expression: `document.getElementById('idleon-mod-console').querySelector('input').value`,
            contextId: gameContextId,
            returnByValue: true,
        });
        console.log('Value after typing:', JSON.stringify(typed.result.value));

        await client.send('Runtime.evaluate', {
            expression: `document.getElementById('idleon-mod-console').querySelector('input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`,
            contextId: gameContextId,
        });
        await sleep(300);
        const after = await client.send('Runtime.evaluate', {
            expression: `({ value: document.getElementById('idleon-mod-console').querySelector('input').value, tail: window.IdleonMod.getLog().slice(-2) })`,
            contextId: gameContextId,
            returnByValue: true,
        });
        console.log('After Enter:', JSON.stringify(after.result.value));
    }

    const checks = [
        ['console opened with F9', state?.display === 'flex'],
        ['input focused', state?.focused === true],
        ['typing not blocked', state?.defaultPrevented === false],
    ];
    let failed = false;
    console.log('\n--- Results ---');
    for (const [name, ok] of checks) {
        console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
        if (!ok) failed = true;
    }
    if (failed) process.exitCode = 1;

    await client.close();
}

try {
    await main();
} catch (error) {
    console.error('[fatal]', error.message);
    process.exitCode = 1;
} finally {
    if (launcher.exitCode === null) launcher.kill();
}
