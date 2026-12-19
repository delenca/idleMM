# IdleOn Steam Mod

A zero-dependency mod menu for the **Steam** version of Legends of Idleon. It launches the game with Chrome DevTools access, patches `N.js` in memory and injects the menu - no game files are modified.

## Requirements

- Windows with Steam + Legends of Idleon installed

## Quick start

1. Download **`IdleOnMod.exe`** from the latest [Release](https://github.com/delenca/idleMM/releases).
2. Double-click it. The launcher starts the game with the mods (your Steam install is found automatically; it asks once if the game is somewhere else).
3. In game: **F8** opens the mod menu, **F7** the status menu, **F9** the console.

Running from source instead: `node launcher.mjs`, or double-click `Launch.bat` (no Node.js install needed - it uses the runtime bundled with the game).

## Mods

**Global**
- Pages: Teleport, Give Item, Quest Log, Skill / Class Levels, Inventory Editor, Achievements, Dev Commands, Sort Inventory
- Shops: Free Crafting, Free Shops, Free Gem Shop, Specials 99 Stock, Arcade Gold Balls, Weekly Boss Shop, Gift Codes
- Combat: Infinite Food, Always Crit, Damage / Crit Damage / Drop Chance / Food multipliers, Easy Kills, Crystal Mobs, Giant Monsters
- Systems: Obols, Buffs & Status, Monster Status, Colosseum Waves, Divinity, Forge, Companions, Pets, Sailing, Chips & Lab, Shrines, Bribes, Meals, Rift, Alchemy, Keychains, Royal G, Summoning, Trapping, Windwalker, Fishing, Tower Defence, Daily Gifts
- Other: 100% Stone Success, Mystery Stone Stat, 6* Cardifier, Guild Tasks, Guild Point Multiplier, Guaranteed Observations, Free Candy (+Hours), Game Speed, 1s Ability Cooldowns, Death Note HUD, Backup Export

**Worlds**
- W1: Free Stamps, Free Event Shop
- W2: Free Cauldron Bubbles, Free Vials, Free Killroy Shop, Free Shipment Orders
- W3: Free Refinery, Free Construction (+ tower/cog/flag/sample boosts), Free Salt Licks, Free Prayers, VIP Books, 3D Printer, Free Atom Collider, No Prayer Curses
- W4: Free Menu / Cooking / Breeding, Fast Breeding, the Dungeon suite
- W5: Fast Sailing, Free Crew, Free Gaming, Easy Palette, Free Cavern, Captains, Slab
- W6: Free Jade, Sneaking, Farming (+ tier buttons), Vault / Codex / Orion / Roo / Poppy
- W7: Free Luminous Menagerie, W7 maps, Molten jelly, Spelunking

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

**Mod menu & map browser:** press **F8** to open the mod menu. It uses a larger, searchable layout with every setting grouped by world; type in the search box to filter by name, description, or world, then click anywhere on a row (the tickbox or the white label text) to toggle a setting or open a tool. Numeric settings use their input field instead. The menu is split into a category sidebar on the left and the selected category's settings on the right; nested submenus are indented under their parent and picking one never closes the menu. Hold **Shift** while the game loads to auto-open the F8 menu; otherwise it stays hidden until you press F8. Drag the **title bar** to move the menu, or drag the **lower-right corner** to resize it; the size and position are remembered for the next time you open it. The arrangement is saved in `localStorage` (`idleon-mod-menu-layout`) and the `menureset` command restores the default order. The **⚙** button in the menu title bar opens the Menu Colours page (IdleOn Blue, Cyan, Gold, Amethyst, Crimson, Mono, Nord, Dracula, Solarized, Gruvbox, Tokyo Night, Catppuccin, Monokai, Discord), which re-colours the whole menu and is saved in localStorage. The temporary **E** button in the menu title bar (left of the close button) opens a separate layout-editor window where you can assign every setting to any submenu, create new submenus (nested with `Parent/Child`), reorder them and drag settings between them - it is a development aid and will be removed once the layout is final. Select **Teleport** to open a clickable list of all maps — type in the filter box to narrow it down, then click a map to teleport there. Pressing **F8 while a submenu is open** closes that submenu and brings the mod menu back instead of stacking a second window. **Double Money** runs in place and leaves the menu open, so it can be clicked repeatedly. **Esc**, the **×** button, or F8 closes the windows. Submenus (**Teleport**, **Give Item**, **Quest Log**, **Skill / Class Levels**, **Inventory Editor**, **Buff Browser**, **Monster Status Control**) open as pages inside the menu's right pane, keeping the category sidebar; their **‹ Back** button returns to the settings list. Enabled toggles are remembered in `localStorage` (`idleon-mod-enabled-toggles`) and switched back on automatically after a reload or hot-reload. If a toggle needs a scene object that is not loaded yet (for example the anvil), the request stays queued and retries when you change maps. The menu is in `mods/mod-menu.js` and the map list is in `mods/map-browser.js`. Closed overlays do not swallow keyup/keypress events, so opening a menu while holding a movement key will not leave your character walking nonstop.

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

The footer shows your current money, a **Double Money** button that doubles the local `Money` value, and a **Give Statues** button that adds the configured amount (20,000 by default) to the stack of every `EquipmentStatues*` item (creating the stack in a free slot if needed). The statue amount is configurable through the **Statue Amount** F8 number row, the `statues <n>` / `statueamount <n>` commands, or by passing a number to `statues`, and it is remembered in `localStorage`. The same actions are available as the **Double Money** / **Give Statues** F8 rows and the `doublemoney` / `doublecoins` / `statues` / `20kstatues` console commands. Everything is client-side only; the server may correct inventory or coins after a reload, so back up your save before experimenting. Implemented in `mods/inventory-editor.js`.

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

The **F8** menu shows all of these together, grouped by world. Toggles are clickable tickboxes, so you can enable several without closing the menu. Toggles persist in `localStorage` and are re-applied after reload. The current bundle registers **166 features** and exposes **160 F8 menu entries**.

| World | F8 menu entry | Command | Effect |
| --- | --- | --- | --- |
| W1 | Free Stamps | `freestamps` / `freestamp` | Stamp upgrade costs return `[type, 0]` for both money and material stamps |
| W1 | Free Event Shop Upgrades | `freeeventshop` / `freeevent` | All `NinjaInfo[39]` upgrade costs are `0`; real purchase side effects still run |
| W2 | Free Cauldron Bubbles | `freebubbles` | Bubble upgrade costs (tabs 0–3) return `0` |
| W2 | Free Vials | `freevials` / `freevial` | Locked vials start at level `1`, and all vial upgrade costs return `0` |
| W2 | Free Killroy Shop | `freekillroy` | Skull costs become `0`, and the 400-gem extra slot is unlocked without spending gems |
| W2 | Free Shipment Orders | `freeshipment` / `freeshipments` | Delivery orders require `0` items; gold/silver pen costs are refunded |
| W3 | Instant Tower Builds | `instanttowers` / `fastbuild` | Tower build requirements are 0 and build speed is x100 |
| Free Flags | `freeflags` | Flag requirements are 0 and flag rate is x100 |
| Bigger Cog Rewards | `bigcogs` | Cog rewards always roll the best tier |
| Cog Build Speed | `cogspeed` | Cog build speed is multiplied by 100 |
| Bigger Print Samples | `bigsamples` | Printing sample size bonus is maxed |
| Build Speed Multiplier | number row | Sets the construction build speed multiplier (default x10) |
| Free Construction | `freeconstruction` | `TowerSaltCost` and `TowerMatCost` return `0` |
| W3 | Free Salt Licks | `freesalt` / `freesaltlick` | All Salt Lick base costs are zeroed |
| W3 | Free Prayers | `freeprayer` / `freeprayers` | `PrayerCost` returns `0` |
| W3 | VIP Max Books | `vipbooks` / `vipmaxbooks` | VIP Bookshelf talent books always roll at the current max level |
| W3 | 3D Printer Multiplier | `printermult 10` / `printmult 10` | Multiply the 3D Printer production rate; set the value with the F8 number input |
| W3 | Free Atom Collider | `freeatom` | `AtomCost` returns `0` |
| W3 | Free Bubba Upgrades | `freebubba` | Bubba's Arctic Market `UpgCost` returns `0` |
| W3 | TD Health Always 20 | `tdhp` | In the Tower Defence (Worship trial) your heart bar is pinned at 20/20 and never drops |
| W3 | TD Free Towers & Upgrades | `tdfree` | Tower build cost (`NewTowerCost`) and tower upgrade cost return `0` |
| W3 | TD Enemies 1 HP | `tdenemy` | Every Tower Defence enemy spawns with 1 HP |
| W3 | TD Restore Charge | `tdcharge` | Refills the Worship charge used by Tower Defence to its maximum |
| W3 | TD Start Wave | `tdwave <n>` | A Tower Defence run starts at the chosen wave index (0 = normal) |
| All | Death Note HUD | `deathnote` / `deathnotehud` | Shows a top-right skull/rank/kill-count panel for the current world's Death Note group in every world |
| All | Giant Monsters Always Spawn | `giantmobs` / `giants` | Every GiantMob spawn roll succeeds on every map, including the maps that normally never roll giants |
| All | 1s Ability Cooldowns | `abilitycd` / `fastabilities` | Every attack talent / ability cooldown is set to 1 second (restored when toggled off) |
| W4 | Free Menu Levelups | `freemenu` | Cooking meal menu level costs return `0` |
| W4 | Free Kitchen Upgrades | `freekitchen` | Kitchen spice upgrade quantities return `0` |
| W4 | Free Breeding Upgrades | `freebreeding` | `PetUpgCostREAL` returns `0` |
| W4 | Fast Breeding Teams | `fastteams` | All team areas use area 1's `TotalTrekkingREQ` / `TotalTrekkingHR` timing |
| W4 | Breeding Teams Share Health | `sharehealth` | Team areas 2+ report the first team's `TotalHP` |
| W4 | Dungeon Star Talents Max Rank | `maxstartalents` / `dungeontalents` | Every Dungeon star talent is kept at rank 50 while enabled |
| W4 | Free Dungeon Items | `freedungitems` / `freedungeonitems` | The in-dungeon NPC shop (`NpcShopCost`) costs nothing |
| W4 | Infinite Dungeon HP & Mana | `dunginfinite` / `infinitedung` | HP and Mana are refilled from the dungeon's own max values while a run is active |
| W4 | Dungeon Enemies 1 HP | `dungenemy1` / `dung1hp` | Every live Dungeon enemy is kept at 1 HP |
| W4 | Dungeon Gear Max Stats | `dunggear` / `dungmaxgear` | Dungeon weapon rarity upgrades always reach the shop cap |
| W4 | Loot Dice Best Reward | `lootdice` / `dungdice` | Loot Dice drops always use the highest face |
| W4 | Flurbo Star Talents Max on Purchase | `dungstars` / `flurbostars` | Buying a Flurbo shop star talent sets it straight to rank 50 |
| W4 | Free Dungeon Shops | `dungshops` / `freedungshops` | Credit shop (`PassiveStatCost`) and Flurbo shop (`PassiveStatCost2`) prices return `0` |
| W4 | TD Instant Waves | `tdinstant` / `instantwaves` | A new Tower Defence wave spawns all of its enemies at once instead of over time |
| W4 | Free Arcade Gold Ball Shop | `freearcade` / `freegoldball` | Dungeon `ArcadeCost` returns `0` gold balls and your gold ball count is kept topped up |
| W5 | Fast Sailing | `fastsailing` / `fastsail` | Every trip, including return and cloud trips, takes about one minute |
| W5 | Free Crew Upgrades | `freecrew` / `freecaptains` | Boat upgrades, extra captain slots, and captain purchases cost `0` |
| W5 | Free Gaming Upgrades | `freegaming` / `freegamingupg` | Gaming upgrade costs return `0` |
| W5 | Easy Palette Unlocks | `easypalette` / `freepalette` | Gaming Palette luck is boosted so colours unlock and level quickly |
| W5 | Free Cavern Upgrades | `freecavern` / `freecavern16` / `freeholeupg` | Every Cavern currency cost (buildings, measurements, well, bells, harp, jars, temple, fountain, marbleizing, lamp wishes, Cglunko) returns `0` and the matching affordability checks pass |
| W5 | Instant Cavern Rooms | `cavernrooms` / `instantcavern` | The Mining/Catching/Choppin/Fishing room monsters have negligible Defence and each room's ore bar stays at `TotalOreREQ`, so one click completes a room |
| W5 | Gaming Snail Always Succeeds | `snailwin` / `easysnail` / `snailsuccess` | The Gaming Snail upgrade success chance is forced to 100% |
| W5 | Gaming Log No Skull Cards | `noskullcards` / `logwin` / `easylog` | No skull cards are dealt for rounds 1-10; after round 10 the setting switches itself off and the normal deal resumes |
| W5 | Slab: Next Missing Item | (menu action) | Gives the first missing item in Slab order - 1,000,000 if it stacks, otherwise 1 |
| W6 | Free Jade Emporium | `freejade` / `freeemporium` | Jade Emporium purchases cost `0` |
| W6 | Free Sneaking Building Upgrades | `freesneak` / `freesneaking` / `freeninjaknowledge` | Sneaking/Ninja Knowledge building upgrades cost `0` |
| W6 | Free Farming Market Upgrades | `freemarket` / `freefarmmarket` / `freeexotic` / `freeexoticmarket` | Normal market tabs cost `0`; Exotic Market purchases are unlimited and fully refunded |
| W6 | Farm: &lt;Tier&gt; +1M | (menu actions) | Seven buttons (Basic through Medal) that add 1,000,000 of every crop in that tier |
| W6 | Free Vault Upgrades | `freevault` | `VaultUpgCost` returns `0` |
| W6 | Free Codex Upgrades | `freecodex` / `freegrimoire` | `GrimoireUpgCost` returns `0` |
| W6 | Free Orion Upgrades | `freeorion` | `OwlCost` returns `0` |
| W6 | Free Roo Upgrades | `freeroo` | `RooCost` returns `0` |
| W6 | Free Poppy Upgrades | `freepoppy` / `freetarpit` | Poppy's Tar Pit `RooCost_T` returns `0` |
| All | Guaranteed Observations | `freeobservations` / `freeobs` / `obs300` | Observation rolls are forced high enough to always succeed in every world |
| W7 | Free Luminous Menagerie | `freemena` / `freemenagerie` | All Luminous Menagerie upgrade `"Cost"` lookups return `0` |
| W7 | Free Molten Jelly Upgrades | `freemoltenjelly` / `moltenjelly` | Jelly Operator upgrades cost nothing on Molten Edge (map 324) |
| Free W7 Map Upgrades | `freew7maps` / `w7free` | Coral (`304`), Clamworks (`306`), Minehead (`316`), Glimbo (`317`), Sushi (`318`), and Jelly Operator (`319`) upgrade costs return `0` on their own maps |
| W7 | Free Spelunking Upgrades | `freespelunk` / `freespelunking` | Every Spelunking shop upgrade (`ShopUpgCost`) costs `0` amber |

Free Pet Park pets are intentionally not included: purchases require a server response, so a client-only price change is not reliable. Fast Breeding Teams changes only the time/rate calculation; fight-power gates and max levels are unchanged. Free Cauldron Bubbles also affects Atom Bubble costs because those derive from the same bubble cost lookup. Vials start at level `1` locally, so the normal drop RNG is bypassed; disabling the toggle restores only vial levels that were changed from `0` to `1` by the mod. Guaranteed Observations still consumes the daily roll charge, but no longer requires you to be in World 7 - the forced roll applies in every world. and Free Luminous Menagerie leaves other Menagerie systems and progression gates unchanged. Fast Sailing changes voyage duration and travel speed only; fight-power requirements and max levels are unchanged. The speed boost also applies to return trips and cloud discovery routes, which otherwise skip the normal minimum-time cap. Free Farming Market covers both the normal market tabs and the Exotic Market: normal costs return `0`, Exotic purchases are no longer limited by the weekly allowance, and every Exotic purchase is refunded immediately. Exotic upgrades still use their normal crop-item gate, so you need at least one of the requested crop sample to click them. Free Cavern Upgrades and Instant Cavern Rooms only change local cost/progress values - rooms are still completed with the game's own invest button - and Gaming Snail Always Succeeds / Gaming Log No Skull Cards only change the local roll and card deal. The hooks are in `mods/world-1-free.js`, `mods/world-2-free.js`, `mods/world-3-free.js`, `mods/world-4-free.js`, `mods/world-5-free.js`, `mods/world-6-free.js`, and `mods/world-7-free.js`.

**Tower Defence** settings affect the Worship trial minigame: **TD Health Always 20** pins the heart bar's max and current HP to 20, **TD Free Towers & Upgrades** returns `0` for the tower build price (`NewTowerCost`) and the tower upgrade price (`TowerStats("cost")`), **TD Enemies 1 HP** forces every spawned worship mob to 1 HP, and **TD Restore Charge** refills the Worship charge (`PlayerStuff[0]`) to `WorshipChargeMax`. They are local/client-side; the health and enemy values come from in-memory `N.js` hooks and the cost hooks wrap the game's own cost helpers. Implemented in `mods/tower-defence.js`.

## Global settings

| F8 menu entry | Command | Effect |
| --- | --- | --- |
| Free Candy | `freecandy` | Time Candies skip time on every map and show the normal AFK gains screen; the 1-hour candy uses the configured duration (168 hours by default) |
| Game Speed | `gamespeed <n>` | Scales the engine's frame delta so the whole game runs n× faster (1 = normal, max 10) |
| Permanent Buffs | (toggle) | Active buffs are kept at a 24h duration so they never expire |
| Buff Power Multiplier | `buffmult <n>` | Click to toggle; the input multiplies every buff bonus (1 = off, max 100) |
| Buff Browser | (menu action) / `buff <id> [seconds]` | Lists active buffs/debuffs with their remaining time and bonus, plus every known buff id you can add |
| Monster Status Control | `monsterstatus` / `statusmenu` | Lists the monsters on the current map; apply any status (freeze, poison, no-move, …) to one or all of them, or clear their statuses |
| Disable All Buffs | (menu action) | Expires every active buff |
| Disable All Monster Statuses | (menu action) | Expires every status on every monster on the map |
| Achievements | `achievements` / `grantach <index>` | Browser listing every achievement with progress; click one to grant it, or Grant All |
| Max Fishing Power & Speed | `maxfishing` / `fishingtoolkit` | Fishing POW and SPEED are multiplied by 10 |
| Free Compass Upgrades | `freecompass` / `compassfree` | Windwalker Compass upgrades cost nothing |
| Always Tempest | `alwaystempest` / `tempestform` | The Tempest form is always active |
| Instant Traps | `instanttraps` | Trapping efficiency is multiplied by 1000 and Collect All gives 100% |
| Auto-Collect Traps | `autotraps` | Runs the game Collect All action every few seconds |
| Free Summoning Upgrades | `freesummoning` / `summonupg` | Summoning upgrade/reroll costs return 0 and essence is topped up |
| Always Win Summoning Battles | `summonwin` / `winsummon` | Summoning battle enemies have 1 HP and deal 0 damage |
| Free Royal Upgrades | `freeroyal` / `royalgfree` | Royal G armory, outpost and support upgrades cost nothing, and statues always show as affordable |
| Best Keychain Rolls | `bestkeychains` / `keychainrolls` | Generated keychains always roll the highest stat value of their item |
| Free P2W Cauldron Upgrades | `freep2w` / `cauldronp2w` | Cauldron P2W liquid upgrade costs return 0 |
| Instant Rift Tasks | `instantrift` / `fastrift` | The current Rift task progress is kept at max so tasks complete instantly |
| Free Meal Upgrades | `freemeals` / `freemeal` | Meal upgrade costs return 0 |
| Instant Meals | `instantmeals` / `fastcooking` | Cooking speed is multiplied by 1000 |
| Unlock All Bribes | `allbribes` / `freebribes` | Every bribe is owned (all bonuses active) |
| Max Shrine Effects (All Maps) | `allshrines` / `shrineallmaps` | Shrine bonuses apply on every map, not just the shrine's own map |
| Free Shrine Upgrades | `freeshrine` / `fastshrines` | Shrines level up almost instantly |
| Free Captain Rerolls | `freecaptainroll` / `captainreroll` | Captain purchases and rerolls cost nothing |
| Max Captain Stats | `maxcaptains` / `captainstats` | Every captain has a high stat value and multipliers |
| Dev Commands | `devcommands` | Page with a button for every developer debug command (a-q) |
| Dev Chat Commands | `devchat` | Enables the hidden developer chat commands (single letters a-q in chat) without the dev name/server flag |
| Max Chip Bonuses | `maxchips` / `chips` | Chip bonuses are multiplied by 10 |
| Max Mainframe Bonuses | `maxmainframe` / `mainframe` | Mainframe bonuses are multiplied by 10 |
| Instant Egg Hatch | `instantagegg` / `fastbreed` | Egg hatch time is nearly 0 and breeding always succeeds |
| Instant Gene Fill | `instantgenes` / `fastgenes` | Gene fill rate is multiplied by 100 and starts full |
| Instant Trekking | `instanttrek` / `fasttrek` | Trekking progress is 100x faster and never resets |
| Instant Sailing Trips | `instantsail` / `fastsailtrips` | Sailing trip length returns nearly 0 |
| Always Rare Treasure | `raretreasure` / `sailtreasure` | Rare treasure chance returns 1 |
| Guaranteed Artifacts | `artifacts` / `sailartifacts` | Artifact chance is multiplied by 100 |
| Companion Picker | `companions` | GUI listing every companion (icon, name, level, bonus); click one to activate its bonus, click again to reset. Bonus magnitude is set with the Companion Bonus Value number row |
| No Prayer Curses | `noprayercurses` / `prayercurses` | Prayer penalties (the curse column) return 0 while blessings stay |
| Instant Forge | `instantforge` / `fastforge` | Forge production interval is capped at the configured value (default 10s) |
| Forge Interval | `forge` number row | Sets the forge production interval in seconds (saved in localStorage) |
| Free Forge Upgrades | `freeforge` | Forge upgrade costs return 0 |
| Max Forge Speed & Capacity | `maxforge` | Forge speed and ore capacity stats are multiplied by 10 |
| Free Divinity Upgrades | `freedivinity` / `freedom` | Divinity offering upgrades cost nothing |
| Max God Blessings | `maxblessings` / `godblessings` | Every god blessing is kept at its maximum level |
| Redeem All Gift Codes | `giftcodes` | Grants every unredeemed gift code reward (gems, event points/plays, giftboxes) |
| Colosseum Wave Editor | `colosseum` / `colowaves` | GUI to choose which enemies (with icons) and how many spawn in each colosseum wave; custom waves replace the normal spawns while Colosseum Custom Waves is on |
| Export Save Backup | `exportsave` / `backupsave` | Downloads the local save (all savable attributes) as a JSON backup - use it before risky edits |
| Infinite Food | `infinitefood` | Food is never consumed and food bonuses are multiplied |
| Food Bonus Multiplier | `foodbonus <n>` | Scales `FoodBonuses` / `GoldFoodBonuses` / `TotalFoodBonuses` while Infinite Food is on |
| Always Crit | `alwayscrit` | Every hit crits (`CritChance` returns 100) |
| Crit Damage Multiplier | `critdmg <n>` | Scales `CritDamage` while Always Crit is on |
| Damage Multiplier | `dmgmult <n>` | Scales `DamageDealed("Max")` and numeric `DamageMultipliers` results |
| Drop Chance Multiplier | `dropmult <n>` | Scales `DropOdds` so drops roll far more often |
| Free Ore Munch Upgrades | `freeoremunch` / `oremunch` | The Mining NPC upgrade shop costs nothing on every Miningz map (`CanWeAfford` returns 1, `CostQTY` returns 0) |
| Daily Gift Better Reward | `giftbetter` | The daily gift reward roll always picks the rarest available reward |
| Always Roll Rare Plushie | `rareplush` | The daily gift reward roll always gives the rarest plushie (Moonmoon) |
| Free Weekly Boss Shop | `weeklyshopfree` / `freeweeklyshop` | Every Weekly Boss shop item costs 0 |
| Weekly Starbooks Max Level | `starbookmax` | Death and Trophy Starbook purchases roll the maximum talent level (100) |
| Sort Inventory | (menu action) / `sortinv` / `sortinventory` | Sorts your inventory slots by item type and name, keeping empty slots at the end and locked slots in place |
| Cheap Obol Upgrades | `obolcheap` / `cheapobol` | Obol Altar rerolls and upgrades cost 1 copper and 1 fragment |
| Obol Upgrade Always Succeeds | `obolwin` / `obolsuccess` | The Obol Altar rarity upgrade roll never fails |
| Obol Combine Needs 1 Obol | `obolone` | The Obol Altar combine action only needs one equipped obol |
| Free Candy Hours | `freecandyhours` / `candyhours` | Sets how many hours the 1-hour Time Candy grants (default 168); also editable with the number input in the F8 menu |
| Free Gem Shop | `freegemshop` / `gemshopfree` | All Gem Shop items cost 1 gem |
| Limited Specials 99 Stock | `ltdstock99` / `limitedstock99` | Every Limited Specials item has 99 stock |
| Easy Kills | `easykills` | All enemy definitions have 1 HP and deal 1 damage on every map |
| 100% Upgrade Stone Success | `upgestones` / `stone100` | Every upgrade stone has a 100% success rate, and Mystery stones always add their max positive stat |
| Mystery Stone Stat | `stonestat` / `mysterystat` | Choose which stat Mystery stones increase instead of a random stat |
| 6* Cardifier Universal Upgrade | `universalcardifier` / `cardifier6` | Advance any card from Lv 1-5 by one level for free - no 6 Star Cardifier is spent |
| Easy Guild Tasks | `guildtasks` | Every guild points claimboard task becomes “Defeat Monsters” and only needs 1 kill |
| Guild Point Multiplier | `guildpoints` / `gp10x` / `guildpoints10x` | Claiming a guild claimboard task contributes its point reward times the configured multiplier (1 = off) |
| Quest Log | `questlog` / `quests` | Opens a page listing every quest; click one to finish it and claim its rewards |
| Crystal Mobs 100% Spawn | `crystalspawn` / `crystal` | Every `CrystalSpawn` / `CrystalSpawnCAP` roll returns success |

Free Candy changes the local `TimeAway.Player` timer and consumes the candy locally. It calls the game's own AFK-gains helper directly, bypassing the normal map/target restrictions so every map shows the usual gains screen. The **1-hour Time Candy** uses the configurable duration, defaulting to **168 hours** (one week); other candies keep their normal duration. Set it with **F8 menu > Free Candy Hours** or `freecandyhours 12`, and the value is saved in local storage. The candy hook now mirrors the game's inventory click bounds, so a stale drag slot can no longer turn every later click on a new map into a candy use. When your AFK target would not produce rewards (such as Cooking/Laboratory/Nothing), it temporarily uses a real monster target for that calculation and then restores your original target. The hook is in `mods/free-candy.js`.

Easy Kills rewrites monster HP/damage definitions live and keeps spawned monsters at 1 HP; the monster damage helper also returns 1. Existing HP and damage values are restored when you switch the toggle off or hot-reload the mod. Client-side only — the server may correct kills and drops. Implemented in `mods/easy-kills.js`.

100% Upgrade Stone Success changes every `dStone` item definition's success chance to 100%, so weapon, armour, mystery, premium, and Tempest stones all succeed when applied to compatible equipment. It also forces Mystery stones to roll their full positive stat instead of a random positive or negative amount, and the **Mystery Stone Stat** dropdown selects which stat is increased (Weapon Power, STR, AGI, WIS, LUK, Unique 1, Unique 2, or Defence). The stat choice persists in `localStorage` and applies whenever the 100% toggle is on; turning the toggle off restores the game's original random chance, roll, and stat selection. Upgrades are still client-side only. Implemented in `mods/upgrade-stones.js` with in-memory `N.js` hooks applied by the launcher.

6* Cardifier Universal Upgrade changes the card-menu upgrade tap so any owned card from Lv 1 through Lv 5 advances one level for free - no 6 Star Cardifier (`OptionsListAccount[602]`) is spent, and upgrades work even with none held. The 6 Star Cardifier icon and count are shown for those levels. Reaching Lv 6 also records the monster in the game's 5-star list, and Lv 6+ keeps its normal behaviour. Card upgrades are client-side and save normally. Implemented in `mods/universal-cardifier.js` with an in-memory `N.js` hook applied by the launcher.

Easy Guild Tasks replaces all nine claimboard task slots with “Defeat Monsters”, lowers the requirement to 1, and makes every kill advance every slot so one monster completes the whole board. It re-applies after a weekly task reroll and restores the original task list when you switch it off. Guild Point Multiplier scales only the points contributed when a claimboard task is claimed (single claim or claim-all); the multiplier is set with the F8 number input or `guildpoints <n>` and is remembered in `localStorage` (1 = off). Other guild point sources are unchanged. Implemented in `mods/guild-tasks.js` with an in-memory `N.js` hook applied by the launcher.

**Quest Log** (F8 menu > Quest Log) opens a searchable page listing every quest found in the dialogue data. Clicking a quest gives the same reward pairs its turn-in dialogue would give (items, coins, and experience entries go through the game's own Give Item helper), marks `QuestComplete` for that quest, and syncs account-wide quest state through the game's own completion helper. Quests that are already complete can be clicked safely: they are marked done without giving duplicate rewards. Implemented in `mods/quest-log.js`.

**1s Ability Cooldowns** sets every attack-move definition's `cooldown` in `AttackMoveGET` to 1 second while enabled and restores the originals when switched off; talent-based cooldown reductions can still lower it further. Implemented in `mods/ability-cooldowns.js`.

Crystal Mobs 100% Spawn and Giant Monsters Always Spawn return success from the game's own spawn-roll helper; Giant Monsters Always Spawn also bypasses the inline map exclusion so giants roll on maps 166, 43, 216 and 306 too, and existing spawn caps are unchanged. The Death Note HUD is read-only and follows the current world's Death Note group (one group per world), showing your skull rank and per-monster kill counts without intercepting clicks. Dungeon settings live in `mods/dungeon-tweaks.js` (the F8 menu groups by world, so they all appear under World 4): Free Dungeon Items zeroes the in-dungeon NPC shop price, Free Dungeon Shops zeroes the Credit and Flurbo shop upgrade prices, Infinite Dungeon HP & Mana refills the player HP/MP from the dungeon's own max values, Dungeon Enemies 1 HP keeps live dungeon monsters at 1 HP, Dungeon Gear Max Stats forces the weapon rarity roll to its cap, Loot Dice Best Reward uses the highest dice face, and Flurbo Star Talents Max on Purchase jumps a purchased star talent to rank 50. Dungeon Star Talents Max Rank and Free Arcade Gold Ball Shop only change local values; the server may correct Dungeon progress on reconnect. Implemented in `mods/spawn-tweaks.js`, `mods/death-note.js`, and `mods/dungeon-tweaks.js`.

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








