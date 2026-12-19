import { execFileSync, spawn } from 'child_process';
import http from 'http';
import https from 'https';
import { MiniWebSocket } from './mini-websocket.mjs';

// Node 22 ships a global WebSocket; the Node runtime inside the game's
// Electron does not, so fall back to a small zero-dependency client.
const WebSocketImpl = typeof WebSocket === 'function' ? WebSocket : MiniWebSocket;

const GAME_IMAGE_NAME = 'LegendsOfIdleon.exe';

export function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export function makeLogger(minLevel = 'info') {
    const rank = { debug: 0, info: 1, warn: 2, error: 3, silent: 4 };
    const threshold = rank[minLevel] ?? 1;
    return (level, ...args) => {
        if ((rank[level] ?? 1) >= threshold) {
            console.error(`[${level}]`, ...args);
        }
    };
}

export function fetchJson(url, timeoutMs = 2000) {
    return new Promise((resolve, reject) => {
        const lib = String(url).startsWith('https:') ? https : http;
        const request = lib.get(url, { timeout: timeoutMs }, (response) => {
            let body = '';
            response.setEncoding('utf8');
            response.on('data', (chunk) => {
                body += chunk;
            });
            response.on('end', () => {
                if (response.statusCode < 200 || response.statusCode >= 300) {
                    reject(new Error(`${url} returned HTTP ${response.statusCode}`));
                    return;
                }
                try {
                    resolve(JSON.parse(body));
                } catch (error) {
                    reject(error);
                }
            });
        });
        request.on('timeout', () => request.destroy(new Error(`Timed out fetching ${url}`)));
        request.on('error', reject);
    });
}

export async function waitForCdp(port, timeoutMs = 60000, log = () => {}) {
    const deadline = Date.now() + timeoutMs;
    let lastError = null;

    while (Date.now() < deadline) {
        try {
            const version = await fetchJson(`http://127.0.0.1:${port}/json/version`, 1200);
            if (version.webSocketDebuggerUrl) {
                log('info', `CDP ready on port ${port}`);
                return version;
            }
        } catch (error) {
            lastError = error;
        }
        await sleep(300);
    }

    throw new Error(
        `Timed out waiting for CDP on port ${port}. ` +
            `Make sure the game was launched with --remote-debugging-port. ${lastError?.message ?? ''}`
    );
}

export async function findGamePage(port, timeoutMs = 30000, log = () => {}) {
    const deadline = Date.now() + timeoutMs;
    let seen = [];

    while (Date.now() < deadline) {
        try {
            const targets = await fetchJson(`http://127.0.0.1:${port}/json/list`, 1500);
            seen = targets;
            const pages = targets.filter(
                (target) =>
                    target.type === 'page' &&
                    target.webSocketDebuggerUrl &&
                    !String(target.url).startsWith('devtools://')
            );
            const match =
                pages.find((target) => /idleon/i.test(`${target.title || ''} ${target.url || ''}`)) ||
                pages.find((target) => target.url && target.url !== 'about:blank') ||
                pages[0];

            if (match) {
                log('info', `Target: ${match.title || match.url}`);
                return match;
            }
        } catch {
            // CDP may not be fully up yet.
        }
        await sleep(300);
    }

    const summary = seen.map((target) => ({ type: target.type, url: target.url, title: target.title }));
    throw new Error(`No CDP page target found. Targets seen: ${JSON.stringify(summary)}`);
}

export function isGameRunning() {
    if (process.platform !== 'win32') {
        return false;
    }
    try {
        // Only "Running" rows count. The portable launcher itself runs from
        // LegendsOfIdleon.exe (ELECTRON_RUN_AS_NODE) and stale/zombie game
        // processes report "Unknown"; neither should block a fresh launch.
        const output = execFileSync(
            'tasklist',
            [
                '/FI',
                `IMAGENAME eq ${GAME_IMAGE_NAME}`,
                '/FI',
                `PID ne ${process.pid}`,
                '/V',
                '/FO',
                'CSV',
                '/NH',
            ],
            { encoding: 'utf8', windowsHide: true }
        );
        return output
            .split(/\r?\n/)
            .map((line) => line.match(/"([^"]*)"/g) || [])
            .some((columns) => /^running$/i.test((columns[5] || '').replace(/^"|"$/g, '')));
    } catch {
        return false;
    }
}

