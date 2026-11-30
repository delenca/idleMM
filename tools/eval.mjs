import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CdpClient, findGamePage, waitForCdp } from '../src/cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));

const args = process.argv.slice(2);
const topMode = args.includes('--top');
const inline = args.indexOf('--inline');
const fileArg = inline >= 0 ? '--inline' : args.find((a) => !a.startsWith('--'));
if (!fileArg) {
    console.error('usage: node tools/eval.mjs [--top] <expression-file.js|--inline expression>');
    process.exit(1);
}
let source;
if (fileArg === '--inline') {
    source = args.slice(inline + 1).join(' ');
} else {
    source = fs.readFileSync(path.resolve(root, fileArg), 'utf8');
}

const expression = topMode
    ? source
    : `(() => {
        try {
            var frame = document.querySelector('iframe');
            var win = frame && frame.contentWindow;
            if (win && win !== window && win.document && win.document.readyState !== 'loading') {
                return win.eval(${JSON.stringify(source)});
            }
        } catch (error) {
            return { __iframeError: String(error && error.message || error) };
        }
        return eval(${JSON.stringify(source)});
    })()`;

await waitForCdp(config.cdpPort, 5000);
const page = await findGamePage(config.cdpPort, 10000);
const client = new CdpClient(page.webSocketDebuggerUrl);
await client.connect();
await client.send('Runtime.enable');

async function evaluate(contextId) {
    const payload = {
        expression,
        returnByValue: true,
        awaitPromise: true,
    };
    if (contextId !== undefined) payload.contextId = contextId;
    try {
        return await client.send('Runtime.evaluate', payload);
    } catch (error) {
        return { transportError: error.message };
    }
}

let result = await evaluate();
if (!result.result || result.result.value === undefined || result.exceptionDetails) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    result = await evaluate();
}

if (result.transportError) {
    console.log('transport error:', result.transportError);
} else if (result.exceptionDetails) {
    console.log('exception:', result.exceptionDetails.exception?.description || result.exceptionDetails.text);
} else {
    const value = result.result?.value;
    console.log(JSON.stringify(value === undefined ? result.result : value, null, 2));
}

await client.close();
