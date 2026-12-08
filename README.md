# IdleOn Steam Mod

A zero-dependency (no `npm install` required) starter kit for making mods for the **Steam** version of Legends of Idleon. It launches the game with Chrome DevTools access, patches `N.js` to expose the game's internal Haxe namespace, and injects your mod code into the game context.

## Requirements

- Windows with Steam + Legends of Idleon installed
- Node.js is **optional**: `Launch.bat` uses it when present, and otherwise runs the launcher on the Node runtime bundled with the game

## Quick start

Double-click **`Launch.bat`**. It starts IdleOn with the mods, or attaches if the game is already running with debugging enabled.

On first launch, the launcher asks you to locate `LegendsOfIdleon.exe` and saves the choice to `config.json` (or to your user config for the single-file EXE). Standard Steam install folders are detected automatically, so the dialog only appears when the game is somewhere else.

No Node.js installation is needed — if `node` is not found, the batch file runs `launcher.mjs` through the game's own Electron runtime (`LegendsOfIdleon.exe` with `ELECTRON_RUN_AS_NODE=1`). The launcher removes that flag before starting the game window.

If you do have Node.js 22+ installed and prefer the command line:

```powershell
node launcher.mjs
```

(`npm start` does the same thing.) The batch file checks `PATH` and the default `C:\Program Files\nodejs` install, and pauses with a readable message if something goes wrong.

Double-click **`Attach.bat`** (or run `node launcher.mjs --attach`) to attach without touching an already-running, debug-enabled game.

This folder is portable: copy it anywhere, keep `N.js` out of the copy if you like, and double-click `Launch.bat`.

## Single-file EXE

Run `npm run build:exe` (or `node tools/build-exe.mjs`) to create **`IdleOnMod.exe`** in the parent folder, next to `IdleMM` (for example `D:\IdleGit\IdleOnMod.exe`). The EXE contains the launcher, all feature files, and a default `config.json` in one self-extracting Windows package. Double-clicking it extracts to a temporary folder and starts the mods exactly like `Launch.bat`; it uses an installed Node.js when available and otherwise falls back to the Node runtime bundled with the game. The first-run game-location choice is stored in `%LOCALAPPDATA%\IdleOnMod\config.json`, so later EXE launches do not ask again. No game files are modified.

Close IdleOn fully before a fresh launch — the debugging flag can only be applied at process start. The launcher reloads the game page once so the patched `N.js` is definitely used (disable with `reloadOnStart: false`). Clicking the game's title-bar **X** now reliably closes the game process through the launcher (the game's own close handler can be ignored in some sessions), and the launcher exits with it, so no hidden launcher process is left behind.

Press **F7** to open the mod status menu. It lists modular toggles and sections for mods that are currently active; no separate top-left status boxes are shown.

## How it works

1. The launcher starts `LegendsOfIdleon.exe` with `--remote-debugging-port=9222 --remote-allow-origins=*`.
2. It connects over the Chrome DevTools Protocol (CDP).
3. It intercepts the `N.js` response and changes the first `A.ApplicationMain = ...` hook to also assign `window.__idleonGame = A`. This exposes the game's whole Haxe module namespace without modifying any game files.
4. `src/mod-runtime.js` waits for the engine and cloud load, then starts every registered feature.
5. Feature files under `mods/` register with `IdleonMod.feature(...)`.

`N.js` in this folder is a **reference copy** of the game script. It is not modified or served by the launcher. Use it to search for game functions and attribute names.

## Teleport feature

The `mods/teleport.js` feature adds these console commands (open the console with **F9**):

| Command | Example | Description |
| --- | --- | --- |
| `tp <name>` | `tp Spore Meadows` | Teleport to a map by display or internal name (case-insensitive) |
| `tp <id>` | `tp 12` | Teleport to a map by numeric ID (e.g. `0` = Town, `307` = late-game) |
| `maps [filter]` | `maps desert` | List maps, optionally filtered by name |
| `whereami` | `whereami` | Show the current map name and ID |

Map names support flexible matching — underscores and spaces are equivalent, and partial matches work (`tp spore` finds `Spore_Meadows`). If multiple maps match, the best one is used and alternatives are logged.

Teleportation uses the game's own `_customBlock_Teleport` function from `scripts.ActorEvents_189`, so it performs the same cleanup and scene transition as the in-game teleport system.

