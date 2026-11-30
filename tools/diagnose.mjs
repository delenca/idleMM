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
launcher.stdout.on('data', (chunk) => {
    output += chunk.toString();
});
launcher.stderr.on('data', (chunk) => {
    output += chunk.toString();
});

async function main() {
    const deadline = Date.now() + 180000;
    while (Date.now() < deadline && !output.includes('Patched N.js')) {
        if (launcher.exitCode !== null) break;
        await sleep(500);
    }
    console.log('Patch seen:', output.includes('Patched N.js'));
    await sleep(30000);

    await waitForCdp(config.cdpPort, 10000);
    const page = await findGamePage(config.cdpPort, 10000);
    const client = new CdpClient(page.webSocketDebuggerUrl);
    await client.connect();

    const contexts = new Map();
    client.on('Runtime.executionContextCreated', ({ context }) => contexts.set(context.id, context));
    client.on('Runtime.executionContextDestroyed', ({ executionContextId }) => contexts.delete(executionContextId));
    await client.send('Runtime.enable');
    await sleep(1000);

    const frameTree = await client.send('Page.getFrameTree');
    console.log('\nFrame tree:', JSON.stringify(frameTree.frameTree, null, 2));

    console.log('\nExecution contexts:');
    for (const [id, context] of contexts) {
        const expression = `(() => ({
            href: location.href,
            game: !!window.__idleonGame,
            mod: !!window.__idleonMod,
            features: window.__idleonMod ? window.__idleonMod.features.length : -1,
            panels: document.querySelectorAll('div').length,
        }))()`;
        const result = await client.send('Runtime.evaluate', {
            expression,
            contextId: id,
            returnByValue: true,
        });
        console.log(`  [${id}] ${context.name || context.auxData?.type || 'context'}:`, JSON.stringify(result.result.value));
        if (result.exceptionDetails) {
            console.log('    exception:', result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        }
    }

    console.log('\nLauncher log:\n', output);
    await client.close();
}

try {
    await main();
} catch (error) {
    console.error('[fatal]', error.message);
    process.exitCode = 1;
} finally {
    if (launcher.exitCode === null) {
        launcher.kill();
    }
}
