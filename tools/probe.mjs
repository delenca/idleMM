import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CdpClient, findGamePage, waitForCdp } from '../src/cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));
const expression = process.argv.slice(2).join(' ') || `(() => {
    const api = window.IdleonMod;
    const engine = api && api.getEngine();
    const scripts = engine?.behaviors?.behaviors?.map((entry) => entry?.script?._CloudLoadComplete) ?? [];
    return {
        engine: !!engine,
        sceneInitialized: engine?.sceneInitialized,
        cloudValues: scripts.slice(0, 10),
        behaviorsCount: scripts.length,
        gga: !!api?.getGGA(),
        features: api?.features ?? [],
        logTail: api?.getLog?.().slice(-12) ?? [],
    };
})()`;

await waitForCdp(config.cdpPort, 5000);
const page = await findGamePage(config.cdpPort, 10000);
const client = new CdpClient(page.webSocketDebuggerUrl);
await client.connect();

const contexts = new Map();
client.on('Runtime.executionContextCreated', ({ context }) => contexts.set(context.id, context));
await client.send('Runtime.enable');

for (const [id, context] of contexts) {
    try {
        const result = await client.send('Runtime.evaluate', {
            expression,
            contextId: id,
            returnByValue: true,
        });
        const value = result.result?.value;
        if (value && (value.game !== false || value.engine || value.features)) {
            console.log(`[${context.name || context.auxData?.type || id}]`, JSON.stringify(value, null, 2));
        }
        if (result.exceptionDetails) {
            console.log('exception:', result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        }
    } catch (error) {
        console.log('context error:', error.message);
    }
}

await client.close();
