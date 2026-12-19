import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outRoot = path.resolve(process.argv[2] || path.join(root, '..', 'Backup', 'Mods'));
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));

function unique(matches) {
    return [...new Set(matches)].sort();
}

function matchAll(source, regex) {
    const out = [];
    for (const m of source.matchAll(regex)) out.push(m[1] !== undefined ? m[1] : m[0]);
    return unique(out);
}

function readNjsFlags() {
    // Map every window.__idleonMod flag in cdp.mjs to the nearest comment above it.
    const source = fs.readFileSync(path.join(root, 'src', 'cdp.mjs'), 'utf8');
    const lines = source.split('\n');
    const flags = new Map();
    for (let index = 0; index < lines.length; index++) {
        const line = lines[index];
        for (const m of line.matchAll(/window\.(__idleon[A-Za-z0-9_]+)/g)) {
            const flag = m[1];
            if (flags.has(flag)) continue;
            const comments = [];
            for (let back = index - 1; back >= 0 && comments.length < 4; back--) {
                const text = lines[back].trim();
                if (text.startsWith('//')) {
                    comments.unshift(text.replace(/^\/\/\s?/, ''));
                } else if (text) {
                    break;
                }
            }
            flags.set(flag, comments.join(' '));
        }
    }
    return flags;
}

function parseMod(relativePath) {
    const source = fs.readFileSync(path.join(root, relativePath), 'utf8');
    const commands = [
        ...matchAll(source, /api\.command\('([^']+)'/g),
        ...matchAll(source, /commands: \[([^\]]+)\]/g).flatMap((text) => [...text.matchAll(/'([^']+)'/g)].map((m) => m[1])),
    ];
    const menus = [
        ...matchAll(source, /api\.menu\('([^']+)'/g),
        ...matchAll(source, /featureName: '([^']+)'/g),
    ];
    return {
        source,
        commands: unique(commands),
        menus: unique(menus),
        flags: matchAll(source, /(__idleonMod[A-Za-z0-9_]+)/g),
        customBlocks: matchAll(source, /_customBlock_[A-Za-z0-9_]+/g),
        holders: matchAll(source, /scripts\.ActorEvents_\d+/g),
        attributes: matchAll(source, /gga\.([A-Za-z][A-Za-z0-9_]*)/g),
        storageKeys: matchAll(source, /'(idleon-mod-[^']+)'/g),
        groups: matchAll(source, /GROUP = '([^']+)'/g),
    };
}

function notesFor(relativePath, njsFlags) {
    const info = parseMod(relativePath);
    const lines = [];
    lines.push(`# ${path.basename(relativePath)}`);
    lines.push('');
    lines.push(`- Source: \`${relativePath.replace(/\\/g, '/')}\``);
    lines.push(`- Backed up: ${new Date().toISOString()}`);
    lines.push(`- Size: ${info.source.length} characters`);
    if (info.groups.length) lines.push(`- Menu group(s): ${info.groups.map((group) => `\`${group}\``).join(', ')}`);
    lines.push('');
    lines.push('## How it works');
    lines.push('');
    if (info.customBlocks.length) {
        lines.push('Wraps/reads these game helpers:');
        for (const name of info.customBlocks) lines.push(`- \`${name}\``);
    } else {
        lines.push('- Uses game data directly (no `_customBlock_*` helper).');
    }
    if (info.holders.length) {
        lines.push('');
        lines.push('Holder classes referenced:');
        for (const holder of info.holders) lines.push(`- \`${holder}\``);
    }
    if (info.attributes.length) {
        lines.push('');
        lines.push('Game attributes read/written:');
        for (const attribute of info.attributes) lines.push(`- \`${attribute}\``);
    }
    if (info.storageKeys.length) {
        lines.push('');
        lines.push('localStorage keys:');
        for (const key of info.storageKeys) lines.push(`- \`${key}\``);
    }
    lines.push('');
    lines.push('## Commands');
    lines.push(info.commands.length ? info.commands.map((name) => `\`${name}\``).join(', ') : '(none)');
    lines.push('');
    lines.push('## F8 menu entries');
    lines.push(info.menus.length ? info.menus.map((name) => `\`${name}\``).join(', ') : '(none)');
    const relatedFlags = info.flags.filter((flag) => njsFlags.has(flag));
    lines.push('');
    lines.push('## N.js changes required');
    if (!relatedFlags.length) {
        lines.push('None - this mod only wraps live game functions.');
    } else {
        for (const flag of relatedFlags) {
            lines.push(`- \`window.${flag}\``);
            const note = njsFlags.get(flag);
            if (note) lines.push(`  - ${note}`);
        }
    }
    lines.push('');
    return lines.join('\n');
}

function writeNjsNotes(njsFlags) {
    const lines = [];
    lines.push('# N.js patch notes (src/cdp.mjs)');
    lines.push('');
    lines.push('The launcher patches the game script in memory before the mod bundle loads.');
    lines.push('Every toggle below is read at call time by the patched game code.');
    lines.push('');
    for (const [flag, note] of [...njsFlags].sort((a, b) => a[0].localeCompare(b[0]))) {
        lines.push(`## \`window.${flag}\``);
        lines.push('');
        lines.push(note || '(no comment in source)');
        lines.push('');
    }
    return lines.join('\n');
}

fs.mkdirSync(outRoot, { recursive: true });
const njsFlags = readNjsFlags();
fs.writeFileSync(path.join(outRoot, 'N_JS_NOTES.md'), writeNjsNotes(njsFlags));
fs.copyFileSync(path.join(root, 'src', 'cdp.mjs'), path.join(outRoot, 'cdp.mjs'));

let copied = 0;
for (const relativePath of config.bundle) {
    if (!relativePath.startsWith('mods/')) {
        continue;
    }
    const name = path.basename(relativePath, '.js');
    const dir = path.join(outRoot, name);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(path.join(root, relativePath), path.join(dir, path.basename(relativePath)));
    fs.writeFileSync(path.join(dir, 'NOTES.md'), notesFor(relativePath, njsFlags));
    copied++;
}
console.log(`Backed up ${copied} mods to ${outRoot}`);
