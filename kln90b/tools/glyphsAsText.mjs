import fs from 'node:fs';

/**
 * A rollup (and Vite) plugin: a glyph table (font/*.glyphs) is imported as its text, so that the map draws from the
 * table, the only source of its pictures (src/controls/Canvas.tsx). src/global.d.ts declares such a module.
 */
export function glyphsAsText() {
	return {
		name: 'glyphs-as-text',
		enforce: 'pre',
		load(id) {
			if (!id.endsWith('.glyphs')) {
				return null;
			}
			return `export default ${JSON.stringify(fs.readFileSync(id, 'utf8'))};`;
		},
	};
}