**Mod menu & map browser:** press **F8** to open the mod menu. It uses a larger, searchable layout with every setting grouped by world; type in the search box to filter by name, description, or world, then click anywhere on a row (the tickbox or the white label text) to toggle a setting or open a tool. Numeric settings use their input field instead. Every **world category starts minimized**; click a heading to expand just that group (the change lasts until the next reload), so the menu itself never closes or shrinks when you click a category. Hold **Shift** while the game loads to auto-open the F8 menu; otherwise it stays hidden until you press F8. Drag the **title bar** to move the menu, or drag the **lower-right corner** to resize it; the size and position are remembered for the next time you open it. Select **Teleport** to open a clickable list of all maps — type in the filter box to narrow it down, then click a map to teleport there. Pressing **F8 while a submenu is open** closes that submenu and brings the mod menu back instead of stacking a second window. **Double Money** runs in place and leaves the menu open, so it can be clicked repeatedly. **Esc**, the **×** button, or F8 closes the windows. Submenus (**Teleport**, **Give Item**, **Skill / Class Levels**, **Inventory Editor**) have a **‹ Back** button that closes the submenu and returns to the mod menu. Enabled toggles are remembered in `localStorage` (`idleon-mod-enabled-toggles`) and switched back on automatically after a reload or hot-reload. If a toggle needs a scene object that is not loaded yet (for example the anvil), the request stays queued and retries when you change maps. The menu is in `mods/mod-menu.js` and the map list is in `mods/map-browser.js`. Closed overlays do not swallow keyup/keypress events, so opening a menu while holding a movement key will not leave your character walking nonstop.

Features can add their own menu entries with `api.menu(name, handler, description, options)`; pass `{ keepOpen: true }` to run an action without closing the menu.

**World filtering:** settings and menu entries can declare `{ world: 'W3' }` or `{ worlds: ['W2', 'W3'] }`. Worlds are derived from the current map ID in 50-map blocks: `0–49 = W1`, `50–99 = W2`, `100–149 = W3`, `150–199 = W4`, `200–249 = W5`, `250–299 = W6`, `300–349 = W7`. The **F8 menu shows every setting at once**, sorted into `GLOBAL`, `WORLD 1`, `WORLD 2`, … sections; all sections start minimized and you click a heading to expand it, and toggles are clickable `☑`/`☐` tickboxes and stay open while you click them. Numeric settings such as **3D Printer Multiplier** use a number input instead of a tickbox. The F7 status menu and `help` command remain filtered to the current world, while unscoped entries are global.

**Status menu:** press **F7** to open a single overlay that replaces the old top-left status boxes. Features with a `menuToggle` get a clickable `☑`/`☐` row at the top; the rest of the menu only shows mods that are currently active and available in the current world. **F7** or **Esc** closes it. A feature can contribute a section by defining `status()` and optionally `active()`; the section is skipped when `active()` returns false.

## Give Item

Select **Give Item** in the F8 menu (or run `giveitem` / `itemmenu` in the F9 console) to open a searchable item browser. Type in the filter box to search by display name, internal item ID, numeric ID, or item type, set an **Amount** (or use the `1`, `10`, `100`, `1K`, `10K` quick buttons), then click an item to add it to your bags. Each row shows the item name, type badge, and numeric ID, and the list is scrollable and shows up to 1,000 matches at a time. The footer confirms the last amount added, and `Esc` closes the window. It uses the game's own item-grant function from `scripts.ActorEvents_124` (with a `scripts.ActorEvents_266` fallback), so COIN, Experience items, obols, and stack limits follow normal in-game rules while still being client-side only. Implemented in `mods/give-item.js`.

## Skill / Class Levels

Select **Skill / Class Levels** in the F8 menu (or run `skillmenu` / `levels` in the F9 console) to open a grid styled like the in-game Skill info page: each class or skill is shown with its own game icon (read straight from the embedded asset bundle) plus its current level. **Click** a tile to add **1 level**; **Shift+Click** adds **10 levels** at once. Each change calls the game's level-up post effects and recalculates the next EXP requirement, and the grid updates immediately. The window stays open so you can level several skills, and `Esc` (or the `×` button) closes it. Implemented in `mods/skill-levels.js`.

