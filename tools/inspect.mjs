import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CdpClient, findGamePage, makeLogger, waitForCdp } from '../src/cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));
const log = makeLogger(config.logLevel);

const expression = `(() => {
    const game = window.__idleonGame;
    const engine = game && game['com.stencyl.Engine'] && game['com.stencyl.Engine'].engine;
    const gga = engine && engine.gameAttributes && engine.gameAttributes.h;
    const keys = (value) => (value ? Object.keys(value) : []);
    const itemDefs = gga && gga.ItemDefinitionsGET && gga.ItemDefinitionsGET.h;

    return {
        gameExposed: !!game,
        gameKeys: keys(game).slice(0, 300),
        engineKeys: keys(engine).slice(0, 300),
        ggaKeys: keys(gga).slice(0, 500),
        customLists: keys(gga && gga.CustomLists && gga.CustomLists.h).slice(0, 300),
        itemDefinitionCount: itemDefs ? Object.keys(itemDefs).length : 0,
        modRuntimeLoaded: !!window.__idleonMod,
    };
})()`;

async function main() {
    await waitForCdp(config.cdpPort, 5000, log);
    const page = await findGamePage(config.cdpPort, 10000, log);
    const client = new CdpClient(page.webSocketDebuggerUrl);
    await client.connect();
    await client.send('Runtime.enable');

    try {
        const result = await client.send('Runtime.evaluate', {
            expression,
            returnByValue: true,
        });
        if (result.exceptionDetails) {
            throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        }

        const dump = result.result.value;
        const outputPath = path.join(root, 'tools', 'game-dump.json');
        fs.writeFileSync(outputPath, JSON.stringify(dump, null, 2));
        log('info', `Wrote ${outputPath}`);
        console.log(JSON.stringify(dump, null, 2));
    } finally {
        await client.close();
    }
}

main().catch((error) => {
    console.error('[fatal]', error.message);
    process.exitCode = 1;
});
