import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { patchGameScript } from '../src/cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));
const source = config.bundle
    .map((relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8'))
    .join('\
\n');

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
const tdSample = 'this._GenINFO[23][1]=this._GenINFO[23][0],this._GenINFO[23][1]=c.asNumber(this._GenINFO[23][1])-1;';
const tdWaveStartSample = 'this._GenINFO[8]=0,this._GenINFO[55]=0,this._GenINFO[51]=1;';
const tdEnemySample = 'a.engine.getGameAttribute("MonsterHP")[0|a.engine.getGameAttribute("dummyMonsterID")]=c.asNumber(a.engine.getGameAttribute("CustomLists").h.WorshipBASEinfos[0|p._customBlock_WorshipStuff("TrialType",a.engine.getGameAttribute("CurrentMap"))][0])*c.asNumber(1);';
const dungRaritySample = 'a.engine.getGameAttribute("NONdummies")[34][0|this._DN2]=Math.min(c.asNumber(a.engine.getGameAttribute("NONdummies")[34][0|this._DN2])+1,c.asNumber(a.engine.getGameAttribute("DungUpg")[3][0|this._DN2]))';
const lootDiceSample = 'q._customBlock_DropSomething("LootDice",1,0,c.randomInt(0,4),5,n.__cast(e.behaviors.getBehavior("ActorEvents_1"),B)._MonsterNODE);';
const flurboRankSample = 'a.engine.getGameAttribute("DungUpg")[5][0|c.asNumber(this._GenINFO[21])]=c.asNumber(a.engine.getGameAttribute("DungUpg")[5][0|c.asNumber(this._GenINFO[21])])+1';
const logStartSkullSample = 'this._GenINFO[54][c.randomInt(0,9)]=1';
const logRoundDealSample = 'e._GenINFO[54][0|c.asNumber(e._DL1[s])]=1;e._DL1=[]}';
const giantExclusionSample = '166!=a.engine.getGameAttribute("CurrentMap")&&43!=a.engine.getGameAttribute("CurrentMap")&&216!=a.engine.getGameAttribute("CurrentMap")&&306!=a.engine.getGameAttribute("CurrentMap")';
const tdWaveSample = '0>=c.asNumber(this._GenINFO[54][r][3])&&(this._GenINFO[54][r][1]=c.asNumber(this._GenINFO[54][r][1])-1,this._GenINFO[54][r][3]=this._GenINFO[54][r][2],this._TRIGGEREDtext="f"+h.string(this._GenINFO[54][r][0]),this._customEvent_WorshipStuff());';
const gameSpeedSample = 'var t=(e=ib.getTimer())-this.lastTime;200<=t&&(t=200)';
const obolSample = '1==c.randomInt(1,Math.round(4+c.asNumber(a.engine.getGameAttribute("ItemDefinitionsGET").h[this._DummyText].h.ID)))?1:0,h.ObolRarities[c.asNumber(a.engine.getGameAttribute("ItemDefinitionsGET").h[this._DummyText].h.ID)+1|0];,"Blank"!=a.engine.getGameAttribute("ObolEquippedOrder")[2][1]&&"Blank"!=a.engine.getGameAttribute("ObolEquippedOrder")[2][2],a.engine.getGameAttribute("ObolEquippedOrder")[2][1]==a.engine.getGameAttribute("ObolEquippedOrder")[2][2],a.engine.getGameAttribute("ObolEquippedOrder")[2][1]!=a.engine.getGameAttribute("ObolEquippedOrder")[2][2]';
const starbookSample = 'c.asNumber("3655"+4*c.randomInt(1,25)),c.asNumber("3657"+4*c.randomInt(1,25))';
const shrineSample = 'a.engine.getGameAttribute("CurrentMap")==a.engine.getGameAttribute("ShrineInfo")[t][0]';
const devChatSample = '"Lava_Flame2"==a.engine.getGameAttribute("DummyList")[1]&&1==t.getServerVarLoad("LavaHacks")';
const patchedScriptSample = patchGameScript(`var Demo = {}; Demo.ApplicationMain = 1;\n${mysteryRoll}\n${mysteryStatChain}\n${gemCostSample}\n${cardTapSample}\n${cardDisplaySample}\n${guildClaimSample}\n${tdSample}\n${tdWaveStartSample}\n${tdEnemySample}\n${dungRaritySample}\n${lootDiceSample}\n${flurboRankSample}\n${logStartSkullSample}\n${logRoundDealSample}\n${giantExclusionSample}\n${starbookSample}\n${tdWaveSample}\n${gameSpeedSample}\n${obolSample}\n${shrineSample}\n${devChatSample}`);
const repatchedScriptSample = patchGameScript(patchedScriptSample);
const legacyCostHookSample = patchGameScript(patchedScriptSample.replace('window.__idleonModFreeGemShop?1:', 'window.__idleonModFreeGemShop?0:'));
const checks = [
    ['runtime exposed', !!api],
    ['features registered', api?.features.length >= 60],
    ['current world detected', api?.getCurrentWorld() === 'W3'],
    ['menu items registered', ['Teleport', 'Give Item', 'Quest Log', 'Skill / Class Levels', 'Inventory Editor', 'Double Money', 'Free Crafting', 'Free Refinery', 'Free Shops', 'Free Gem Shop', 'Limited Specials 99 Stock', 'Free Stamps', 'Free Event Shop Upgrades', 'Free Cauldron Bubbles', 'Free Vials', 'Free Killroy Shop', 'Free Shipment Orders', 'Free Construction', 'Free Salt Licks', 'Free Prayers', 'VIP Max Books', '3D Printer Multiplier', 'Free Menu Levelups', 'Free Kitchen Upgrades', 'Free Breeding Upgrades', 'Fast Breeding Teams', 'Free Atom Collider', 'Fast Sailing', 'Free Crew Upgrades', 'Free Gaming Upgrades', 'Easy Palette Unlocks', 'Free Jade Emporium', 'Free Sneaking Building Upgrades', 'Free Farming Market Upgrades', 'Guaranteed Observations', 'Free Luminous Menagerie', 'Free Candy', 'Free Candy Hours', 'Easy Kills', '100% Upgrade Stone Success', 'Mystery Stone Stat', '6* Cardifier Universal Upgrade', 'Easy Guild Tasks', 'TD Health Always 20', 'TD Free Towers & Upgrades', 'TD Enemies 1 HP', 'TD Restore Charge', '1s Ability Cooldowns', 'Daily Gift Reward', 'Always Roll Rare Plushie', 'Redeem All Gift Codes', 'Free Weekly Boss Shop', 'Weekly Starbooks Max Level', 'Sort Inventory', 'Free Dungeon Items', 'Infinite Dungeon HP & Mana', 'Dungeon Enemies 1 HP', 'Free Dungeon Shops', 'Free Ore Munch Upgrades'].every((name) => api?.getMenu().some((item) => item.name === name)) === true],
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
    ['console commands registered', ['eval', 'giveitem', 'itemmenu', 'questlog', 'quests', 'skillmenu', 'levels', 'inventory', 'inveditor', 'invmenu', 'doublemoney', 'doublecoins', 'freeshop', 'freegemshop', 'gemshopfree', 'ltdstock99', 'limitedstock99', 'freeref', 'freerefinery', 'freestamps', 'freeeventshop', 'freebubbles', 'freevials', 'freekillroy', 'freeshipment', 'freeshipments', 'freeconstruction', 'freesalt', 'freesaltlick', 'freeprayer', 'freeprayers', 'vipbooks', 'vipmaxbooks', 'printermult', 'printmult', 'freemenu', 'freekitchen', 'freebreeding', 'fastteams', 'freeatom', 'fastsailing', 'fastsail', 'freecrew', 'freecaptains', 'freegaming', 'freegamingupg', 'easypalette', 'freepalette', 'freejade', 'freeemporium', 'freesneak', 'freesneaking', 'freeninjaknowledge', 'freemarket', 'freefarmmarket', 'freeexotic', 'freeexoticmarket', 'freeobservations', 'freeobs', 'obs300', 'freemena', 'freemenagerie', 'freecandy', 'freecandyhours', 'candyhours', 'easykills', 'upgestones', 'stone100', 'stonestat', 'mysterystat', 'universalcardifier', 'cardifier6', 'tdhp', 'tdfree', 'tdenemy', 'tdcharge', 'abilitycd', 'fastabilities', 'buff', 'buffmult', 'monsterstatus', 'statusmenu', 'exportsave', 'backupsave', 'infinitefood', 'alwayscrit', 'foodbonus', 'critdmg', 'dmgmult', 'dropmult', 'achievements', 'grantach', 'colosseum', 'colowaves', 'freedivinity', 'freedom', 'maxblessings', 'godblessings', 'instantforge', 'fastforge', 'freeforge', 'maxforge', 'noprayercurses', 'prayercurses', 'companions', 'instantagegg', 'fastbreed', 'instantgenes', 'fastgenes', 'instanttrek', 'fasttrek', 'instantsail', 'fastsailtrips', 'raretreasure', 'sailtreasure', 'artifacts', 'sailartifacts', 'maxchips', 'chips', 'maxmainframe', 'mainframe', 'devchat', 'devcommands', 'maxcaptains', 'captainstats', 'freecaptainroll', 'captainreroll', 'allshrines', 'shrineallmaps', 'freeshrine', 'fastshrines', 'allbribes', 'freebribes', 'freemeals', 'freemeal', 'instantmeals', 'fastcooking', 'instantrift', 'fastrift', 'freep2w', 'cauldronp2w', 'bestkeychains', 'keychainrolls', 'freeroyal', 'royalgfree', 'freesummoning', 'summonupg', 'summonwin', 'winsummon', 'instanttraps', 'autotraps', 'freecompass', 'compassfree', 'alwaystempest', 'tempestform', 'maxfishing', 'fishingtoolkit', 'freedungitems', 'freedungeonitems', 'dunginfinite', 'infinitedung', 'dungenemy1', 'dung1hp', 'dungshops', 'freedungshops', 'freeoremunch', 'oremunch', 'giftreward', 'rareplush', 'giftcodes', 'weeklyshopfree', 'freeweeklyshop', 'starbookmax', 'sortinv', 'sortinventory'].every((name) => api?.getCommands().has(name) === true)],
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
    ['N.js TD health pin hook', patchedScriptSample.includes('this._GenINFO[23][1]=window.__idleonModTdHp?(this._GenINFO[23][0]=20):this._GenINFO[23][0]') && patchedScriptSample.includes('this._GenINFO[23][1]=window.__idleonModTdHp?20:c.asNumber(this._GenINFO[23][1])-1')],
    ['N.js TD enemy 1 HP hook', patchedScriptSample.includes('dummyMonsterID")]=window.__idleonModTdEnemy1?1:c.asNumber')],
    ['N.js TD start wave hook', patchedScriptSample.includes('this._GenINFO[8]=window.__idleonModTdStartWave||0,this._GenINFO[55]=0')],
    ['N.js Dungeon gear max hook', patchedScriptSample.includes('window.__idleonModDungGearMax?c.asNumber(a.engine.getGameAttribute("DungUpg")[3][0|this._DN2]):Math.min(')],
    ['N.js Loot Dice best face hook', patchedScriptSample.includes('DropSomething("LootDice",1,0,window.__idleonModLootDiceMax?4:c.randomInt(0,4)')],
    ['N.js Flurbo star talent max hook', patchedScriptSample.includes('window.__idleonModDungStarMax?50:')],
    ['N.js giant map exclusion hook', patchedScriptSample.includes('(window.__idleonModGiantAllMaps||166!=a.engine.getGameAttribute("CurrentMap")')],
    ['N.js Starbook max level hook', patchedScriptSample.includes('window.__idleonModTalentBookMax?25:c.randomInt(1,25)')],
    ['N.js TD instant wave hook', patchedScriptSample.includes('window.__idleonModTdInstantWave?(function(){for(var g=0;g<200&&0<c.asNumber(this._GenINFO[54][r][1]);g++)')],
    ['N.js game speed hook', patchedScriptSample.includes('var t=((e=ib.getTimer())-this.lastTime)*(window.__idleonModGameSpeed||1);200<=t&&(t=200)')],
    ['N.js Obol success hook', patchedScriptSample.includes('(window.__idleonModObolSuccess||1==c.randomInt(1,Math.round(4+c.asNumber(')],
    ['N.js Obol combine one-obol hook', patchedScriptSample.includes('(window.__idleonModObolOne||"Blank"!=a.engine.getGameAttribute("ObolEquippedOrder")[2][2])')],
    ['N.js Obol identity one-obol hook', patchedScriptSample.includes('(window.__idleonModObolOne||a.engine.getGameAttribute("ObolEquippedOrder")[2][1]==a.engine.getGameAttribute("ObolEquippedOrder")[2][2])')],
    ['N.js Obol mismatch one-obol hook', patchedScriptSample.includes('(!window.__idleonModObolOne&&a.engine.getGameAttribute("ObolEquippedOrder")[2][1]!=a.engine.getGameAttribute("ObolEquippedOrder")[2][2])')],
    ['N.js shrine all-maps hook', patchedScriptSample.includes('(window.__idleonModShrineAllMaps||a.engine.getGameAttribute("CurrentMap")==a.engine.getGameAttribute("ShrineInfo")[t][0])')],
    ['N.js dev chat gate hook', patchedScriptSample.includes('(window.__idleonModDevChat||"Lava_Flame2"==a.engine.getGameAttribute("DummyList")[1]&&1==t.getServerVarLoad("LavaHacks"))')],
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
const menuList = (modMenu?.children || []).flatMap((element) => element.children || []).find((element) => element.id === 'idleon-mod-menu-list')
    || (modMenu?.children || []).find((element) => element.id === 'idleon-mod-menu-list');
const inventoryRoot = body.children.find((element) => element.id === 'idleon-mod-inventory');
const menuNav = (modMenu?.children || [])
    .flatMap((element) => element.children || [])
    .find((element) => element.id === 'idleon-mod-menu-nav')
    || (modMenu?.children || []).find((element) => element.id === 'idleon-mod-menu-nav');
const navLabels = (menuNav?.children || []).map((element) => element.textContent);
const resizeHandle = (modMenu?.children || []).find((element) => element.id === 'idleon-mod-menu-resize');
const topLabels = navLabels.filter((label) => label.startsWith('GLOBAL') || label.startsWith('WORLD'));
const groupOrder = topLabels.map((label) => (label.startsWith('GLOBAL') ? 0 : Number(/WORLD (\d+)/.exec(label)?.[1] || 999)));
const clickNav = (label) => {
    const entry = (menuNav?.children || []).find((element) => String(element.textContent).startsWith(label));
    entry?.dispatchEvent({ type: 'click', stopPropagation() {}, preventDefault() {} });
    return !!entry;
};
const collectText = (rows) => rows.flatMap((row) => {
    const out = [];
    const stack = [row];
    while (stack.length) {
        const element = stack.pop();
        if (element.textContent) {
            out.push(String(element.textContent));
        }
        stack.push(...(element.children || []));
    }
    return out;
});
const world1Clicked = clickNav('WORLD 1');
const world1Text = collectText(menuList?.children || []);
const world3Clicked = clickNav('WORLD 3');
const world3Text = collectText(menuList?.children || []);
checks.push(['F8 toggles mod menu', modMenu?.style.display === 'flex']);
checks.push(['mod menu resize handle', !!resizeHandle]);
checks.push(['inventory editor created', !!inventoryRoot]);
checks.push(['mod menu grouped by world', navLabels.some((label) => label.startsWith('GLOBAL')) && navLabels.some((label) => label.startsWith('WORLD 1')) && navLabels.some((label) => label.startsWith('WORLD 7')) && groupOrder.every((value, index) => index === 0 || value >= groupOrder[index - 1])]);
checks.push(['mod menu category sidebar', (menuNav?.children || []).length > 0]);
checks.push(['mod menu category selection', world1Clicked && world3Clicked && world1Text.includes('Free Stamps') && !world1Text.includes('Free Construction') && world3Text.includes('Free Construction')]);

const activeFeatureNames = new Set((api?.features || []).filter((feature) => typeof feature.active === 'function').map((feature) => feature.name));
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

