These are client-side changes only. The server may correct inventory or levels on reconnect, so back up your save before experimenting.

## Inventory Editor

Select **Inventory Editor** in the F8 menu (or run `inventory` / `inveditor` / `invmenu` in the F9 console) to open a grid of every carried inventory slot. Click a slot to select it, then:

- type a new **Stack size** and press **Set Stack** to change the quantity,
- press **Delete** to clear the slot, or
- press **Add Item…** (or click an empty slot) to open the searchable item picker, choose an amount, and click an item to place it in that slot.

The footer shows your current money, a **Double Money** button that doubles the local `Money` value, and a **20k Statues** button that adds 20,000 to the stack of every `EquipmentStatues*` item (creating the stack in a free slot if needed). The same actions are available as the **Double Money** / **Give 20000 of Each Statue** F8 rows and the `doublemoney` / `doublecoins` / `statues` / `20kstatues` console commands. Everything is client-side only; the server may correct inventory or coins after a reload, so back up your save before experimenting. Implemented in `mods/inventory-editor.js`.

## Free Crafting

Select **Free Crafting** from the F8 menu (or use the `freecraft` console command) to toggle free anvil crafting. When enabled:

- All anvil recipes are unlocked (`AnvilCraftStatus` entries set to available)
- All crafting material costs are zeroed (`_ItemToCraftCostsAMOUNTS`)

Note: this only affects the **local client** — the server still tracks your actual inventory and may reject or correct crafting results on reconnect. Use for local experimentation only, and back up your save. Implemented in `mods/free-craft.js`.

## Free Shops

Select **Free Shops** from the F8 menu (or use the `freeshop` console command) to toggle free prices in all NPC shops. When enabled, the game's central `BuyPrice` lookup returns `0`, so displayed costs and purchase checks use zero coins. Normal shop stock limits still apply.

Like the other features, this is local/client-side only and may be corrected by the server on reconnect. Implemented in `mods/free-shop.js`.

## Gem Shop

Select **Free Gem Shop** from the F8 menu (or use `freegemshop` / `gemshopfree`) to make every Gem Shop item cost `1` gem. The game rejects zero-cost Gem Shop purchases, so the toggle uses `1` instead. The same in-memory `N.js` hook covers the displayed cost, the purchase-button availability check, and the actual gem deduction, so the shop shows `COST: 1` while the toggle is on.

Select **Limited Specials 99 Stock** (or use `ltdstock99` / `limitedstock99`) to set every item on the Gem Shop's **SPECIALS > Limited Specials** page to `99` stock. The game will keep showing `YOU_HAVE_BOUGHT: x/99`, and the stock values are re-applied if the page refreshes. Turning either toggle off restores the original costs/stock. These changes save normally and are not reverted by the server. Implemented in `mods/gem-shop.js` with the cost hook applied by the launcher.

## Free Refinery

Select **Free Refinery** from the F8 menu (or use the `freeref` / `freerefinery` console command) to toggle free refinery material costs. The refinery is in **World 3 Town** (map ID **100**, `Frostbite_Towndra`). When enabled:

- `CostsMulti` returns `0`, so no materials are required for a cycle
- The **Combustion**, **Synthesis**, and **Polymerization** cycles (tabs 0–2) each take **1 second**
- Rank-up rules and the other refinery tabs are unchanged

This is local/client-side only and may be corrected by the server on reconnect. Implemented in `mods/free-refinery.js`.

## World-specific settings

The **F8** menu shows all of these together, grouped by world. Toggles are clickable tickboxes, so you can enable several without closing the menu. Toggles persist in `localStorage` and are re-applied after reload. The current bundle registers **70 features** and exposes **59 F8 menu entries**.

