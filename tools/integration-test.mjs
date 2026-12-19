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
    process.stdout.write(chunk);
});
launcher.stderr.on('data', (chunk) => {
    output += chunk.toString();
    process.stderr.write(chunk);
});

const probeExpression = `(() => ({
    href: location.href,
    game: !!window.__idleonGame,
    mod: !!window.__idleonMod,
    features: window.IdleonMod ? window.IdleonMod.features.length : -1,
    engine: !!(window.IdleonMod && window.IdleonMod.getEngine()),
    gga: !!(window.IdleonMod && window.IdleonMod.getGGA()),
    modPanels: document.querySelectorAll('[id^="idleon-mod-panel-"]').length,
    consoleRoot: !!document.getElementById('idleon-mod-console'),
    mapBrowserRoot: !!document.getElementById('idleon-mod-map-browser'),
    modMenuRoot: !!document.getElementById('idleon-mod-menu'),
    statusMenuRoot: !!document.getElementById('idleon-mod-status-menu'),
    giveItemRoot: !!document.getElementById('idleon-mod-give-item'),
    skillLevelsRoot: !!document.getElementById('idleon-mod-skill-levels'),
    inventoryRoot: !!document.getElementById('idleon-mod-inventory'),
    backButtons: ['idleon-mod-map-browser', 'idleon-mod-give-item', 'idleon-mod-skill-levels', 'idleon-mod-inventory', 'idleon-mod-quest-log'].filter((id) => {
        const root = document.getElementById(id);
        return !!(root && Array.from(root.querySelectorAll('*')).some((el) => (el.textContent || '').trim() === '‹ Back'));
    }).length,
    menuItems: window.IdleonMod ? window.IdleonMod.getMenu().map((item) => item.name) : [],
    mysteryStatControl: window.IdleonMod
        ? (() => {
            const item = window.IdleonMod.getMenu().find((entry) => entry.name === 'Mystery Stone Stat');
            return item ? item.control : null;
        })()
        : null,
    currentWorld: window.IdleonMod ? window.IdleonMod.getCurrentWorld() : null,
    visibleMenu: window.IdleonMod && window.IdleonMod.getVisibleMenu ? window.IdleonMod.getVisibleMenu().map((item) => item.name) : [],
    visibleW1: window.IdleonMod && window.IdleonMod.getVisibleMenu ? window.IdleonMod.getVisibleMenu('W1').map((item) => item.name) : [],
    visibleW2: window.IdleonMod && window.IdleonMod.getVisibleMenu ? window.IdleonMod.getVisibleMenu('W2').map((item) => item.name) : [],
    visibleW3: window.IdleonMod && window.IdleonMod.getVisibleMenu ? window.IdleonMod.getVisibleMenu('W3').map((item) => item.name) : [],
    visibleW4: window.IdleonMod && window.IdleonMod.getVisibleMenu ? window.IdleonMod.getVisibleMenu('W4').map((item) => item.name) : [],
    visibleW5: window.IdleonMod && window.IdleonMod.getVisibleMenu ? window.IdleonMod.getVisibleMenu('W5').map((item) => item.name) : [],
    visibleW6: window.IdleonMod && window.IdleonMod.getVisibleMenu ? window.IdleonMod.getVisibleMenu('W6').map((item) => item.name) : [],
    visibleW7: window.IdleonMod && window.IdleonMod.getVisibleMenu ? window.IdleonMod.getVisibleMenu('W7').map((item) => item.name) : [],
    activeStatus: window.IdleonMod
        ? window.IdleonMod.features
            .filter((feature) => typeof feature.status === 'function' && (typeof feature.active !== 'function' || feature.active(window.IdleonMod) !== false))
            .map((feature) => feature.name)
        : [],
    activeFeatures: window.IdleonMod
        ? window.IdleonMod.features
            .filter((feature) => typeof feature.active === 'function' && feature.active(window.IdleonMod))
            .map((feature) => feature.name)
        : [],
    statusFeatures: window.IdleonMod
        ? window.IdleonMod.features
            .filter((feature) => typeof feature.status === 'function')
            .map((feature) => feature.name)
        : [],
}))()`;

async function probeAll() {
    await waitForCdp(config.cdpPort, 60000);
    const page = await findGamePage(config.cdpPort, 30000);
    const client = new CdpClient(page.webSocketDebuggerUrl);
    await client.connect();

    const contexts = new Map();
    client.on('Runtime.executionContextCreated', ({ context }) => contexts.set(context.id, context));
    client.on('Runtime.executionContextDestroyed', ({ executionContextId }) => contexts.delete(executionContextId));
    await client.send('Runtime.enable');
    await sleep(500);

    const states = [];
    for (const [id, context] of contexts) {
        try {
            const result = await client.send('Runtime.evaluate', {
                expression: probeExpression,
                contextId: id,
                returnByValue: true,
            });
            if (result.result?.value) {
                states.push({ context: context.name || context.auxData?.type || String(id), ...result.result.value });
            }
        } catch {
            // Context may have been destroyed during evaluation.
        }
    }
    await client.close();
    return states;
}