export function findGamePid(port) {
    if (process.platform !== 'win32') {
        return null;
    }
    try {
        const output = execFileSync(
            'powershell',
            [
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                `$p = Get-CimInstance Win32_Process -Filter "Name='${GAME_IMAGE_NAME}'" | Where-Object { $_.CommandLine -like '*--remote-debugging-port=${port}*' -and $_.CommandLine -notlike '*--type=*' } | Select-Object -First 1; if ($p) { $p.ProcessId }`,
            ],
            { encoding: 'utf8', timeout: 3000, windowsHide: true }
        ).trim();
        const pid = Number(output);
        return Number.isFinite(pid) && pid > 0 ? pid : null;
    } catch {
        return null;
    }
}

export async function startGame(config, log = () => {}) {
    try {
        await waitForCdp(config.cdpPort, 1500);
        log('info', 'Reusing an existing CDP-enabled game session');
        return null;
    } catch {
        // Not running with debugging enabled; launch below.
    }

    if (isGameRunning()) {
        throw new Error(
            'IdleOn is already running without remote debugging. ' +
                'Close the game completely, then run the launcher again.'
        );
    }

    log('info', `Launching ${config.gameExePath}`);
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(
        config.gameExePath,
        [`--remote-debugging-port=${config.cdpPort}`, '--remote-allow-origins=*'],
        { detached: true, stdio: 'ignore', windowsHide: false, env }
    );
    child.on('error', (error) => log('error', 'Game launch failed:', error.message));
    child.unref();
    return child;
}