| World | F8 menu entry | Command | Effect |
| --- | --- | --- | --- |
| W1 | Free Stamps | `freestamps` / `freestamp` | Stamp upgrade costs return `[type, 0]` for both money and material stamps |
| W1 | Free Event Shop Upgrades | `freeeventshop` / `freeevent` | All `NinjaInfo[39]` upgrade costs are `0`; real purchase side effects still run |
| W2 | Free Cauldron Bubbles | `freebubbles` | Bubble upgrade costs (tabs 0–3) return `0` |
| W2 | Free Vials | `freevials` / `freevial` | Locked vials start at level `1`, and all vial upgrade costs return `0` |
| W2 | Free Killroy Shop | `freekillroy` | Skull costs become `0`, and the 400-gem extra slot is unlocked without spending gems |
| W2 | Free Shipment Orders | `freeshipment` / `freeshipments` | Delivery orders require `0` items; gold/silver pen costs are refunded |
| W3 | Free Construction | `freeconstruction` | `TowerSaltCost` and `TowerMatCost` return `0` |
| W3 | Free Salt Licks | `freesalt` / `freesaltlick` | All Salt Lick base costs are zeroed |
| W3 | Free Prayers | `freeprayer` / `freeprayers` | `PrayerCost` returns `0` |
| W3 | VIP Max Books | `vipbooks` / `vipmaxbooks` | VIP Bookshelf talent books always roll at the current max level |
| W3 | 3D Printer Multiplier | `printermult 10` / `printmult 10` | Multiply the 3D Printer production rate; set the value with the F8 number input |
| W3 | Free Atom Collider | `freeatom` | `AtomCost` returns `0` |
| W3 | Free Bubba Upgrades | `freebubba` | Bubba's Arctic Market `UpgCost` returns `0` |
| W3 | Giant Monsters Always Spawn | `giantmobs` / `giants` | Every eligible `GiantMob` spawn roll succeeds (maps 166, 43, 216, and 306 still never roll giants) |
| W3 | W3 Death Note HUD | `deathnote` / `deathnotehud` | Shows a top-right skull/rank/kill-count panel while you are in Frostbite Tundra (map 100) |
| W4 | Free Menu Levelups | `freemenu` | Cooking meal menu level costs return `0` |
| W4 | Free Kitchen Upgrades | `freekitchen` | Kitchen spice upgrade quantities return `0` |
| W4 | Free Breeding Upgrades | `freebreeding` | `PetUpgCostREAL` returns `0` |
| W4 | Fast Breeding Teams | `fastteams` | All team areas use area 1's `TotalTrekkingREQ` / `TotalTrekkingHR` timing |
| W4 | Breeding Teams Share Health | `sharehealth` | Team areas 2+ report the first team's `TotalHP` |
| W4 | Dungeon Star Talents Max Rank | `maxstartalents` / `dungeontalents` | Every Dungeon star talent is kept at rank 50 while enabled |
| W4 | Free Arcade Gold Ball Shop | `freearcade` / `freegoldball` | Dungeon `ArcadeCost` returns `0` gold balls |
| W5 | Fast Sailing | `fastsailing` / `fastsail` | Every trip, including return and cloud trips, takes about one minute |
| W5 | Free Crew Upgrades | `freecrew` / `freecaptains` | Boat upgrades, extra captain slots, and captain purchases cost `0` |
| W5 | Free Gaming Upgrades | `freegaming` / `freegamingupg` | Gaming upgrade costs return `0` |
| W5 | Easy Palette Unlocks | `easypalette` / `freepalette` | Gaming Palette luck is boosted so colours unlock and level quickly |
| W5 | Free Cavern 16 Upgrades | `freecavern16` / `freeholeupg` | Cavern 16 (`Cglunko_upgCost`) upgrades cost `0` while you are on map 216 |
| W6 | Free Jade Emporium | `freejade` / `freeemporium` | Jade Emporium purchases cost `0` |
| W6 | Free Sneaking Building Upgrades | `freesneak` / `freesneaking` / `freeninjaknowledge` | Sneaking/Ninja Knowledge building upgrades cost `0` |
| W6 | Free Farming Market Upgrades | `freemarket` / `freefarmmarket` / `freeexotic` / `freeexoticmarket` | Normal market tabs cost `0`; Exotic Market purchases are unlimited and fully refunded |
| W6 | Free Vault Upgrades | `freevault` | `VaultUpgCost` returns `0` |
| W6 | Free Codex Upgrades | `freecodex` / `freegrimoire` | `GrimoireUpgCost` returns `0` |
| W6 | Free Orion Upgrades | `freeorion` | `OwlCost` returns `0` |
| W6 | Free Roo Upgrades | `freeroo` | `RooCost` returns `0` |
| W6 | Free Poppy Upgrades | `freepoppy` / `freetarpit` | Poppy's Tar Pit `RooCost_T` returns `0` |
| W7 | Guaranteed Observations | `freeobservations` / `freeobs` / `obs300` | Map `300` observation rolls are forced high enough to always succeed |
| W7 | Free Luminous Menagerie | `freemena` / `freemenagerie` | All Luminous Menagerie upgrade `"Cost"` lookups return `0` |
| W7 | Free W7 Map Upgrades | `freew7maps` / `w7free` | Coral (`304`), Clamworks (`306`), Minehead (`316`), Glimbo (`317`), Sushi (`318`), and Jelly Operator (`319`) upgrade costs return `0` on their own maps |
| W7 | Free Spelunking Upgrades | `freespelunk` / `freespelunking` | Every Spelunking shop upgrade (`ShopUpgCost`) costs `0` amber |

