import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { CdpClient, findGamePage, waitForCdp } from '../src/cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));

function formatResult(result) {
    if (result.value !== undefined) {
        return typeof result.value === 'string' ? result.value : JSON.stringify(result.value, null, 2);
    }
    if (result.description) {
        return result.description;
    }
    return `(${result.type || 'undefined'})`;
}

async function main() {
    await waitForCdp(config.cdpPort, 5000);
    const page = await findGamePage(config.cdpPort, 10000);
    const client = new CdpClient(page.webSocketDebuggerUrl);
    await client.connect();
    await client.send('Runtime.enable');
    console.log('Connected to Idleon. Type JS expressions, :help for commands, :exit to quit.');

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: 'idleon> ' });

    rl.on('line', async (line) => {
        const expression = line.trim();
        if (!expression) {
            rl.prompt();
            return;
        }
        if (expression === ':exit') {
            rl.close();
            return;
        }
        if (expression === ':help') {
            console.log(':help   show this message\n:exit   disconnect\n Anything else is evaluated in the game context.');
            rl.prompt();
            return;
        }
        try {
            const result = await client.send('Runtime.evaluate', {
                expression,
                returnByValue: true,
                awaitPromise: true,
                allowUnsafeEvalBlockedByCSP: true,
            });
            if (result.exceptionDetails) {
                console.error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
            } else {
                console.log(formatResult(result.result));
            }
        } catch (error) {
            console.error(error.message);
        }
        rl.prompt();
    });

    rl.on('close', async () => {
        await client.close();
    });
}

main().catch((error) => {
    console.error('[fatal]', error.message);
    process.exitCode = 1;
});
