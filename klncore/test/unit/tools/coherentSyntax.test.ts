import {describe, expect, it} from 'vitest';
import {parseAst} from 'rollup/parseAst';
import {coherentSyntax, unparseable} from '../../../tools/coherentSyntax.mjs';

/** What the check calls an await under a prefix operator */
const UNARY_AWAIT = 'an await under a unary operator';
const UNARY_NEW_TARGET = 'new.target under a unary operator';

/**
 * What the sim's engine did with each snippet: read in an instrument page of MSFS 2024 with `new Function(snippet)` on
 * 2026-12-08 (Coherent GT 2.0, AppleWebKit/604.1.38). An empty list: it parsed. Otherwise it threw a SyntaxError, and
 * the list is what the check must call the construct. A snippet the sim has not seen does not belong here.
 */
const SIM: [string, string[]][] = [
    // Parsed
    ['class A { m(a, ...b){ var [x, y = 1] = a; return `${x}` + Math.max(...b); } } var f = (a) => a;', []],
    ['function* g(){ yield 1; } for (var v of g()) {}', []],
    ['var a = 2 ** 3; a **= 2;', []],
    ['async function f(){ await g(); } var h = async (a) => { await a; };', []],
    ['function f(a, b,){ } f(1, 2,);', []],
    ['async function f(){ return await await g(); }', []],
    ['async function f(){ return !(await g()); }', []],
    ['async function f(){ if (!(await g())) { return 1; } }', []],
    ['async function f(){ return ! /* c */ (await g()); }', []],
    ['async function f(){ return 1 + await g() || await h(); }', []],
    ['async function f(){ return k(await g(), `${await h()}`); }', []],
    ['async function f(){ return (await g()) ? 1 : 2; }', []],
    ['async function f(){ for (var a of await g()) {} }', []],
    ['async function f(){ return (await g()) ** 2; }', []],
    ['function* f(){ var a = !(yield 1); }', []],
    ['var a = !(async () => 1);', []],
    ['var {a, ...rest} = b;', []],
    ['function f({a, ...b}){}', []],
    ['var a = [...b]; function f(...c){}', []],
    ['var r = /a.b/s;', []],
    ['var r = /a/yu;', []],
    ['var r = /(?:a)(?=b)(?!c)/;', []],
    ['var r = /\\(?<a/;', []],
    ['var r = /[(?<a]/;', []],
    ['var r = /\\p{L}/;', []],
    ['var r = /(a)\\k<x>/;', []],
    ['function f(){ return import("x"); }', []],
    ['var k = "a"; var o = { get x(){ return 1; }, set x(v){}, [k]: 1, k };', []],
    ['class A { async m(){ return (async () => { await 1; })(); } }', []],
    ['class A { static async m(){ } static get x(){ return 1; } }', []],
    ['function F(){ return new.target === undefined; }', []],
    ['var a = 0o17 + 0b11;', []],

    // A prefix operator before await or new.target
    ['async function f(){ if (!await g()) { return 1; } }', [UNARY_AWAIT]],
    ['class A { async m(){ if (!await g()) { return 1; } } }', [UNARY_AWAIT]],
    ['async function f(){ var a = !await g(); return a; }', [UNARY_AWAIT]],
    ['async function f(){ if (!await g() || h) { return 1; } }', [UNARY_AWAIT]],
    ['var f = async () => { if (!await g()) { return 1; } };', [UNARY_AWAIT]],
    ['async function f(){ while (!await g()) { } }', [UNARY_AWAIT]],
    ['async function f(){ return typeof await g(); }', [UNARY_AWAIT]],
    ['async function f(){ return -await g(); }', [UNARY_AWAIT]],
    ['async function f(){ return +await g(); }', [UNARY_AWAIT]],
    ['async function f(){ return ~await g(); }', [UNARY_AWAIT]],
    ['async function f(){ return void await g(); }', [UNARY_AWAIT]],
    ['async function f(){ return delete await g(); }', [UNARY_AWAIT]],
    ['async function f(){ return !!await g(); }', [UNARY_AWAIT]],
    ['async function f(){ return ! /* c */ await g(); }', [UNARY_AWAIT]],
    ['async function f(){ return ! /* ( */ await g(); }', [UNARY_AWAIT]],
    ['async function f(){ return ! // (\n await g(); }', [UNARY_AWAIT]],
    ['async function f(){ return `${!await g()}`; }', [UNARY_AWAIT]],
    ['function F(){ return !new.target; }', [UNARY_NEW_TARGET]],
    ['function F(){ return typeof new.target; }', [UNARY_NEW_TARGET]],
    ['function F(){ return !(new.target); }', [UNARY_NEW_TARGET]],
    ['function F(a = 1){ if (!new.target) { return new F(a); } }', [UNARY_NEW_TARGET]],

    // Newer than ES2017
    ['var a = {...b, c: 1};', ['an object spread']],
    ['f({...a});', ['an object spread']],
    ['async function* f(){ yield 1; }', ['an async generator']],
    ['class A { async *m(){ yield 1; } }', ['an async generator']],
    ['async function f(){ for await (var a of b) {} }', ['for await']],
    ['try { a(); } catch { }', ['a catch without a binding']],
    ['var a = b?.c;', ['optional chaining']],
    ['var a = b?.();', ['optional chaining']],
    ['var a = b ?? c;', ['the ?? operator']],
    ['var a = 10n;', ['a BigInt literal']],
    ['var a; a ??= 1; a ||= 2; a &&= 3;', ['a logical assignment']],
    ['var a = 1_000;', ['a numeric separator']],
    ['class A { x = 1; }', ['a class field']],
    ['class A { static x = 1; }', ['a class field']],
    ['class A { #x = 1; m(){ return this.#x; } }', ['a class field', 'a private name']],
    ['class A { #m(){ return 1; } n(){ return this.#m(); } }', ['a private name']],
    ['class A { static { A.x = 1; } }', ['a class static block']],

    // Regular expressions the engine does not know
    ['var r = /(?<year>\\d{4})/;', ['a named group in a regular expression']],
    ['var r = /(?<=a)b/;', ['a lookbehind in a regular expression']],
    ['var r = /(?<!a)b/;', ['a lookbehind in a regular expression']],
    ['var r = /\\p{L}/u;', ['a Unicode property escape in a regular expression']],
    ['var r = /\\P{L}/u;', ['a Unicode property escape in a regular expression']],
];