Free Pet Park pets are intentionally not included: purchases require a server response, so a client-only price change is not reliable. Fast Breeding Teams changes only the time/rate calculation; fight-power gates and max levels are unchanged. Free Cauldron Bubbles also affects Atom Bubble costs because those derive from the same bubble cost lookup. Vials start at level `1` locally, so the normal drop RNG is bypassed; disabling the toggle restores only vial levels that were changed from `0` to `1` by the mod. Guaranteed Observations still consumes the daily roll charge, and Free Luminous Menagerie leaves other Menagerie systems and progression gates unchanged. Fast Sailing changes voyage duration and travel speed only; fight-power requirements and max levels are unchanged. The speed boost also applies to return trips and cloud discovery routes, which otherwise skip the normal minimum-time cap. Free Farming Market covers both the normal market tabs and the Exotic Market: normal costs return `0`, Exotic purchases are no longer limited by the weekly allowance, and every Exotic purchase is refunded immediately. Exotic upgrades still use their normal crop-item gate, so you need at least one of the requested crop sample to click them. The hooks are in `mods/world-1-free.js`, `mods/world-2-free.js`, `mods/world-3-free.js`, `mods/world-4-free.js`, `mods/world-5-free.js`, `mods/world-6-free.js`, and `mods/world-7-free.js`.

## Global settings

| F8 menu entry | Command | Effect |
| --- | --- | --- |
| Free Candy | `freecandy` | Time Candies skip time on every map and show the normal AFK gains screen; the 1-hour candy uses the configured duration (168 hours by default) |
| Free Candy Hours | `freecandyhours` / `candyhours` | Sets how many hours the 1-hour Time Candy grants (default 168); also editable with the number input in the F8 menu |
| Free Gem Shop | `freegemshop` / `gemshopfree` | All Gem Shop items cost 1 gem |
| Limited Specials 99 Stock | `ltdstock99` / `limitedstock99` | Every Limited Specials item has 99 stock |
| Easy Kills | `easykills` | All enemy definitions have 1 HP and deal 1 damage on every map |
| 100% Upgrade Stone Success | `upgestones` / `stone100` | Every upgrade stone has a 100% success rate, and Mystery stones always add their max positive stat |
| Mystery Stone Stat | `stonestat` / `mysterystat` | Choose which stat Mystery stones increase instead of a random stat |
| 6* Cardifier Universal Upgrade | `universalcardifier` / `cardifier6` | Spend one 6 Star Cardifier to advance any card from Lv 1-5 by one level |
| Easy Guild Tasks | `guildtasks` | Every guild points claimboard task becomes “Defeat Monsters” and only needs 1 kill |
| Crystal Mobs 100% Spawn | `crystalspawn` / `crystal` | Every `CrystalSpawn` / `CrystalSpawnCAP` roll returns success |
| Free Guild Bonuses | `freeguild` / `guildbonuses` / `maxguild` | Every `GuildTasks[0]` bonus is kept at its `GuildBonuses` max rank locally |

Free Candy changes the local `TimeAway.Player` timer and consumes the candy locally. It calls the game's own AFK-gains helper directly, bypassing the normal map/target restrictions so every map shows the usual gains screen. The **1-hour Time Candy** uses the configurable duration, defaulting to **168 hours** (one week); other candies keep their normal duration. Set it with **F8 menu > Free Candy Hours** or `freecandyhours 12`, and the value is saved in local storage. The candy hook now mirrors the game's inventory click bounds, so a stale drag slot can no longer turn every later click on a new map into a candy use. When your AFK target would not produce rewards (such as Cooking/Laboratory/Nothing), it temporarily uses a real monster target for that calculation and then restores your original target. The hook is in `mods/free-candy.js`.