async function main() {
    const startupDeadline = Date.now() + 180000;
    while (
        Date.now() < startupDeadline &&
        launcher.exitCode === null &&
        !(output.includes('Patched N.js') && output.includes('Mod bundle injected'))
    ) {
        await sleep(500);
    }

    console.log('\n--- Launcher startup ---');
    console.log(output.includes('Patched N.js') ? 'PASS  N.js patch applied' : 'FAIL  N.js patch not seen');
    console.log(output.includes('Mod bundle injected') ? 'PASS  mod injected' : 'FAIL  injection not seen');

    let gameState = null;
    const stateDeadline = Date.now() + 180000;
    while (Date.now() < stateDeadline) {
        try {
            const states = await probeAll();
            gameState = states.find((state) => state.game && state.mod) || null;
            const started =
                gameState &&
                gameState.features >= 60 &&
                gameState.engine &&
                gameState.statusMenuRoot &&
                gameState.giveItemRoot &&
                gameState.skillLevelsRoot &&
                gameState.consoleRoot &&
                output.includes('feature enabled: Status Menu');
            if (started) {
                break;
            }
        } catch {
            // Game still loading.
        }
        await sleep(1000);
    }

    console.log('\n--- Game context ---');
    console.log(JSON.stringify(gameState, null, 2));
    const checks = [
        ['game namespace exposed', !!gameState?.game],
        ['mod runtime loaded in game context', !!gameState?.mod],
        ['engine reachable', !!gameState?.engine],
        ['game attributes reachable', !!gameState?.gga],
        ['features registered', gameState?.features >= 60],
        ['mystery stone hook patched', output.includes('Mystery stone hook')],
        ['mystery stat hook patched', output.includes('stat selection')],
        ['gem shop 1-gem cost hook patched', output.includes('Gem Shop 1-gem cost hook')],
        ['universal cardifier hook patched', output.includes('Universal 6* Cardifier hook')],
        ['mystery stat selector registered', gameState?.mysteryStatControl === 'select'],
        ['no standalone panels', gameState?.modPanels === 0],
        ['console overlay present', !!gameState?.consoleRoot],
        ['map browser overlay present', !!gameState?.mapBrowserRoot],
        ['mod menu overlay present', !!gameState?.modMenuRoot],
        ['status menu overlay present', !!gameState?.statusMenuRoot],
        ['give item overlay present', !!gameState?.giveItemRoot],
        ['skill levels overlay present', !!gameState?.skillLevelsRoot],
        ['inventory editor present', !!gameState?.inventoryRoot],
        ['submenus have Back buttons', gameState?.backButtons === 5],
        ['status sections match active toggles',
            JSON.stringify(gameState?.activeStatus || []) === JSON.stringify(
                (gameState?.statusFeatures || []).filter((name) => (gameState?.activeFeatures || []).includes(name))
            )],
        ['current world detected', !!gameState?.currentWorld],
        ['menu items registered', ['Teleport', 'Give Item', 'Quest Log', 'Skill / Class Levels', 'Inventory Editor', 'Double Money', 'Free Crafting', 'Free Refinery', 'Free Shops', 'Free Gem Shop', 'Limited Specials 99 Stock', 'Free Stamps', 'Free Event Shop Upgrades', 'Free Cauldron Bubbles', 'Free Vials', 'Free Killroy Shop', 'Free Shipment Orders', 'Free Construction', 'Free Salt Licks', 'Free Prayers', 'VIP Max Books', '3D Printer Multiplier', 'Free Menu Levelups', 'Free Kitchen Upgrades', 'Free Breeding Upgrades', 'Fast Breeding Teams', 'Free Atom Collider', 'Fast Sailing', 'Free Crew Upgrades', 'Free Gaming Upgrades', 'Easy Palette Unlocks', 'Free Jade Emporium', 'Free Sneaking Building Upgrades', 'Free Farming Market Upgrades', 'Guaranteed Observations', 'Free Luminous Menagerie', 'Free W7 Map Upgrades', 'Free Candy', 'Free Candy Hours', 'Easy Kills', '100% Upgrade Stone Success', 'Mystery Stone Stat', '6* Cardifier Universal Upgrade', 'Easy Guild Tasks', 'Guild Point Multiplier', 'TD Health Always 20', 'TD Free Towers & Upgrades', 'TD Enemies 1 HP', 'TD Restore Charge', 'Quest Log', 'Slab: Next Missing Item', 'Farm: Basic +1M', 'Free Cavern Upgrades', 'Instant Cavern Rooms', 'Gaming Snail Always Succeeds', 'Gaming Log No Skull Cards', 'Crystal Mobs 100% Spawn', 'Giant Monsters Always Spawn', 'Death Note HUD', 'Free Arcade Gold Ball Shop', 'Dungeon Star Talents Max Rank', 'Free Vault Upgrades', 'Free Codex Upgrades', 'Free Orion Upgrades', 'Free Roo Upgrades', 'Free Poppy Upgrades', 'Free Bubba Upgrades', 'Free Spelunking Upgrades'].every((name) => (gameState?.menuItems || []).includes(name))],
        ['world-scoped menu filtering',
            (gameState?.visibleW1 || []).includes('Free Stamps') && (gameState?.visibleW1 || []).includes('Free Event Shop Upgrades') && !(gameState?.visibleW1 || []).includes('Free Killroy Shop') &&
            (gameState?.visibleW2 || []).includes('Free Cauldron Bubbles') && (gameState?.visibleW2 || []).includes('Free Vials') && (gameState?.visibleW2 || []).includes('Free Killroy Shop') && !(gameState?.visibleW2 || []).includes('Free Construction') &&
            (gameState?.visibleW3 || []).includes('Free Construction') && (gameState?.visibleW3 || []).includes('Free Refinery') && (gameState?.visibleW3 || []).includes('Free Atom Collider') && (gameState?.visibleW3 || []).includes('Free Bubba Upgrades') && (gameState?.visibleW3 || []).includes('Death Note HUD') && !(gameState?.visibleW3 || []).includes('Fast Breeding Teams') &&
            (gameState?.visibleW4 || []).includes('Fast Breeding Teams') && (gameState?.visibleW4 || []).includes('Breeding Teams Share Health') && (gameState?.visibleW4 || []).includes('Dungeon Star Talents Max Rank') && !(gameState?.visibleW4 || []).includes('Free Atom Collider') && !(gameState?.visibleW4 || []).includes('Free Killroy Shop') &&
            (gameState?.visibleW5 || []).includes('Fast Sailing') && (gameState?.visibleW5 || []).includes('Free Crew Upgrades') && (gameState?.visibleW5 || []).includes('Free Gaming Upgrades') && (gameState?.visibleW5 || []).includes('Easy Palette Unlocks') && (gameState?.visibleW5 || []).includes('Free Cavern Upgrades') && (gameState?.visibleW5 || []).includes('Instant Cavern Rooms') && (gameState?.visibleW5 || []).includes('Gaming Snail Always Succeeds') && (gameState?.visibleW5 || []).includes('Gaming Log No Skull Cards') && !(gameState?.visibleW5 || []).includes('Free Construction') &&
            (gameState?.visibleW6 || []).includes('Free Jade Emporium') && (gameState?.visibleW6 || []).includes('Free Sneaking Building Upgrades') && (gameState?.visibleW6 || []).includes('Free Farming Market Upgrades') && (gameState?.visibleW6 || []).includes('Free Vault Upgrades') && !(gameState?.visibleW6 || []).includes('Fast Sailing') &&
            (gameState?.visibleW7 || []).includes('Guaranteed Observations') && (gameState?.visibleW7 || []).includes('Free Luminous Menagerie') && (gameState?.visibleW7 || []).includes('Free W7 Map Upgrades') && !(gameState?.visibleW7 || []).includes('Free Stamps')],
        ['feature started log', output.includes('feature enabled: Status Menu')],
        ['firebase permission noise suppressed', !/PERMISSION_DENIED|permission[-_ ]denied|missing or insufficient permissions/i.test(output)],
    ];

    let failed = false;
    console.log('\n--- Results ---');
    for (const [name, ok] of checks) {
        console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
        if (!ok) failed = true;
    }

    const errors = output
        .split('\n')
        .filter((line) => /\[error\]|\[fatal\]|feature failed/.test(line))
        .filter((line) => !line.includes('distBuild/bundle.js:2: ReferenceError: module is not defined'))
        .filter((line) => !line.includes('PERMISSION_DENIED'))
        .filter((line) => !line.includes('Firebase'));
    if (errors.length) {
        console.log('\n--- Errors ---');
        console.log(errors.join('\n'));
        failed = true;
    }

    if (failed) process.exitCode = 1;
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