/** The kinds of construct the check finds in a script, each once, sorted */
function kinds(code: string): string[] {
    return [...new Set(unparseable(code, parseAst(code)).map(found => found.what))].sort();
}

describe('unparseable', () => {
    it('agrees with the sim\'s engine on every snippet read there', () => {
        for (const [code, problems] of SIM) {
            expect(kinds(code), code).toEqual([...problems].sort());
        }
    });

    it('gives the place of a construct in the script', () => {
        const code = 'async function f(){\n    if (ready && !await g(1)) {\n        return 1;\n    }\n}';
        expect(unparseable(code, parseAst(code))).toEqual([
            {what: UNARY_AWAIT, start: code.indexOf('!await'), end: code.indexOf('!await') + '!await g(1)'.length},
        ]);
    });

    it('finds every construct of a script, in the order of the script', () => {
        const code = 'var a = b ?? c;\nasync function f(){ return !await g() || typeof await h(); }\nvar d = {...a};';
        expect(unparseable(code, parseAst(code)).map(found => [found.what, code.substring(found.start, found.end)])).toEqual([
            ['the ?? operator', 'b ?? c'],
            [UNARY_AWAIT, '!await g()'],
            [UNARY_AWAIT, 'typeof await h()'],
            ['an object spread', '...a'],
        ]);
    });
});

/** The chunk rollup hands to renderChunk, as far as the plugin reads it */
function chunk(modules: Record<string, string>): { fileName: string, modules: Record<string, { code: string }> } {
    const rendered: Record<string, { code: string }> = {};
    for (const [id, code] of Object.entries(modules)) {
        rendered[id] = {code};
    }
    return {fileName: 'KLN90B.js', modules: rendered};
}

/** Calls the plugin's renderChunk as rollup does, with a context whose error throws, as rollup's does */
function render(code: string, modules: Record<string, string>): unknown {
    const context = {
        parse: parseAst,
        error: (message: string): never => {
            throw new Error(message);
        },
    };
    const hook = coherentSyntax().renderChunk as unknown as (this: typeof context, code: string, chunk: unknown) => unknown;
    return hook.call(context, code, chunk(modules));
}

describe('coherentSyntax', () => {
    const good = 'async function a(){\n    if (!(await g())) {\n        return 1;\n    }\n}';
    const bad = 'async function b(){\n    if (!await isSidStarFlyOver(facility)) {\n        return 1;\n    }\n}';

    it('leaves a script the sim can parse as it is', () => {
        expect(render(good, {'E:/repo/kln89/src/A.ts': good})).toBeNull();
    });

    it('fails the build on a script the sim cannot parse, with the construct, its line of the bundle and its module', () => {
        const code = `${good}\n${bad}`;
        expect(() => render(code, {'E:/repo/kln89/src/A.ts': good, 'E:/repo/kln89/src/controls/FlightplanList.tsx': bad}))
            .toThrow(new Error(
                'Coherent GT cannot parse KLN90B.js, so the sim would load nothing of the unit (klncore/tools/coherentSyntax.mts):\n'
                + '  an await under a unary operator: !await isSidStarFlyOver(facility)\n'
                + '    KLN90B.js:7, from E:/repo/kln89/src/controls/FlightplanList.tsx',
            ));
    });

    it('names every construct, and says so when it cannot tell the module', () => {
        const code = 'var a = b ?? c;\nvar d = {...a};';
        expect(() => render(code, {})).toThrow(new Error(
            'Coherent GT cannot parse KLN90B.js, so the sim would load nothing of the unit (klncore/tools/coherentSyntax.mts):\n'
            + '  the ?? operator: b ?? c\n'
            + '    KLN90B.js:1, module not found\n'
            + '  an object spread: ...a\n'
            + '    KLN90B.js:2, module not found',
        ));
    });
});
