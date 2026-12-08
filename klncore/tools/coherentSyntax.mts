// Loaded by the units' rollup configs through Node's type stripping: erasable syntax only, no project imports.
import type {Plugin} from "rollup";

/**
 * What the sim's JavaScript engine cannot parse, and the build check for it.
 *
 * Coherent GT 2.0 in MSFS 2024 runs AppleWebKit/604.1.38. A script it cannot parse is not run at all: the instrument
 * never registers. One `!await` in the KLN 89 did that on 2026-12-08, and in the Black Square Duke the tablet and
 * several avionics stayed dark or in their self tests with it. The type check cannot see it, because the target es2017 has every construct below that our own sources
 * could reach: TypeScript lowers the newer syntax, but not a regular expression, not the code of a dependency, and
 * `!await x` is plain ES2017 that only this engine refuses.
 *
 * Every rule here was read in the sim, with `new Function(snippet)` in an instrument page;
 * test/unit/tools/coherentSyntax.test.ts has each snippet with what the engine did. A construct belongs here only
 * when the sim was seen to refuse it.
 */

/** A construct of a script that the sim's engine cannot parse: what it is, and where in the script */
export interface Unparseable {
    what: string;
    start: number;
    end: number;
}

/** A node of the ESTree that rollup's parser gives */
interface Node {
    type: string;
    start: number;
    end: number;
    [key: string]: unknown;
}

const LOGICAL_ASSIGNMENTS = ['??=', '||=', '&&='];

function isNode(value: unknown): value is Node {
    return typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';
}

/**
 * Whether the operand of a unary operator stands in parentheses. The tree does not keep them, so the text between the
 * operator and the operand says it; a comment there is not one
 */
function isParenthesized(code: string, unary: Node, operand: Node): boolean {
    const between = code.substring(unary.start + String(unary.operator).length, operand.start);
    return between.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').includes('(');
}

/** What the engine refuses in a regular expression literal, or null */
function regexProblem(pattern: string, flags: string): string | null {
    let inClass = false;
    for (let i = 0; i < pattern.length; i++) {
        const ch = pattern[i];
        if (ch === '\\') {
            const escaped = pattern[i + 1];
            if ((escaped === 'p' || escaped === 'P') && pattern[i + 2] === '{' && flags.includes('u')) {
                return 'a Unicode property escape in a regular expression';
            }
            i++;
        } else if (inClass) {
            inClass = ch !== ']';
        } else if (ch === '[') {
            inClass = true;
        } else if (pattern.startsWith('(?<', i)) {
            const next = pattern[i + 3];
            return next === '=' || next === '!' ? 'a lookbehind in a regular expression' : 'a named group in a regular expression';
        }
    }
    return null;
}

/** What the engine refuses in this node itself, not in its children, or null */
function problemOf(node: Node, code: string): string | null {
    switch (node.type) {
        case 'UnaryExpression': {
            const operand = node.argument as Node;
            // A prefix operator right before await is a syntax error for this engine; in parentheses it is not
            if (operand.type === 'AwaitExpression' && !isParenthesized(code, node, operand)) {
                return 'an await under a unary operator';
            }
            // new.target after a prefix operator is refused with or without parentheses
            if (operand.type === 'MetaProperty' && (operand.meta as { name?: string }).name === 'new') {
                return 'new.target under a unary operator';
            }
            return null;
        }
        case 'FunctionDeclaration':
        case 'FunctionExpression':
            return node.async === true && node.generator === true ? 'an async generator' : null;
        case 'ForOfStatement':
            return node.await === true ? 'for await' : null;
        case 'CatchClause':
            return node.param === null || node.param === undefined ? 'a catch without a binding' : null;
        case 'ChainExpression':
            return 'optional chaining';
        case 'LogicalExpression':
            return node.operator === '??' ? 'the ?? operator' : null;
        case 'AssignmentExpression':
            return LOGICAL_ASSIGNMENTS.includes(String(node.operator)) ? 'a logical assignment' : null;
        case 'PropertyDefinition':
            return 'a class field';
        case 'PrivateIdentifier':
            return 'a private name';
        case 'StaticBlock':
            return 'a class static block';
        case 'Literal': {
            if (typeof node.bigint === 'string') {
                return 'a BigInt literal';
            }
            const regex = node.regex as { pattern: string, flags: string } | undefined;
            if (regex !== undefined && regex !== null) {
                return regexProblem(regex.pattern, regex.flags);
            }
            if (typeof node.value === 'number' && code.substring(node.start, node.end).includes('_')) {
                return 'a numeric separator';
            }
            return null;
        }
        default:
            return null;
    }
}

/**
 * Every construct of a script that the sim's engine cannot parse, in the order of the script.
 * @param code the script
 * @param ast its ESTree, as rollup's parser gives it (`this.parse` of a plugin, `parseAst` of rollup/parseAst)
 */
export function unparseable(code: string, ast: unknown): Unparseable[] {
    const found: Unparseable[] = [];
    const visit = (node: Node): void => {
        const what = problemOf(node, code);
        if (what !== null) {
            found.push({what, start: node.start, end: node.end});
        }
        for (const key of Object.keys(node)) {
            const value = node[key];
            if (Array.isArray(value)) {
                for (const item of value) {
                    if (isNode(item)) {
                        // The object spread: a spread element among the properties of an object literal. An array
                        // spread and a spread argument parse
                        if (node.type === 'ObjectExpression' && item.type === 'SpreadElement') {
                            found.push({what: 'an object spread', start: item.start, end: item.end});
                        }
                        visit(item);
                    }
                }
            } else if (isNode(value)) {
                visit(value);
            }
        }
    };
    if (isNode(ast)) {
        visit(ast);
    }
    return found.sort((a, b) => a.start - b.start);
}

/** The longest piece of a construct that the build's message quotes */
const EXCERPT_LENGTH = 100;

/** The module of the chunk whose rendered code holds the text, or null */
function moduleOf(text: string, modules: { [id: string]: { code: string | null } }): string | null {
    for (const id of Object.keys(modules)) {
        const code = modules[id].code;
        if (code !== null && code !== undefined && code.includes(text)) {
            return id;
        }
    }
    return null;
}

/**
 * Rollup plugin that fails the build when the bundle has a construct the sim's engine cannot parse. It reads the
 * finished chunk, so it sees what ships: our sources as TypeScript has lowered them, and the code of the SDK.
 */
export function coherentSyntax(): Plugin {
    return {
        name: 'coherent-syntax',
        renderChunk(code, chunk) {
            const found = unparseable(code, this.parse(code));
            if (found.length === 0) {
                return null;
            }
            const lines = found.map(one => {
                const text = code.substring(one.start, one.end);
                const excerpt = text.length > EXCERPT_LENGTH ? `${text.substring(0, EXCERPT_LENGTH)}...` : text;
                const line = code.substring(0, one.start).split('\n').length;
                const module = moduleOf(text, chunk.modules);
                return `  ${one.what}: ${excerpt.replace(/\s+/g, ' ')}\n`
                    + `    ${chunk.fileName}:${line}, ${module === null ? 'module not found' : `from ${module}`}`;
            });
            this.error(`Coherent GT cannot parse ${chunk.fileName}, so the sim would load nothing of the unit `
                + `(klncore/tools/coherentSyntax.mts):\n${lines.join('\n')}`);
        },
    };
}
