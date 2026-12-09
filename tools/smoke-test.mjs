import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { patchGameScript } from '../src/cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));
const source = config.bundle
    .map((relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8'))
    .join('\n');

function makeElement(tag = 'div') {
    const element = {
        tag,
        style: {},
        children: [],
        _textContent: '',
        append(...children) {
            this.children.push(...children);
        },
        appendChild(child) {
            this.children.push(child);
        },
        remove() {
            this.removed = true;
        },
        _listeners: new Map(),
        addEventListener(type, fn) {
            if (!this._listeners.has(type)) {
                this._listeners.set(type, new Set());
            }
            this._listeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            this._listeners.get(type)?.delete(fn);
        },
        dispatchEvent(event) {
            for (const fn of this._listeners.get(event.type) || []) {
                fn(event);
            }
            return true;
        },
        setAttribute() {},
        getAttribute() {
            return null;
        },
        focus() {},
        value: '',
        scrollTop: 0,
        scrollHeight: 0,
    };
    Object.defineProperty(element, 'textContent', {
        get() {
            return this._textContent;
        },
        set(value) {
            this._textContent = String(value);
            this.children.length = 0;
        },
    });
    return element;
}

const body = makeElement('body');
const documentListeners = new Map();
const document = {
    createElement: makeElement,
    body,
    documentElement: body,
    addEventListener(type, fn) {
        if (!documentListeners.has(type)) {
            documentListeners.set(type, new Set());
        }
        documentListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
        documentListeners.get(type)?.delete(fn);
    },
    dispatch(type, event) {
        for (const fn of documentListeners.get(type) || []) {
            fn(event);
        }
    },
};
const listeners = new Map();
const engine = {
    sceneInitialized: true,
    gameAttributes: { h: { CurrentMap: 100, CustomLists: { h: {} }, ItemDefinitionsGET: { h: {} } } },
    behaviors: { behaviors: [{ script: { _CloudLoadComplete: 1 } }] },
};
engine.gameAttributes.h.CustomLists.h.MTXinfo = [
    [],
    [[], [], [], [], [], [['Timecandy1', 'JUST_ONE,_PLEASE', 'desc', '40', '47', '4', '1', '0']]],
];
const window = {
    __idleonGame: { 'com.stencyl.Engine': { engine } },
    document,
    addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
    },
};

const logs = [];
const consoleStub = {
    log: (...args) => logs.push(args.join(' ')),
    warn: (...args) => logs.push(`WARN ${args.join(' ')}`),
    error: (...args) => logs.push(`ERROR ${args.join(' ')}`),
};

new Function('window', 'document', 'console', source)(window, document, consoleStub);

await new Promise((resolve) => setTimeout(resolve, 400));

const api = window.IdleonMod;
const statusMenu = body.children.find((element) => element.id === 'idleon-mod-status-menu');
const features = api?.features || [];
const activeStatusNames = features
    .filter((feature) => typeof feature.status === 'function' && (typeof feature.active !== 'function' || feature.active(api) !== false))
    .map((feature) => feature.name);
const gatedStatusNames = features
    .filter((feature) => typeof feature.status === 'function' && typeof feature.active === 'function')
    .map((feature) => feature.name);
const mysteryRoll = 's=c.randomInt(1,0|c.asNumber(a.engine.getGameAttribute("DummyList2")[1]))*Math.pow(-1,c.randomInt(1,2))';
const mysteryStatChain = 'this._dummynumber3=c.randomFloatBetween(0,1),.05>this._dummynumber3?this._DummyText2="Weapon_Power":.2>this._dummynumber3?this._DummyText2="STR":.4>this._dummynumber3?this._DummyText2="AGI":.6>this._dummynumber3?this._DummyText2="WIS":.8>this._dummynumber3?this._DummyText2="LUK":.9>this._dummynumber3&&0!=a.engine.getGameAttribute("ItemMap")[0|this._dummynumber].h.UQ1val?(this._DummyText2="UQ1val",a.engine.getGameAttribute("DummyList2")[1]=1):.84>this._dummynumber3&&0!=a.engine.getGameAttribute("ItemMap")[0|this._dummynumber].h.UQ2val?(this._DummyText2="UQ2val",a.engine.getGameAttribute("DummyList2")[1]=1):this._DummyText2="Defence",';
const gemCostSample = 'this._GemCost=Math.round(c.asNumber(a.engine.getGameAttribute("GemItemsPurchased")[0|c.asNumber(this._PurchaseInfoList[4])])*c.asNumber(this._PurchaseInfoList[7])+c.asNumber(this._PurchaseInfoList[3]))';
const cardLvCallSample = 'x._customBlock_RunCodeOfTypeXforThingY("CardLv",""+h.string(this._GenINFO[23]))';
const cardTapSample = 'if("Blank"!=this._GenINFO[23])if(4==' + cardLvCallSample + ')';
const cardDisplaySample =
    '"TAP_HERE_TO_UNEQUIP":(4==' + cardLvCallSample + '&&(e.setFont(c.getFont(544)),e.drawString("R",664,430),0==a.engine.getGameAttribute("OptionsListAccount")[92]&&e.drawString("S",888,434),e.setFont(c.getFont(108)),e.drawString(""+Math.round(c.asNumber(a.engine.getGameAttribute("OptionsListAccount")[92])),851,437)),' +
    '5==' + cardLvCallSample + '&&(e.setFont(c.getFont(544)),e.drawString("0",666,430),0==a.engine.getGameAttribute("OptionsListAccount")[156]&&e.drawString("美",888,434),e.setFont(c.getFont(319)),e.drawString(""+Math.round(c.asNumber(a.engine.getGameAttribute("OptionsListAccount")[156])),852,438)),' +
    '6==' + cardLvCallSample + '&&(e.setFont(c.getFont(544)),e.drawString("材",666,430),0==a.engine.getGameAttribute("OptionsListAccount")[602]&&e.drawString("美",888,434),e.setFont(c.getFont(319)),e.drawString(""+Math.round(c.asNumber(a.engine.getGameAttribute("OptionsListAccount")[602])),852,438))';
const guildClaimSample = 'p._customBlock_contributeGP(Math.round(c.asNumber(this._DummyList3[2]))),';
const logStartSkullSample = 'this._GenINFO[54][c.randomInt(0,9)]=1';
const logRoundDealSample = 'e._GenINFO[54][0|c.asNumber(e._DL1[s])]=1;e._DL1=[]}';
const patchedScriptSample = patchGameScript(`var Demo = {}; Demo.ApplicationMain = 1;\n${mysteryRoll}\n${mysteryStatChain}\n${gemCostSample}\n${cardTapSample}\n${cardDisplaySample}\n${guildClaimSample}\n${logStartSkullSample}\n${logRoundDealSample}`);
const repatchedScriptSample = patchGameScript(patchedScriptSample);
const legacyCostHookSample = patchGameScript(patchedScriptSample.replace('window.__idleonModFreeGemShop?1:', 'window.__idleonModFreeGemShop?0:'));
const checks = [
    ['runtime exposed', !!api],
    ['features registered', api?.features.length >= 60],
    ['current world detected', api?.getCurrentWorld() === 'W3'],
    ['menu items registered', ['Teleport', 'Give Item', 'Quest Log', 'Paid Bundles', 'Skill / Class Levels', 'Inventory Editor', 'Double Money', 'Free Crafting', 'Free Refinery', 'Free Shops', 'Free Gem Shop', 'Limited Specials 99 Stock', 'Free Stamps', 'Free Event Shop Upgrades', 'Free Cauldron Bubbles', 'Free Vials', 'Free Killroy Shop', 'Free Shipment Orders', 'Free Construction', 'Free Salt Licks', 'Free Prayers', 'VIP Max Books', '3D Printer Multiplier', 'Free Menu Levelups', 'Free Kitchen Upgrades', 'Free Breeding Upgrades', 'Fast Breeding Teams', 'Free Atom Collider', 'Fast Sailing', 'Free Crew Upgrades', 'Free Gaming Upgrades', 'Easy Palette Unlocks', 'Free Jade Emporium', 'Free Sneaking Building Upgrades', 'Free Farming Market Upgrades', 'Guaranteed Observations', 'Free Luminous Menagerie', 'Free Candy', 'Free Candy Hours', 'Easy Kills', '100% Upgrade Stone Success', 'Mystery Stone Stat', '6* Cardifier Universal Upgrade', 'Easy Guild Tasks'].every((name) => api?.getMenu().some((item) => item.name === name)) === true],
    ['world-scoped menu filtering',
        api?.getVisibleMenu('W1').some((item) => item.name === 'Free Stamps') === true &&
        api?.getVisibleMenu('W1').some((item) => item.name === 'Free Event Shop Upgrades') === true &&
        api?.getVisibleMenu('W1').every((item) => item.name !== 'Free Killroy Shop') === true &&
        api?.getVisibleMenu('W2').some((item) => item.name === 'Free Killroy Shop') === true &&
        api?.getVisibleMenu('W2').some((item) => item.name === 'Free Cauldron Bubbles') === true &&
        api?.getVisibleMenu('W2').some((item) => item.name === 'Free Vials') === true &&
        api?.getVisibleMenu('W2').every((item) => item.name !== 'Free Construction') === true &&
        api?.getVisibleMenu('W3').some((item) => item.name === 'Free Construction') === true &&
        api?.getVisibleMenu('W3').some((item) => item.name === 'Free Refinery') === true &&
        api?.getVisibleMenu('W3').some((item) => item.name === 'Free Atom Collider') === true &&
        api?.getVisibleMenu('W3').every((item) => item.name !== 'Fast Breeding Teams') === true &&
        api?.getVisibleMenu('W4').some((item) => item.name === 'Fast Breeding Teams') === true &&
        api?.getVisibleMenu('W4').every((item) => item.name !== 'Free Atom Collider') === true &&
        api?.getVisibleMenu('W4').every((item) => item.name !== 'Free Killroy Shop') === true &&
        api?.getVisibleMenu('W5').some((item) => item.name === 'Fast Sailing') === true &&
        api?.getVisibleMenu('W5').some((item) => item.name === 'Free Crew Upgrades') === true &&
        api?.getVisibleMenu('W5').some((item) => item.name === 'Free Gaming Upgrades') === true &&
        api?.getVisibleMenu('W5').some((item) => item.name === 'Easy Palette Unlocks') === true &&
        api?.getVisibleMenu('W5').every((item) => item.name !== 'Free Construction') === true &&
        api?.getVisibleMenu('W6').some((item) => item.name === 'Free Jade Emporium') === true &&
        api?.getVisibleMenu('W6').some((item) => item.name === 'Free Sneaking Building Upgrades') === true &&
        api?.getVisibleMenu('W6').some((item) => item.name === 'Free Farming Market Upgrades') === true &&
        api?.getVisibleMenu('W6').every((item) => item.name !== 'Fast Sailing') === true &&
        api?.getVisibleMenu('W7').some((item) => item.name === 'Guaranteed Observations') === true &&
        api?.getVisibleMenu('W7').some((item) => item.name === 'Free Luminous Menagerie') === true &&
        api?.getVisibleMenu('W7').every((item) => item.name !== 'Free Stamps') === true],
    ['world matcher', api?.matchesWorld({ world: 'W3' }, 'W4') === false && api?.matchesWorld({ world: 'W3' }, 'W3') === true],
    ['overlays created', body.children.length >= 6],
    ['status menu created', !!statusMenu],
    ['only active status sections', activeStatusNames.length === 0],
    ['toggle sections are gated', ['Free Crafting', 'Free Refinery', 'Free Shops', 'Free Gem Shop', 'Limited Specials 99 Stock', 'Free Stamps', 'Free Event Shop Upgrades', 'Free Cauldron Bubbles', 'Free Vials', 'Free Killroy Shop', 'Free Shipment Orders', 'Free Construction', 'Free Salt Licks', 'Free Prayers', 'VIP Max Books', '3D Printer Multiplier', 'Free Menu Levelups', 'Free Kitchen Upgrades', 'Free Breeding Upgrades', 'Fast Breeding Teams', 'Free Atom Collider', 'Fast Sailing', 'Free Crew Upgrades', 'Free Gaming Upgrades', 'Easy Palette Unlocks', 'Free Jade Emporium', 'Free Sneaking Building Upgrades', 'Free Farming Market Upgrades', 'Guaranteed Observations', 'Free Luminous Menagerie', 'Free Candy', 'Easy Kills', '6* Cardifier Universal Upgrade', 'Easy Guild Tasks'].every((name) => gatedStatusNames.includes(name))],
    ['no standalone panels', body.children.every((element) => !String(element.id || '').startsWith('idleon-mod-panel-'))],
    ['console commands registered', ['eval', 'giveitem', 'itemmenu', 'questlog', 'quests', 'bundles', 'skillmenu', 'levels', 'inventory', 'inveditor', 'invmenu', 'doublemoney', 'doublecoins', 'freeshop', 'freegemshop', 'gemshopfree', 'ltdstock99', 'limitedstock99', 'freeref', 'freerefinery', 'freestamps', 'freeeventshop', 'freebubbles', 'freevials', 'freekillroy', 'freeshipment', 'freeshipments', 'freeconstruction', 'freesalt', 'freesaltlick', 'freeprayer', 'freeprayers', 'vipbooks', 'vipmaxbooks', 'printermult', 'printmult', 'freemenu', 'freekitchen', 'freebreeding', 'fastteams', 'freeatom', 'fastsailing', 'fastsail', 'freecrew', 'freecaptains', 'freegaming', 'freegamingupg', 'easypalette', 'freepalette', 'freejade', 'freeemporium', 'freesneak', 'freesneaking', 'freeninjaknowledge', 'freemarket', 'freefarmmarket', 'freeexotic', 'freeexoticmarket', 'freeobservations', 'freeobs', 'obs300', 'freemena', 'freemenagerie', 'freecandy', 'freecandyhours', 'candyhours', 'easykills', 'upgestones', 'stone100', 'stonestat', 'mysterystat', 'universalcardifier', 'cardifier6'].every((name) => api?.getCommands().has(name) === true)],
    ['log buffer populated', api?.getLog().length > 0],
    ['engine reachable', api?.getEngine() === engine],
    ['gga reachable', !!api?.getGGA()],
    ['N.js exposes game namespace', patchedScriptSample.includes('window.__idleonGame=Demo')],
    ['N.js Mystery roll hook', patchedScriptSample.includes('window.__idleonModMysteryMaxPositive?(0|c.asNumber')],
    ['N.js Mystery stat hook', patchedScriptSample.includes('window.__idleonModMysteryStat?(this._DummyText2=')],
    ['N.js Gem Shop cost hook', patchedScriptSample.includes('this._GemCost=window.__idleonModFreeGemShop?1:Math.round(')],
    ['legacy 0-cost Gem Shop hook upgrades to 1', legacyCostHookSample.includes('window.__idleonModFreeGemShop?1:Math.round(') && !legacyCostHookSample.includes('window.__idleonModFreeGemShop?0:Math.round(')],
    ['N.js universal cardifier tap hook', patchedScriptSample.includes('window.__idleonModUniversalCardifier&&5==x._customBlock_RunCodeOfTypeXforThingY("CardLv"')],
    ['N.js universal cardifier display hook', patchedScriptSample.includes('"TAP_HERE_TO_UNEQUIP":(window.__idleonModUniversalCardifier') && patchedScriptSample.includes('e.drawString("材",666,430)')],
    ['N.js guild task multiplier hook', patchedScriptSample.includes('window.__idleonModGuildPointsMulti||1')],
    ['N.js Gaming Log start deal hook', patchedScriptSample.includes('this._GenINFO[54][c.randomInt(0,9)]=window.__idleonModNoSkullCards?0:1')],
    ['N.js Gaming Log stops after round 10', patchedScriptSample.includes('e._GenINFO[54][0|c.asNumber(e._DL1[s])]=window.__idleonModNoSkullCards&&11>e._GenINFO[52]?0:1') && patchedScriptSample.includes('window.__idleonModNoSkullCards&&11<=e._GenINFO[52]&&(window.__idleonModNoSkullCards=!1)')],
    ['N.js patch is idempotent', repatchedScriptSample === patchedScriptSample],
    ['Mystery stat selector registered', api?.getMenu().some((item) => item.name === 'Mystery Stone Stat' && item.control === 'select' && item.options?.some((option) => option.value === 'STR')) === true],
];

const stoneToggle = api?.getCommands().get('stone100');
const stoneFeature = features.find((feature) => feature.name === '100% Upgrade Stone Success');
if (stoneToggle && stoneFeature) {
    const statToggle = api.getCommands().get('stonestat');
    stoneToggle.handler();
    const enabledFlag = window.__idleonModMysteryMaxPositive === true && stoneFeature.active(api) === true;
    if (statToggle) statToggle.handler('STR');
    const chosenStat = window.__idleonModMysteryStat === 'STR';
    if (statToggle) statToggle.handler('random');
    stoneToggle.handler();
    const disabledFlag = window.__idleonModMysteryMaxPositive === false &&
        window.__idleonModMysteryStat === '' &&
        stoneFeature.active(api) === false;
    checks.push(['Mystery hooks follow toggle and stat choice', enabledFlag && chosenStat && disabledFlag]);
}

const gemFreeToggle = api?.getCommands().get('freegemshop');
const gemFreeFeature = features.find((feature) => feature.name === 'Free Gem Shop');
if (gemFreeToggle && gemFreeFeature) {
    const stockToggle = api.getCommands().get('ltdstock99');
    const stockFeature = features.find((feature) => feature.name === 'Limited Specials 99 Stock');
    const limitedItem = engine.gameAttributes.h.CustomLists.h.MTXinfo[1][5][0];
    gemFreeToggle.handler();
    const freeOn = window.__idleonModFreeGemShop === true && gemFreeFeature.active(api) === true;
    if (stockToggle) stockToggle.handler();
    const stockOn = stockFeature.active(api) === true && Number(limitedItem[5]) === 99;
    if (stockToggle) stockToggle.handler();
    const stockOff = stockFeature.active(api) === false && Number(limitedItem[5]) === 4;
    gemFreeToggle.handler();
    const freeOff = window.__idleonModFreeGemShop === false && gemFreeFeature.active(api) === false;
    checks.push(['Gem Shop toggles drive hooks and stock', freeOn && stockOn && stockOff && freeOff]);
}

const cardifierToggle = api?.getCommands().get('universalcardifier');
const cardifierFeature = features.find((feature) => feature.name === '6* Cardifier Universal Upgrade');
if (cardifierToggle && cardifierFeature) {
    cardifierToggle.handler();
    const cardifierOn = window.__idleonModUniversalCardifier === true && cardifierFeature.active(api) === true;
    cardifierToggle.handler();
    const cardifierOff = window.__idleonModUniversalCardifier === false && cardifierFeature.active(api) === false;
    checks.push(['Universal 6* Cardifier toggle drives hook', cardifierOn && cardifierOff]);
}

let closeRequests = 0;
window.__idleonCloseRequest = () => {
    closeRequests++;
};
const appCloseButton = { closest: (selector) => (selector === '.closeButton' ? appCloseButton : null) };
document.dispatch('click', { target: { closest: () => null } });
document.dispatch('click', { target: appCloseButton });
checks.push(['app close button asks launcher to close', closeRequests === 1 && logs.includes('[idleon-mod] close requested')]);

let hiddenKeyupStops = 0;
const hiddenKeyupEvent = {
    key: 'ArrowRight',
    stopPropagation() {
        hiddenKeyupStops++;
    },
    preventDefault() {},
};
for (const keyup of listeners.get('keyup') || []) {
    keyup(hiddenKeyupEvent);
}
checks.push(['hidden menus do not swallow keyup', hiddenKeyupStops === 0]);

const fakeKeyEvent = {
    key: 'F7',
    code: 'F7',
    stopPropagation() {},
    preventDefault() {},
};
for (const keydown of listeners.get('keydown') || []) {
    keydown(fakeKeyEvent);
}
checks.push(['F7 toggles status menu', statusMenu?.style.display === 'flex']);

const fakeF8Event = {
    key: 'F8',
    code: 'F8',
    stopPropagation() {},
    preventDefault() {},
};
for (const keydown of listeners.get('keydown') || []) {
    keydown(fakeF8Event);
}
const modMenu = body.children.find((element) => element.id === 'idleon-mod-menu');
const menuList = (modMenu?.children || []).find((element) => element.id === 'idleon-mod-menu-list');
const inventoryRoot = body.children.find((element) => element.id === 'idleon-mod-inventory');
const menuChildren = menuList?.children || [];
const groupHeaderElements = menuChildren
    .filter((element) => element.children.length === 0 && /^[▾▸] /.test(element.textContent));
const groupHeaders = groupHeaderElements.map((element) => element.textContent);
const menuLabels = groupHeaders.map((label) => label.replace(/^[▾▸] /, ''));
for (const heading of groupHeaderElements) {
    heading.dispatchEvent({
        type: 'click',
        stopPropagation() {},
        preventDefault() {},
    });
}
const expandedChildren = menuList?.children || [];
const expandedHeaders = expandedChildren
    .filter((element) => element.children.length === 0)
    .map((element) => element.textContent)
    .filter((label) => /^[▾▸] /.test(label));
const tickboxes = expandedChildren.flatMap((element) => element.children).filter((element) => ['☑', '☐'].includes(element.textContent));
const resizeHandle = (modMenu?.children || []).find((element) => element.id === 'idleon-mod-menu-resize');
const groupOrder = menuLabels.map((label) => (label.startsWith('GLOBAL') ? 0 : Number(/WORLD (\d+)/.exec(label)?.[1] || 999)));
checks.push(['F8 toggles mod menu', modMenu?.style.display === 'flex']);
checks.push(['mod menu resize handle', !!resizeHandle]);
checks.push(['inventory editor created', !!inventoryRoot]);
checks.push(['mod menu grouped by world', menuLabels.some((label) => label.startsWith('GLOBAL')) && menuLabels.some((label) => label.startsWith('WORLD 1')) && menuLabels.some((label) => label.startsWith('WORLD 7')) && groupOrder.every((value, index) => index === 0 || value >= groupOrder[index - 1])]);
checks.push(['mod menu categories start minimized', groupHeaders.length > 0 && groupHeaders.every((label) => label.startsWith('▸ '))]);
checks.push(['mod menu categories collapsible', expandedHeaders.length === groupHeaders.length && expandedHeaders.every((label) => label.startsWith('▾ '))]);
const activeFeatureNames = new Set((api?.features || []).filter((feature) => typeof feature.active === 'function').map((feature) => feature.name));
const expectedTickboxes = (api?.getMenu() || []).filter((item) => activeFeatureNames.has(item.name)).length;
checks.push(['mod menu tickboxes', tickboxes.length === expectedTickboxes && tickboxes.every((box) => box.textContent === '☐')]);
checks.push(['stay-open actions marked', (api?.getMenu() || []).find((item) => item.name === 'Double Money')?.keepOpen === true]);
checks.push(['overlay registry available', typeof api?.registerOverlay === 'function' && typeof api?.hideOverlays === 'function' && typeof api?.getOpenOverlays === 'function']);

let overlayHidden = false;
api?.registerOverlay('__smoke_test_overlay', {
    hide() {
        overlayHidden = true;
    },
    isVisible() {
        return !overlayHidden;
    },
});
const hiddenOverlays = api?.hideOverlays() || [];
checks.push(['overlays close on demand', overlayHidden && hiddenOverlays.includes('__smoke_test_overlay') && !(api?.getOpenOverlays() || []).includes('__smoke_test_overlay')]);

let visibleKeyDownStops = 0;
let visibleKeyupStops = 0;
const movementKeyDown = {
    key: 'ArrowRight',
    stopPropagation() {
        visibleKeyDownStops++;
    },
    preventDefault() {},
};
const movementKeyup = {
    key: 'ArrowRight',
    stopPropagation() {
        visibleKeyupStops++;
    },
    preventDefault() {},
};
for (const keydown of listeners.get('keydown') || []) {
    keydown(movementKeyDown);
}
for (const keyup of listeners.get('keyup') || []) {
    keyup(movementKeyup);
}
checks.push(['open menus block movement keydown', visibleKeyDownStops > 0]);
checks.push(['open menus do not swallow keyup', visibleKeyupStops === 0]);

function descendants(element) {
    const found = [];
    for (const child of element.children || []) {
        found.push(child, ...descendants(child));
    }
    return found;
}
const closeButton = descendants(modMenu || {}).find((element) => element.textContent === '×');
let closeStops = 0;
if (closeButton) {
    closeButton.dispatchEvent({
        type: 'pointerdown',
        button: 0,
        stopPropagation() {
            closeStops++;
        },
        preventDefault() {},
    });
}
checks.push(['mod menu close button hides immediately', !!closeButton && modMenu?.style.display === 'none' && closeStops > 0]);

api?.dispose();
checks.push(['dispose removes overlays', body.children.every((element) => element.removed === true)]);

let failed = false;
for (const [name, ok] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
    if (!ok) failed = true;
}
if (failed) {
    console.log(logs.join('\n'));
    process.exitCode = 1;
}