Easy Kills rewrites monster HP/damage definitions live and keeps spawned monsters at 1 HP; the monster damage helper also returns 1. Existing HP and damage values are restored when you switch the toggle off or hot-reload the mod. Client-side only — the server may correct kills and drops. Implemented in `mods/easy-kills.js`.

100% Upgrade Stone Success changes every `dStone` item definition's success chance to 100%, so weapon, armour, mystery, premium, and Tempest stones all succeed when applied to compatible equipment. It also forces Mystery stones to roll their full positive stat instead of a random positive or negative amount, and the **Mystery Stone Stat** dropdown selects which stat is increased (Weapon Power, STR, AGI, WIS, LUK, Unique 1, Unique 2, or Defence). The stat choice persists in `localStorage` and applies whenever the 100% toggle is on; turning the toggle off restores the game's original random chance, roll, and stat selection. Upgrades are still client-side only. Implemented in `mods/upgrade-stones.js` with in-memory `N.js` hooks applied by the launcher.

6* Cardifier Universal Upgrade changes the card-menu upgrade tap so a 6 Star Cardifier (`OptionsListAccount[602]`) can be spent on any owned card from Lv 1 through Lv 5, advancing it one level. The 6 Star Cardifier icon and count are shown for those levels. Reaching Lv 6 also records the monster in the game's 5-star list, and Lv 6+ keeps its normal behaviour. Card upgrades are client-side and save normally. Implemented in `mods/universal-cardifier.js` with an in-memory `N.js` hook applied by the launcher.

Easy Guild Tasks replaces all nine claimboard task slots with “Defeat Monsters”, lowers the requirement to 1, and makes every kill advance every slot so one monster completes the whole board. It re-applies after a weekly task reroll and restores the original task list when you switch it off. Implemented in `mods/guild-tasks.js`.

Free Guild Bonuses writes each local `GuildTasks[0]` rank up to the matching `GuildBonuses` maximum and re-applies it while enabled. It does not send a purchase to the server, so the guild board may resync your real ranks after a reload. Crystal Mobs 100% Spawn and Giant Monsters Always Spawn return success from the game's own spawn-roll helper; the normal map exclusions (166, 43, 216, and 306 for giants) still apply, and existing spawn caps are unchanged. The W3 Death Note HUD is read-only and only appears on map 100 (Frostbite Tundra), showing your World 3 skull rank and per-monster kill counts without intercepting clicks. Dungeon Star Talents Max Rank and Free Arcade Gold Ball Shop only change local values; the server may correct Dungeon progress on reconnect. Implemented in `mods/guild-bonuses.js`, `mods/spawn-tweaks.js`, `mods/death-note.js`, and `mods/dungeon-tweaks.js`.

Summoning-family freebies (`Free Vault`, `Free Codex`, `Free Orion`, `Free Roo`, `Free Poppy`, `Free Bubba`, and `Free Spelunking`) patch the single shared cost helper for their shop, so they compose with each other and restore the original helper when the last one is switched off. Poppy has no standalone upgrade shop; its toggle covers the Poppy Tar Pit upgrade costs in the Roo helper. Implemented in `mods/summoning-free.js` and `mods/spelunking-free.js`.

## Adding a feature

Add your file to the `bundle` array in `config.json`, then create the file:

```js
(function myFeature() {
    let enabled = false;

    window.IdleonMod.feature({
        name: 'My Feature',
        active: () => enabled,
        status() {
            return [`My Feature: ${enabled ? 'ON' : 'OFF'}`];
        },
        setup(api) {
            api.command('myfeature', () => { enabled = !enabled; }, 'toggle my feature');
        },
    });
})();
```

Features with `status()` appear in the F7 status menu only while `active()` is true. Use `api.menu()` for actions that should appear in the F8 menu.

### Runtime API

