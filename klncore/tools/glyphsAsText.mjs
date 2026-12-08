import fs from 'node:fs';

/**
 * A rollup (and Vite) plugin: a glyph table (a unit's font/*.glyphs) is imported as its text, so that a unit's map draws
 * from the table, the only source of its pictures (the core's src/map/MapGlyphs.ts parses it). Each unit's
 * src/global.d.ts declares such a module.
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
