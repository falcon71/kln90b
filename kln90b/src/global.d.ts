declare module '*.scss';

/** A glyph table (font/*.glyphs), imported as its text by the bundle and the tests (tools/glyphsAsText.mjs) */
declare module '*.glyphs' {
    const text: string;
    export default text;
}