| Helper | Purpose |
| --- | --- |
| `api.getGame()` | The exposed Haxe namespace (`window.__idleonGame`) |
| `api.getEngine()` | `com.stencyl.Engine.engine` |
| `api.getGGA()` | Game attributes (`engine.gameAttributes.h`) |
| `api.getCList()` | Custom lists, including item/monster definitions |
| `api.getItemDefs()` / `getMonsterDefs()` | Definition maps |
| `api.whenReady()` | Resolves once the scene is initialized and cloud data loaded |
| `api.onTick(fn, ms)` | Managed interval, cleaned up on reload |
| `api.onKey(key, fn)` | Managed key handler, cleaned up on reload |
| `api.panel(options)` | Standalone overlay panel (prefer `status()` for the F7 menu) |
| `api.feature(def)` | Register a feature |
| `api.onCleanup(fn)` | Run code when the runtime is disposed |
| `api.log(...)` | Log to the game console and in-game console |
| `api.onLog(fn)` / `api.getLog()` | Subscribe to / read the mod log buffer |
| `api.command(name, handler, description, options)` | Register an in-game console command; options may include `world` |
| `api.runCommand(text)` | Run a console command programmatically |
| `api.menu(name, handler, description, options)` | Register an F8 mod-menu item; options may include `world` and `keepOpen` |
| `api.getMenu()` / `api.runMenuItem(name)` | List / invoke menu items |
| `api.registerOverlay(name, { hide, isVisible })` / `api.hideOverlays(except)` / `api.getOpenOverlays()` | Let the main menu close open submenus instead of stacking windows |
| `api.registerMainMenu({ show, hide, isVisible })` / `api.showMainMenu()` | Register the main mod menu and return to it from a submenu Back button |
| `api.getVisibleMenu()` / `api.getVisibleCommands()` | Get entries filtered to the current world |
| `feature.menuToggle` / `feature.toggle` | Add a clickable toggle row to the F7 status menu |
| `api.getCurrentMapId()` / `api.getCurrentWorld()` | Current map ID and derived world (`W1`, `W2`, `W3`, `W4`, `W5`, `W6`, `W7`, …) |
| `api.matchesWorld(entry, world)` | Check a `world`/`worlds` declaration against a world |

All timers, listeners, and panels are disposed automatically when the mod is re-injected.

## Consoles

Two consoles are available:

1. **In-game console** — press **F9** in IdleOn. It mirrors `api.log()` and game `console.log/warn/error` output, and accepts commands:
   - `help` — list commands
   - `clear` — clear the log
   - `eval <expression>` — evaluate JavaScript in the game context
   - `features`, `globals`, `gga` — inspect loaded features and game keys
   - `close` — hide the console

   Register your own with `api.command('name', (args, api) => { ... }, 'description')`. The console header has a **Close** button in addition to the F9 toggle and `close` command. Expected offline-session noise from Firebase, such as `PERMISSION_DENIED` / "Missing or insufficient permissions", is filtered out of both the in-game console and the launcher log so it does not hide real mod errors.

2. **Terminal REPL** — from `D:\Idle`, run:

   ```powershell
   node tools/console.mjs
   ```

   Type any JavaScript expression to evaluate it in the game context. `:help` shows commands, `:exit` disconnects.

## Hot reload

With `hotReload: true`, editing any bundled file re-injects the mod immediately (no game restart). Game state is preserved because the old runtime calls `dispose()` first.

## Discovering game data

While the game is running with the mod loaded:

```powershell
node tools/inspect.mjs
```

This writes `tools/game-dump.json` with the available engine/game-attribute/custom-list keys. Use those names in your features.

To verify the `N.js` hook before launching:

```powershell
node tools/check-patch.mjs
```

To evaluate an expression inside the running game (attaches over CDP and enters the game iframe automatically):

```powershell
node tools/eval.mjs --inline "window.IdleonMod.getCurrentMapId()"
node tools/eval.mjs my-expression.js
```

To verify the mod after changes, run the headless checks:

```powershell
node tools/smoke-test.mjs        # injected runtime + menu/overlay checks
node tools/integration-test.mjs  # full launch, world filtering, feature count
node tools/reinject.mjs          # hot-reload the bundle into a running game
```

## Notes

- The launcher never edits game files; all changes are in-memory for the current game session.
- Keep mods local/private. Client modification may violate the game's terms of service, and account-altering features carry a real risk of data loss — back up your save before experimenting.
