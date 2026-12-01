import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8'));
const outputPath = path.resolve(root, '..', 'IdleOnMod.exe');

// Everything the launcher needs at runtime, including every file that is
// injected into the game by buildBundle().
const runtimeFiles = [
    'Launch.bat',
    'launcher.mjs',
    'config.json',
    'src/cdp.mjs',
    'src/mini-websocket.mjs',
    ...config.bundle,
];

const uniqueFiles = [...new Set(runtimeFiles)];
for (const relativePath of uniqueFiles) {
    const filePath = path.join(root, relativePath);
    if (!fs.existsSync(filePath)) {
        throw new Error(`Missing runtime file: ${relativePath}`);
    }
}

const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'idleon-mod-exe-'));
const sedPath = path.join(staging, '..', `idleon-mod-${path.basename(staging)}.sed`);

try {
    uniqueFiles.forEach((relativePath, index) => {
        const destination = path.join(staging, relativePath);
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.copyFileSync(path.join(root, relativePath), destination);
    });

    // IExpress flattens the source list, so rewrite the two files that refer
    // to files by relative path before packaging them.
    const stagedLauncherPath = path.join(staging, 'launcher.mjs');
    const stagedLauncher = fs
        .readFileSync(stagedLauncherPath, 'utf8')
        .replace("from './src/cdp.mjs'", "from './cdp.mjs'");
    fs.writeFileSync(stagedLauncherPath, stagedLauncher);

    const stagedConfigPath = path.join(staging, 'config.json');
    const stagedConfig = {
        ...config,
        bundle: config.bundle.map((relativePath) => path.basename(relativePath)),
    };
    fs.writeFileSync(stagedConfigPath, JSON.stringify(stagedConfig, null, 2));

    const strings = [
        'InstallPrompt=',
        'DisplayLicense=',
        'FinishMessage=',
        `TargetName=${outputPath}`,
        'FriendlyName=IdleOn Mod Launcher',
        'AppLaunched=cmd.exe /c Launch.bat',
        'PostInstallCmd=<None>',
        'AdminQuietInstCmd=',
        'UserQuietInstCmd=',
        ...uniqueFiles.map((relativePath, index) => `FILE${index}="${relativePath}"`),
    ].join('\n');

    const sourceEntries = uniqueFiles
        .map((_relativePath, index) => `%FILE${index}%=`)
        .join('\n');

    const sed = `[Version]
Class=IEXPRESS
SEDVersion=3
[Options]
PackagePurpose=InstallApp
ShowInstallProgramWindow=1
HideExtractAnimation=1
UseLongFileName=1
InsideCompressed=1
CAB_FixedSize=0
CAB_ResvCodeSigning=0
RebootMode=N
InstallPrompt=%InstallPrompt%
DisplayLicense=%DisplayLicense%
FinishMessage=%FinishMessage%
TargetName=%TargetName%
FriendlyName=%FriendlyName%
AppLaunched=%AppLaunched%
PostInstallCmd=%PostInstallCmd%
AdminQuietInstCmd=%AdminQuietInstCmd%
UserQuietInstCmd=%UserQuietInstCmd%
SourceFiles=SourceFiles
[Strings]
${strings}
[SourceFiles]
SourceFiles0=${staging}${path.sep}
[SourceFiles0]
${sourceEntries}
`;

    fs.writeFileSync(sedPath, sed, 'utf8');

    if (fs.existsSync(outputPath)) {
        fs.unlinkSync(outputPath);
    }

    execFileSync('iexpress.exe', ['/N', '/Q', sedPath], {
        windowsHide: true,
        timeout: 120000,
        stdio: 'inherit',
    });

    if (!fs.existsSync(outputPath)) {
        throw new Error(`IExpress did not create ${outputPath}`);
    }

    console.log(`Built ${outputPath}`);
} finally {
    fs.rmSync(staging, { recursive: true, force: true });
    if (fs.existsSync(sedPath)) {
        fs.unlinkSync(sedPath);
    }
}
