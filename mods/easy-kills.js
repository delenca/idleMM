(function easyKillsFeature() {
    'use strict';

    if (!window.IdleonMod) {
        console.error('[idleon-mod] Easy Kills requires the runtime');
        return;
    }

    const api = window.IdleonMod;
    const DAMAGE_FLAG = '__idleonEasyKillsDamagePatch';
    const definitionOriginals = new Map();
    const liveHpOriginals = new Map();
    const behaviorOriginals = new Map();

    let enabled = false;
    let damageHolder = null;
    let damageName = null;
    let originalDamage = null;
    let patchedDamage = null;

    function getDefinitions() {
        const gga = api.getGGA();
        const definitions = gga && gga.MonsterDefinitionsGET && gga.MonsterDefinitionsGET.h;
        return definitions || null;
    }

    function rememberDefinition(definition) {
        if (!definition || definitionOriginals.has(definition)) {
            return;
        }
        const values = definition.h || definition;
        definitionOriginals.set(definition, {
            MonsterHPTotal: values.MonsterHPTotal,
            MonsterHP: values.MonsterHP,
            hasMonsterHP: Object.prototype.hasOwnProperty.call(values, 'MonsterHP'),
            Damages: Array.isArray(values.Damages) ? values.Damages.slice() : null,
        });
    }

    function patchDefinitions() {
        const definitions = getDefinitions();
        if (!definitions) {
            return 0;
        }
        let patched = 0;
        for (const name of Object.keys(definitions)) {
            const definition = definitions[name];
            const values = definition && (definition.h || definition);
            if (!values || (!Object.prototype.hasOwnProperty.call(values, 'MonsterHPTotal') && !Array.isArray(values.Damages))) {
                continue;
            }
            rememberDefinition(definition);
            let changed = false;
            if (values.MonsterHPTotal !== 1) {
                values.MonsterHPTotal = 1;
                changed = true;
            }
            if (Object.prototype.hasOwnProperty.call(values, 'MonsterHP') && values.MonsterHP !== 1) {
                values.MonsterHP = 1;
                changed = true;
            }
            if (Array.isArray(values.Damages)) {
                for (let i = 0; i < values.Damages.length; i++) {
                    if (values.Damages[i] !== 1) {
                        values.Damages[i] = 1;
                        changed = true;
                    }
                }
            }
            if (changed) {
                patched++;
            }
        }
        return patched;
    }

    function restoreDefinitions() {
        for (const [definition, original] of definitionOriginals) {
            const values = definition && (definition.h || definition);
            if (!values) {
                continue;
            }
            values.MonsterHPTotal = original.MonsterHPTotal;
            if (original.hasMonsterHP) {
                values.MonsterHP = original.MonsterHP;
            } else if (Object.prototype.hasOwnProperty.call(values, 'MonsterHP')) {
                delete values.MonsterHP;
            }
            if (Array.isArray(values.Damages) && original.Damages) {
                values.Damages.length = 0;
                for (const value of original.Damages) {
                    values.Damages.push(value);
                }
            }
        }
        definitionOriginals.clear();
    }

    function patchLiveMonsters() {
        const gga = api.getGGA();
        if (!gga) {
            return 0;
        }

        const hp = gga.MonsterHP;
        if (Array.isArray(hp)) {
            for (let i = 0; i < hp.length; i++) {
                if (Number(hp[i]) > 0) {
                    if (!liveHpOriginals.has(i)) {
                        liveHpOriginals.set(i, hp[i]);
                    }
                    if (hp[i] !== 1) {
                        hp[i] = 1;
                    }
                }
            }
        }

        let actors = 0;
        const monsters = gga.MapMonstersList;
        if (Array.isArray(monsters)) {
            for (const actor of monsters) {
                const behaviors = actor && actor.behaviors;
                let behavior = null;
                try {
                    behavior = behaviors && typeof behaviors.getBehavior === 'function'
                        ? behaviors.getBehavior('ActorEvents_1')
                        : null;
                } catch {
                    behavior = null;
                }
                if (!behavior || behaviorOriginals.has(behavior)) {
                    continue;
                }
                behaviorOriginals.set(behavior, {
                    _MonsterHPtot: behavior._MonsterHPtot,
                    _MonsterHPtotal: behavior._MonsterHPtotal,
                    _MonsterHPtotal2: behavior._MonsterHPtotal2,
                });
                if (behavior._MonsterHPtot !== 1) {
                    behavior._MonsterHPtot = 1;
                }
                if (behavior._MonsterHPtotal !== 1) {
                    behavior._MonsterHPtotal = 1;
                }
                if (behavior._MonsterHPtotal2 !== 1) {
                    behavior._MonsterHPtotal2 = 1;
                }
                actors++;
            }
        }
        return actors;
    }

    function restoreLiveMonsters() {
        const gga = api.getGGA();
        const hp = gga && gga.MonsterHP;
        if (Array.isArray(hp)) {
            for (const [index, value] of liveHpOriginals) {
                if (index < hp.length) {
                    hp[index] = value;
                }
            }
        }
        for (const [behavior, original] of behaviorOriginals) {
            behavior._MonsterHPtot = original._MonsterHPtot;
            behavior._MonsterHPtotal = original._MonsterHPtotal;
            behavior._MonsterHPtotal2 = original._MonsterHPtotal2;
        }
        liveHpOriginals.clear();
        behaviorOriginals.clear();
    }

    function findDamageFunction() {
        const game = api.getGame();
        if (!game) {
            return null;
        }
        for (const key of Object.keys(game)) {
            const holder = game[key];
            if (holder && typeof holder._customBlock_MonsterDamage === 'function') {
                return { holder, name: '_customBlock_MonsterDamage' };
            }
        }
        return null;
    }

    function ensureDamagePatch() {
        if (originalDamage && patchedDamage) {
            return true;
        }
        const found = findDamageFunction();
        if (!found) {
            return false;
        }
        damageHolder = found.holder;
        damageName = found.name;
        originalDamage = found.holder[found.name];
        patchedDamage = function (...args) {
            const result = originalDamage.apply(this, args);
            if (!enabled) {
                return result;
            }
            const gga = api.getGGA();
            if (gga && gga.DNSM && gga.DNSM.h) {
                gga.DNSM.h.MonsterDmgRedux = 1;
            }
            return 1;
        };
        patchedDamage[DAMAGE_FLAG] = true;
        found.holder[found.name] = patchedDamage;
        return true;
    }

    function restoreDamagePatch() {
        if (damageHolder && damageName && originalDamage) {
            const current = damageHolder[damageName];
            if (current === patchedDamage || (current && current[DAMAGE_FLAG])) {
                damageHolder[damageName] = originalDamage;
            }
        }
        damageHolder = null;
        damageName = null;
        originalDamage = null;
        patchedDamage = null;
    }

    function apply(on) {
        if (on) {
            enabled = true;
            patchDefinitions();
            patchLiveMonsters();
            if (!ensureDamagePatch()) {
                api.log('Easy Kills: monster damage helper not available yet; retrying');
            }
            api.log('Easy Kills enabled: enemies have 1 HP and deal 1 damage on every map');
            return true;
        }
        enabled = false;
        restoreDamagePatch();
        restoreLiveMonsters();
        restoreDefinitions();
        api.log('Easy Kills disabled');
        return true;
    }

    function toggle() {
        apply(!enabled);
    }

    function statusSample() {
        const definitions = getDefinitions();
        if (!definitions) {
            return '';
        }
        for (const name of Object.keys(definitions)) {
            const values = definitions[name] && (definitions[name].h || definitions[name]);
            if (values && Object.prototype.hasOwnProperty.call(values, 'MonsterHPTotal')) {
                return `Sample ${name}: HP ${values.MonsterHPTotal}, damage ${Array.isArray(values.Damages) ? values.Damages[0] : 'n/a'}`;
            }
        }
        return '';
    }

    api.command('easykills', toggle, 'set all enemy HP and damage to 1', { world: 'all' });
    api.menu('Easy Kills', toggle, 'enemies have 1 HP and deal 1 damage on every map', { world: 'all' });
    api.feature({
        name: 'Easy Kills',
        world: 'all',
        active: () => enabled,
        status() {
            const gga = api.getGGA();
            const hp = gga && Array.isArray(gga.MonsterHP)
                ? gga.MonsterHP.filter((value) => Number(value) > 0).length
                : 0;
            return [
                `Easy Kills: ${enabled ? 'ON' : 'OFF'}`,
                statusSample(),
                `Live monsters at 1 HP: ${hp}`,
                'Toggle via F8 menu > Easy Kills',
            ];
        },
    });

    api.onTick(() => {
        if (!enabled) {
            return;
        }
        patchDefinitions();
        patchLiveMonsters();
        ensureDamagePatch();
    }, 500);

    api.onCleanup(() => {
        enabled = false;
        restoreDamagePatch();
        restoreLiveMonsters();
        restoreDefinitions();
    });
})();
