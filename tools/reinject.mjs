import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CdpClient, findGamePage, waitForCdp } from '../src/cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));
const source = config.bundle
    .map((relativePath) => {
        const filePath = path.join(root, relativePath);
        return `/* ===== ${relativePath} ===== */\n${fs.readFileSync(filePath, 'utf8')}`;
    })
    .join('\n') + '\n';

await waitForCdp(config.cdpPort, 5000);
const page = await findGamePage(config.cdpPort, 10000);
const client = new CdpClient(page.webSocketDebuggerUrl);
await client.connect();

const contexts = new Map();
client.on('Runtime.executionContextCreated', ({ context }) => contexts.set(context.id, context));
await client.send('Runtime.enable');
await new Promise((resolve) => setTimeout(resolve, 200));

let target = null;
for (const [id] of contexts) {
    try {
        const probe = await client.send('Runtime.evaluate', {
            expression: '!!(window.IdleonMod && window.__idleonGame && window.IdleonMod.getGGA && window.IdleonMod.getGGA())',
            contextId: id,
            returnByValue: true,
        });
        if (probe.result?.value === true) {
            target = id;
            break;
        }
    } catch {
        // Contexts can disappear while the page is loading.
    }
}

if (target === null) {
    throw new Error('no active game context found');
}

const result = await client.send('Runtime.evaluate', {
    expression: source,
    contextId: target,
    awaitPromise: true,
    allowUnsafeEvalBlockedByCSP: true,
});
if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || 'injection failed');
}
console.log('Reinjected the current mod bundle into the active game context.');
await client.close();