export function patchGameScript(source) {
    const pattern = /(\w+)\.ApplicationMain\s*=/;
    if (!pattern.test(source)) {
        throw new Error('Could not find the ApplicationMain hook in N.js');
    }

    // The browser serves a minified N.js, so match these fragments without
    // depending on whitespace. An older launcher instance may already have
    // patched the response; all replacements are idempotent so reusing CDP
    // stays safe.
    const mysteryRollPattern = /s\s*=\s*c\.randomInt\(1\s*,\s*0\s*\|\s*c\.asNumber\(a\.engine\.getGameAttribute\("DummyList2"\)\[1\]\)\)\s*\*\s*Math\.pow\(-1\s*,\s*c\.randomInt\(1\s*,\s*2\)\)/;
    const mysteryMaxPattern = /s\s*=\s*window\.__idleonModMysteryMaxPositive\s*\?\s*\(0\s*\|\s*c\.asNumber\(a\.engine\.getGameAttribute\("DummyList2"\)\[1\]\)\)\s*:\s*c\.randomInt\(1\s*,\s*0\s*\|\s*c\.asNumber\(a\.engine\.getGameAttribute\("DummyList2"\)\[1\]\)\)\s*\*\s*Math\.pow\(-1\s*,\s*c\.randomInt\(1\s*,\s*2\)\)/;
    const mysteryMaxRoll =
        's=window.__idleonModMysteryMaxPositive?(0|c.asNumber(a.engine.getGameAttribute("DummyList2")[1])):' +
        'c.randomInt(1,0|c.asNumber(a.engine.getGameAttribute("DummyList2")[1]))*Math.pow(-1,c.randomInt(1,2))';
    let patched = source;
    if (!mysteryMaxPattern.test(patched)) {
        if (!mysteryRollPattern.test(patched)) {
            throw new Error('Could not find the Mystery upgrade stone roll in N.js');
        }
        patched = patched.replace(mysteryRollPattern, mysteryMaxRoll);
    }

    const mysteryStatPattern = /(this\._dummynumber3\s*=\s*c\.randomFloatBetween\(0\s*,\s*1\)\,[\s\S]*?this\._DummyText2\s*=\s*"Defence"\s*,)/;
    const mysteryStatHookPattern = /window\.__idleonModMysteryStat\s*\?\s*\(this\._DummyText2\s*=\s*window\.__idleonModMysteryStat/;
    if (!mysteryStatHookPattern.test(patched)) {
        if (!mysteryStatPattern.test(patched)) {
            throw new Error('Could not find the Mystery upgrade stone stat selection in N.js');
        }
        patched = patched.replace(mysteryStatPattern, (match) => {
            const original = match.replace(/\s*,\s*$/, '');
            return (
                'window.__idleonModMysteryStat?(this._DummyText2=window.__idleonModMysteryStat,' +
                '("UQ1val"===this._DummyText2||"UQ2val"===this._DummyText2)&&(a.engine.getGameAttribute("DummyList2")[1]=1)):' +
                `(${original}),`
            );
        });
    }
    // Gem Shop cost lookups are repeated in the purchase handlers and the
    // description/button rendering. Wrapping all three keeps the displayed
    // cost and the actual charge in sync with the Free Gem Shop toggle. The
    // game rejects zero-cost purchases, so the toggle charges 1 gem instead.
    const gemCostExpression = 'Math\\.round\\(c\\.asNumber\\(a\\.engine\\.getGameAttribute\\("GemItemsPurchased"\\)\\[0\\s*\\|\\s*c\\.asNumber\\(this\\._PurchaseInfoList\\[4\\]\\)\\]\\)\\s*\\*\\s*c\\.asNumber\\(this\\._PurchaseInfoList\\[7\\]\\)\\s*\\+\\s*c\\.asNumber\\(this\\._PurchaseInfoList\\[3\\]\\)\\)';
    const gemCostPattern = new RegExp(`(this\\._GemCost\\s*=\\s*)(${gemCostExpression})`, 'g');
    const gemCostHookPattern = /this\._GemCost\s*=\s*window\.__idleonModFreeGemShop\s*\?\s*[01]\s*:\s*Math\.round\(/;
    const gemCostHookReplacePattern = /(this\._GemCost\s*=\s*window\.__idleonModFreeGemShop\s*\?\s*)[01](\s*:\s*Math\.round\()/g;
    if (gemCostHookPattern.test(patched)) {
        // Upgrade hooks from older CDP sessions that still used 0 gems.
        patched = patched.replace(gemCostHookReplacePattern, (_match, prefix, suffix) => `${prefix}1${suffix}`);
    } else {
        if (!gemCostPattern.test(patched)) {
            throw new Error('Could not find the Gem Shop cost calculation in N.js');
        }
        gemCostPattern.lastIndex = 0;
        patched = patched.replace(gemCostPattern, (_match, prefix, expression) => `${prefix}window.__idleonModFreeGemShop?1:${expression}`);
    }
    // The 6 Star Cardifier (OptionsListAccount[602]) normally only upgrades a
    // card at CardLv 6. The toggle adds a universal branch before the vanilla
    // CardLv 4/5/6 handling so Lv 1-5 cards advance one level per Cardifier.
    // CardLv 5 is handled separately because reaching CardLv 6 must also add
    // the monster to OptionsListAccount[155] (the game's permanent 5-star
    // record), just like the vanilla 5 Star Cardifier path. The border image
    // follows CardLv, which the game recomputes from the updated card count.
    // The script alias for the helper holder differs between game builds
    // (x. in one, w. in another), so take the real call from the script.
    const cardLvMatch = /[A-Za-z_$][\w$]*\._customBlock_RunCodeOfTypeXforThingY\("CardLv",""\+h\.string\(this\._GenINFO\[23\]\)\)/.exec(patched);
    if (!cardLvMatch) {
        throw new Error('Could not find the Card level lookup in N.js');
    }
    const cardLvCall = cardLvMatch[0];
    const cardAlias = cardLvCall.slice(0, cardLvCall.indexOf('.'));
    const universalCardGuard =
        'if(window.__idleonModFreeCardifier||.5<c.asNumber(a.engine.getGameAttribute("OptionsListAccount")[602]))for(' +
        'a.engine.getGameAttribute("OptionsListAccount")[602]=window.__idleonModFreeCardifier?a.engine.getGameAttribute("OptionsListAccount")[602]:Math.round(c.asNumber(a.engine.getGameAttribute("OptionsListAccount")[602])-1),';
    const oldUniversalCardGuard =
        'if(.5<c.asNumber(a.engine.getGameAttribute("OptionsListAccount")[602]))for(' +
        'a.engine.getGameAttribute("OptionsListAccount")[602]=Math.round(c.asNumber(a.engine.getGameAttribute("OptionsListAccount")[602])-1),';
    if (patched.includes(oldUniversalCardGuard)) {
        // Upgrade hooks from older CDP sessions that still always charged a
        // 6 Star Cardifier and required one to be held.
        patched = patched.replaceAll(oldUniversalCardGuard, universalCardGuard);
    }
    const universalCardLoop = (borderExpression, extraMutation) =>
        universalCardGuard +
        's=a.engine.getGameAttribute("Cards")[0],' +
        'i=""+h.string(this._GenINFO[23]),' +
        '_=c.asNumber(a.engine.getGameAttribute("Cards")[0].h[""+h.string(this._GenINFO[23])])+(' + cardAlias + '._customBlock_RunCodeOfTypeXforThingY("CardsTillNextLV",""+h.string(this._GenINFO[23]))+2),' +
        's.h[i]=_,' +
        extraMutation +
        'r=0,o=this._UIinventory7[35].length;r<o;)' +
        'if(this._DRI=_=r++,this._GenINFO[36][0|this._DRI][0]==this._GenINFO[23]&&1==this._UIinventoryOn7[35][_]){' +
        'this._DummyNumber=this._UIinventory7[35][0|this._DRI].get_y()/a.SCALE,' +
        'c.removeImage(this._UIinventory7[35][0|this._DRI]),' +
        `this._UIinventory7[35][0|this._DRI]=k._customBlock_addImgInst(${borderExpression}),` +
        'c.attachImageToActor(this._UIinventory7[35][0|this._DRI],this.actor,404+31*(_-8*Math.floor(_/8)),Math.ceil(this._DummyNumber+1),1),' +
        'c.setOrderForImage(this._UIinventory7[35][0|this._DRI],c.getOrderForImage(this._UIinventory7[32])-1);' +
        'break}';

    const cardTapAnchor = 'if("Blank"!=this._GenINFO[23])if(4==' + cardLvCall + ')';
    const cardTapApplied = 'if(window.__idleonModUniversalCardifier&&5==' + cardLvCall;
    if (!patched.includes(cardTapApplied)) {
        if (!patched.includes(cardTapAnchor)) {
            throw new Error('Could not find the Card upgrade handler in N.js');
        }
        const cardTapReplacement =
            'if("Blank"!=this._GenINFO[23])if(window.__idleonModUniversalCardifier&&5==' + cardLvCall + '){' +
            universalCardLoop(
                '"CardsBorder6.png"',
                'a.engine.getGameAttribute("OptionsListAccount")[155]=h.string(a.engine.getGameAttribute("OptionsListAccount")[155])+(","+h.string(this._GenINFO[23])),'
            ) +
            '}else if(window.__idleonModUniversalCardifier&&1<=' + cardLvCall + '&&4>=' + cardLvCall + '){' +
            universalCardLoop('"CardsBorder"+' + cardLvCall + '+".png"', '') +
            '}else if(4==' + cardLvCall + ')';
        patched = patched.replace(cardTapAnchor, cardTapReplacement);
    }

    const oldCardDisplayCharm = 'e.drawString("材",666,430),0==a.engine.getGameAttribute("OptionsListAccount")[602]';
    const newCardDisplayCharm = 'e.drawString("材",666,430),!window.__idleonModFreeCardifier&&0==a.engine.getGameAttribute("OptionsListAccount")[602]';
    if (!patched.includes(newCardDisplayCharm) && patched.includes(oldCardDisplayCharm)) {
        patched = patched.replaceAll(oldCardDisplayCharm, newCardDisplayCharm);
    }
    const cardDisplayUniversal =
        'window.__idleonModUniversalCardifier&&1<=' + cardLvCall + '&&5>=' + cardLvCall +
        '&&(e.setFont(c.getFont(544)),e.drawString("材",666,430),' +
        '!window.__idleonModFreeCardifier&&0==a.engine.getGameAttribute("OptionsListAccount")[602]&&e.drawString("美",888,434),' +
        'e.setFont(c.getFont(319)),' +
        'e.drawString(""+Math.round(c.asNumber(a.engine.getGameAttribute("OptionsListAccount")[602])),852,438))';
    const cardDisplayAnchor = '"TAP_HERE_TO_UNEQUIP":(4==';
    const cardDisplayApplied = '"TAP_HERE_TO_UNEQUIP":(window.__idleonModUniversalCardifier';
    if (!patched.includes(cardDisplayApplied)) {
        if (!patched.includes(cardDisplayAnchor)) {
            throw new Error('Could not find the Card upgrade display in N.js');
        }
        patched = patched.replace(cardDisplayAnchor, '"TAP_HERE_TO_UNEQUIP":(' + cardDisplayUniversal + ',4==');
    }

    const vanillaFourDisplayAnchor = '4==' + cardLvCall + '&&(e.setFont(c.getFont(544)),e.drawString("R",664,430)';
    const vanillaFourDisplayApplied = '!window.__idleonModUniversalCardifier&&' + vanillaFourDisplayAnchor;
    if (!patched.includes(vanillaFourDisplayApplied)) {
        if (!patched.includes(vanillaFourDisplayAnchor)) {
            throw new Error('Could not find the Lv 4 Card upgrade display in N.js');
        }
        patched = patched.replace(vanillaFourDisplayAnchor, vanillaFourDisplayApplied);
    }

    const vanillaFiveDisplayAnchor = '5==' + cardLvCall + '&&(e.setFont(c.getFont(544)),e.drawString("0",666,430)';
    const vanillaFiveDisplayApplied = '!window.__idleonModUniversalCardifier&&' + vanillaFiveDisplayAnchor;
    if (!patched.includes(vanillaFiveDisplayApplied)) {
        if (!patched.includes(vanillaFiveDisplayAnchor)) {
            throw new Error('Could not find the Lv 5 Card upgrade display in N.js');
        }
        patched = patched.replace(vanillaFiveDisplayAnchor, vanillaFiveDisplayApplied);
    }

    // Guild claimboard tasks pay the point reward listed in GuildGPtasks.
    // Both the single claim and the claim-all handlers use this exact call,
    // so the configured multiplier scales the contributed guild points.
    if (!patched.includes('window.__idleonModGuildPointsMulti||1')) {
        const guildClaimMatch = /[A-Za-z_$][\w$]*\._customBlock_contributeGP\(Math\.round\(c\.asNumber\(this\._DummyList3\[2\]\)\)\)/.exec(patched);
        if (!guildClaimMatch) {
            throw new Error('Could not find the Guild task claim in N.js');
        }
        const guildClaim = guildClaimMatch[0];
        const guildClaimApplied = guildClaim.slice(0, -1) + '*(window.__idleonModGuildPointsMulti||1))';
        patched = patched.replaceAll(guildClaim, guildClaimApplied);
    }
    // The first Log round after starting places one random skull directly.
    const logStartSkull = 'this._GenINFO[54][c.randomInt(0,9)]=1';
    const logStartSkullApplied = 'this._GenINFO[54][c.randomInt(0,9)]=window.__idleonModNoSkullCards?0:1';
    if (!patched.includes(logStartSkullApplied)) {
        if (!patched.includes(logStartSkull)) {
            throw new Error('Could not find the Gaming Log start deal in N.js');
        }
        patched = patched.replaceAll(logStartSkull, logStartSkullApplied);
    }
    // The Log reward table only has 10 rounds, so the no-skull toggle stops
    // applying after round 10: rounds 1-10 deal no skulls, and once the round
    // counter passes 10 the flag switches itself off and the normal deal
    // resumes. The loop variable name differs between builds, so capture it.
    const logRoundDealPattern = /e\._GenINFO\[54\]\[0\|c\.asNumber\(e\._DL1\[(\w+)\]\)\]=1;e\._DL1=\[\]\}/;
    const logRoundDealApplied = 'window.__idleonModNoSkullCards&&11>e._GenINFO[52]';
    if (!patched.includes(logRoundDealApplied)) {
        const logRoundDealMatch = logRoundDealPattern.exec(patched);
        if (!logRoundDealMatch) {
            throw new Error('Could not find the Gaming Log round deal in N.js');
        }
        const loopVar = logRoundDealMatch[1];
        const replacement =
            `e._GenINFO[54][0|c.asNumber(e._DL1[${loopVar}])]=window.__idleonModNoSkullCards&&11>e._GenINFO[52]?0:1;` +
            'e._DL1=[],window.__idleonModNoSkullCards&&11<=e._GenINFO[52]&&(window.__idleonModNoSkullCards=!1)}';
        patched = patched.replace(logRoundDealMatch[0], replacement);
    }
    // Tower Defence (the Worship trial minigame). _GenINFO[23] is
    // [maxHP, currentHP]; the toggle pins both to 20 and keeps HP from
    // dropping. Worship mobs get their HP assigned at "WorshipMobboSpawn".
    const tdHpStart = 'this._GenINFO[23][1]=this._GenINFO[23][0]';
    const tdHpStartApplied = 'this._GenINFO[23][1]=window.__idleonModTdHp?(this._GenINFO[23][0]=20):this._GenINFO[23][0]';
    if (!patched.includes(tdHpStartApplied)) {
        if (!patched.includes(tdHpStart)) {
            throw new Error('Could not find the Tower Defence health setup in N.js');
        }
        patched = patched.replace(tdHpStart, tdHpStartApplied);
    }
    const tdHpLoss = 'this._GenINFO[23][1]=c.asNumber(this._GenINFO[23][1])-1';
    const tdHpLossApplied = 'this._GenINFO[23][1]=window.__idleonModTdHp?20:c.asNumber(this._GenINFO[23][1])-1';
    if (!patched.includes(tdHpLossApplied)) {
        if (!patched.includes(tdHpLoss)) {
            throw new Error('Could not find the Tower Defence health loss in N.js');
        }
        patched = patched.replace(tdHpLoss, tdHpLossApplied);
    }
    // A Tower Defence run starts at wave 0; the setting can start it further in.
    const tdStartWave = 'this._GenINFO[8]=0,this._GenINFO[55]=0';
    const tdStartWaveApplied = 'this._GenINFO[8]=window.__idleonModTdStartWave||0,this._GenINFO[55]=0';
    if (!patched.includes(tdStartWaveApplied)) {
        if (!patched.includes(tdStartWave)) {
            throw new Error('Could not find the Tower Defence wave start in N.js');
        }
        patched = patched.replace(tdStartWave, tdStartWaveApplied);
    }
    const tdEnemyHp = 'MonsterHP")[0|a.engine.getGameAttribute("dummyMonsterID")]=c.asNumber(a.engine.getGameAttribute("CustomLists").h.WorshipBASEinfos';
    const tdEnemyHpApplied = 'MonsterHP")[0|a.engine.getGameAttribute("dummyMonsterID")]=window.__idleonModTdEnemy1?1:c.asNumber(a.engine.getGameAttribute("CustomLists").h.WorshipBASEinfos';
    if (!patched.includes(tdEnemyHpApplied)) {
        if (!patched.includes(tdEnemyHp)) {
            throw new Error('Could not find the Tower Defence enemy health in N.js');
        }
        patched = patched.replace(tdEnemyHp, tdEnemyHpApplied);
    }
    // The wave spawn queue holds [wave, remaining, interval, timer] and spawns
    // one mob per timer tick. The toggle drains the remaining mobs of a wave in
    // a single frame (bounded so a bad state can never hang the game).
    const tdWaveSpawn = '0>=c.asNumber(this._GenINFO[54][r][3])&&(this._GenINFO[54][r][1]=c.asNumber(this._GenINFO[54][r][1])-1,this._GenINFO[54][r][3]=this._GenINFO[54][r][2],this._TRIGGEREDtext="f"+h.string(this._GenINFO[54][r][0]),this._customEvent_WorshipStuff());';
    const tdWaveSpawnApplied =
        '0>=c.asNumber(this._GenINFO[54][r][3])&&(window.__idleonModTdInstantWave?' +
        '(function(){for(var g=0;g<200&&0<c.asNumber(this._GenINFO[54][r][1]);g++){this._GenINFO[54][r][1]=c.asNumber(this._GenINFO[54][r][1])-1;this._TRIGGEREDtext="f"+h.string(this._GenINFO[54][r][0]);this._customEvent_WorshipStuff();}}).call(this):' +
        '(this._GenINFO[54][r][1]=c.asNumber(this._GenINFO[54][r][1])-1,this._GenINFO[54][r][3]=this._GenINFO[54][r][2],this._TRIGGEREDtext="f"+h.string(this._GenINFO[54][r][0]),this._customEvent_WorshipStuff()));';
    if (!patched.includes(tdWaveSpawnApplied)) {
        if (!patched.includes(tdWaveSpawn)) {
            throw new Error('Could not find the Tower Defence wave spawn in N.js');
        }
        patched = patched.replace(tdWaveSpawn, tdWaveSpawnApplied);
    }
    // Dungeon quality-of-life hooks. Each is gated by a window flag set from
    // the matching mod toggle.
    // Weapon rarity roll: the cap is the weapon shop level.
    const dungRarity = 'Math.min(c.asNumber(a.engine.getGameAttribute("NONdummies")[34][0|this._DN2])+1,c.asNumber(a.engine.getGameAttribute("DungUpg")[3][0|this._DN2]))';
    const dungRarityApplied = 'window.__idleonModDungGearMax?c.asNumber(a.engine.getGameAttribute("DungUpg")[3][0|this._DN2]):' + dungRarity;
    if (!patched.includes(dungRarityApplied)) {
        if (!patched.includes(dungRarity)) {
            throw new Error('Could not find the Dungeon weapon rarity roll in N.js');
        }
        patched = patched.replaceAll(dungRarity, dungRarityApplied);
    }
    // Loot Dice: force the highest face.
    const lootDice = 'DropSomething("LootDice",1,0,c.randomInt(0,4)';
    const lootDiceApplied = 'DropSomething("LootDice",1,0,window.__idleonModLootDiceMax?4:c.randomInt(0,4)';
    if (!patched.includes(lootDiceApplied)) {
        if (!patched.includes(lootDice)) {
            throw new Error('Could not find the Loot Dice drop in N.js');
        }
        patched = patched.replaceAll(lootDice, lootDiceApplied);
    }
    // Flurbo shop star talents jump straight to the maximum rank (50).
    const flurboRank = 'a.engine.getGameAttribute("DungUpg")[5][0|c.asNumber(this._GenINFO[21])]=c.asNumber(a.engine.getGameAttribute("DungUpg")[5][0|c.asNumber(this._GenINFO[21])])+1';
    const flurboRankApplied = 'a.engine.getGameAttribute("DungUpg")[5][0|c.asNumber(this._GenINFO[21])]=window.__idleonModDungStarMax?50:c.asNumber(a.engine.getGameAttribute("DungUpg")[5][0|c.asNumber(this._GenINFO[21])])+1';
    if (!patched.includes(flurboRankApplied)) {
        if (!patched.includes(flurboRank)) {
            throw new Error('Could not find the Flurbo shop star talent purchase in N.js');
        }
        patched = patched.replaceAll(flurboRank, flurboRankApplied);
    }
    // Giant spawns are skipped on a few maps by an inline exclusion. The
    // toggle can bypass it so giants roll everywhere.
    const giantMapExclusion = '166!=a.engine.getGameAttribute("CurrentMap")&&43!=a.engine.getGameAttribute("CurrentMap")&&216!=a.engine.getGameAttribute("CurrentMap")&&306!=a.engine.getGameAttribute("CurrentMap")';
    const giantMapExclusionApplied = '(window.__idleonModGiantAllMaps||' + giantMapExclusion + ')';
    if (!patched.includes(giantMapExclusionApplied)) {
        if (!patched.includes(giantMapExclusion)) {
            throw new Error('Could not find the Giant monster map exclusion in N.js');
        }
        patched = patched.replaceAll(giantMapExclusion, giantMapExclusionApplied);
    }
    // Game speed: the engine accumulates real frame time and steps the game
    // in fixed slices. Scaling that delta speeds up the whole game. The timer
    // alias differs between builds, so capture it.
    const gameSpeedDeltaPattern = /var t=\(e=([A-Za-z_$][\w$]*)\.getTimer\(\)\)-this\.lastTime;200<=t&&\(t=200\)/;
    if (!patched.includes('window.__idleonModGameSpeed||1')) {
        const gameSpeedMatch = gameSpeedDeltaPattern.exec(patched);
        if (!gameSpeedMatch) {
            throw new Error('Could not find the game update loop in N.js');
        }
        patched = patched.replace(
            gameSpeedMatch[0],
            `var t=((e=${gameSpeedMatch[1]}.getTimer())-this.lastTime)*(window.__idleonModGameSpeed||1);200<=t&&(t=200)`,
        );
    }
    // Obol Altar: the rarity upgrade roll and the rarity step it lands on.
    const obolSuccess = '1==c.randomInt(1,Math.round(4+c.asNumber(a.engine.getGameAttribute("ItemDefinitionsGET").h[this._DummyText].h.ID)))';
    const obolSuccessApplied = '(window.__idleonModObolSuccess||' + obolSuccess + ')';
    if (!patched.includes(obolSuccessApplied)) {
        if (!patched.includes(obolSuccess)) {
            throw new Error('Could not find the Obol rarity roll in N.js');
        }
        patched = patched.replaceAll(obolSuccess, obolSuccessApplied);
    }
    // The combine action only reads the first obol; the second slot is just
    // consumed. This relaxes the "both slots filled" requirement.
    const obolTwoReq = '"Blank"!=a.engine.getGameAttribute("ObolEquippedOrder")[2][1]&&"Blank"!=a.engine.getGameAttribute("ObolEquippedOrder")[2][2]';
    const obolTwoReqApplied = '"Blank"!=a.engine.getGameAttribute("ObolEquippedOrder")[2][1]&&(window.__idleonModObolOne||"Blank"!=a.engine.getGameAttribute("ObolEquippedOrder")[2][2])';
    if (!patched.includes(obolTwoReqApplied)) {
        if (!patched.includes(obolTwoReq)) {
            throw new Error('Could not find the Obol combine requirement in N.js');
        }
        patched = patched.replaceAll(obolTwoReq, obolTwoReqApplied);
    }
    // The combine also requires the two obols to be identical. With the
    // one-obol toggle on, the empty second slot is accepted.
    const obolSame = 'a.engine.getGameAttribute("ObolEquippedOrder")[2][1]==a.engine.getGameAttribute("ObolEquippedOrder")[2][2]';
    const obolSameApplied = '(window.__idleonModObolOne||' + obolSame + ')';
    if (!patched.includes(obolSameApplied)) {
        if (!patched.includes(obolSame)) {
            throw new Error('Could not find the Obol identity check in N.js');
        }
        patched = patched.replaceAll(obolSame, obolSameApplied);
    }
    const obolDifferent = 'a.engine.getGameAttribute("ObolEquippedOrder")[2][1]!=a.engine.getGameAttribute("ObolEquippedOrder")[2][2]';
    const obolDifferentApplied = '(!window.__idleonModObolOne&&' + obolDifferent + ')';
    if (!patched.includes(obolDifferentApplied)) {
        if (!patched.includes(obolDifferent)) {
            throw new Error('Could not find the Obol mismatch check in N.js');
        }
        patched = patched.replaceAll(obolDifferent, obolDifferentApplied);
    }
    // Weekly Boss Starbook purchases encode talent index + level in the item
    // amount: "3655" / "3657" + 4 * randomInt(1, 25). The toggle forces the max.
    for (const prefix of ['3655', '3657']) {
        const starbook = `c.asNumber("${prefix}"+4*c.randomInt(1,25))`;
        const starbookApplied = `c.asNumber("${prefix}"+4*(window.__idleonModTalentBookMax?25:c.randomInt(1,25)))`;
        if (!patched.includes(starbookApplied)) {
            if (!patched.includes(starbook)) {
                throw new Error('Could not find the Weekly Starbook purchase in N.js');
            }
            patched = patched.replaceAll(starbook, starbookApplied);
        }
    }
    // Shrines normally only apply on their own map (unless an artifact or
    // the mainframe unlocks them). The toggle removes that restriction.
    const shrineMap = 'a.engine.getGameAttribute("CurrentMap")==a.engine.getGameAttribute("ShrineInfo")[t][0]';
    const shrineMapApplied = '(window.__idleonModShrineAllMaps||' + shrineMap + ')';
    if (!patched.includes(shrineMapApplied)) {
        if (!patched.includes(shrineMap)) {
            throw new Error('Could not find the Shrine map check in N.js');
        }
        patched = patched.replaceAll(shrineMap, shrineMapApplied);
    }
    // Hidden developer chat commands are gated on the Lava_Flame2 name plus a
    // server variable. The toggle bypasses that gate locally.
    const devChat = '"Lava_Flame2"==a.engine.getGameAttribute("DummyList")[1]&&1==t.getServerVarLoad("LavaHacks")';
    const devChatApplied = '(window.__idleonModDevChat||' + devChat + ')';
    if (!patched.includes(devChatApplied)) {
        if (!patched.includes(devChat)) {
            throw new Error('Could not find the developer chat gate in N.js');
        }
        patched = patched.replaceAll(devChat, devChatApplied);
    }
    if (!patched.includes('window.__idleonGame=')) {
        patched = patched.replace(pattern, 'window.__idleonGame=$1;$&');
    }
    return patched;
}

export class CdpClient {
    constructor(webSocketUrl) {
        this.webSocketUrl = webSocketUrl;
        this.nextId = 1;
        this.pending = new Map();
        this.listeners = new Map();
        this.ws = null;
    }

    async connect(timeoutMs = 15000) {
        this.ws = new WebSocketImpl(this.webSocketUrl);

        await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('CDP WebSocket connect timeout')), timeoutMs);
            this.ws.onopen = () => {
                clearTimeout(timer);
                resolve();
            };
            this.ws.onerror = (event) => {
                clearTimeout(timer);
                reject(new Error(`CDP WebSocket error: ${event.message || 'unknown'}`));
            };
        });

        this.ws.onmessage = ({ data }) => {
            let message;
            try {
                message = JSON.parse(data);
            } catch {
                return;
            }

            if (message.id != null && this.pending.has(message.id)) {
                const entry = this.pending.get(message.id);
                this.pending.delete(message.id);
                clearTimeout(entry.timer);
                if (message.error) {
                    entry.reject(new Error(`${message.error.message} (${message.error.code})`));
                } else {
                    entry.resolve(message.result);
                }
                return;
            }

            const handlers = this.listeners.get(message.method);
            if (handlers) {
                for (const handler of [...handlers]) {
                    try {
                        handler(message.params || {});
                    } catch (error) {
                        console.error('[cdp] event handler error:', error);
                    }
                }
            }
        };

        this.ws.onclose = () => {
            for (const entry of this.pending.values()) {
                clearTimeout(entry.timer);
                entry.reject(new Error('CDP connection closed'));
            }
            this.pending.clear();
        };
    }

    on(method, handler) {
        if (!this.listeners.has(method)) {
            this.listeners.set(method, new Set());
        }
        this.listeners.get(method).add(handler);
        return () => this.listeners.get(method)?.delete(handler);
    }

    send(method, params = {}, timeoutMs = 120000) {
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.pending.delete(id);
                reject(new Error(`CDP timeout: ${method}`));
            }, timeoutMs);
            this.pending.set(id, { resolve, reject, timer });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }

    async close() {
        if (this.ws && this.ws.readyState === 1) {
            this.ws.close();
        }
    }
}
