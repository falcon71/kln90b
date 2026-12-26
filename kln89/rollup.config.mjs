import resolve from '@rollup/plugin-node-resolve';
import sass from "rollup-plugin-sass";
import fs from "fs";
import {
	checkEphemerisSources,
	EPHEMERIS_SOURCE_DIR,
	generateEphemerisJson,
	warnUnusualEphemeris,
	writePackagedEphemeris
} from "../klncore/tools/ephemeris.mts";
import {klncoreAlias} from "../klncore/tools/rollupKlncore.mjs";
import {copyMsa} from "../klncore/tools/msaAsset.mts";
import {writePackageLayout} from "../klncore/tools/packageLayout.mts";
import {coherentSyntax} from "../klncore/tools/coherentSyntax.mts";
import {IMPORT_EXTENSIONS, typescriptBundle} from "../klncore/tools/typescriptBundle.mts";
import {injectVersion, unitVersion, versionInSource} from "../klncore/tools/version.mts";
import {glyphsAsText} from "../klncore/tools/glyphsAsText.mjs";
import {writeFonts} from "./tools/font/font.mts";
import {ASSETS_DIR, BUNDLE_FILE, EPHEMERIS_ASSETS_DIR, INSTRUMENT_DIR, STYLESHEET_FILE} from "./tools/packageFiles.mts";

// communityDir is the sim's Community folder. Without it the package goes to build/ in the repository root.
const buildTargetDir = `${process.env.communityDir ?? '../build'}/falcon71-kln89`;
const instrumentDir = `${buildTargetDir}/${INSTRUMENT_DIR}`;

/**
 * Copies all resources to the build directory and inserts the version number from the package.json into the manifest.
 * It also writes the font files from the glyph tables in font/, and generates the receiver's ephemeris file from the
 * sources in klncore/ephemeris/ and warns about unusual data in it, as the KLN 90B's build does. The ephemeris file is
 * also the one the bridge page of an aircraft probes for (kln89/CLAUDE.md). Once rollup has written the bundle, it writes
 * the layout.json from the files of the package.
 * @param userConfig
 * @returns {{generateBundle(): void, writeBundle(): void}}
 */
function copyResourcesAndUpdateManifest(userConfig) {
	return {
		generateBundle() {
			fs.cpSync('resources', userConfig.outputPath, {recursive: true});
			const manifest = fs.readFileSync('resources/manifest.json', 'utf8');
			fs.writeFileSync(`${userConfig.outputPath}/manifest.json`, injectVersion(manifest, unitVersion(), 'manifest.json'));

			writeFonts(`${userConfig.outputPath}/${INSTRUMENT_DIR}/${ASSETS_DIR}`);
			writePackagedEphemeris(userConfig.outputPath, EPHEMERIS_ASSETS_DIR, generateEphemerisJson(EPHEMERIS_SOURCE_DIR));
			warnUnusualEphemeris(checkEphemerisSources(EPHEMERIS_SOURCE_DIR));
		},
		writeBundle() {
			writePackageLayout(userConfig.outputPath);
		}
	}
}

export default {
	input: 'src/KLN89B.tsx',
	output: {
		sourcemap: true,
		// TEMPORARY: the path and file names of the KLN 90B, so that an aircraft built for the KLN 90B loads the unit
		dir: instrumentDir,
		entryFileNames: BUNDLE_FILE,
		format: 'es'
	},
	plugins: [
		// TEMPORARY: the stylesheet under the name of the KLN 90B's, which the bridge page of an aircraft links
		sass({api: 'modern', output: `${instrumentDir}/${STYLESHEET_FILE}`}),
		klncoreAlias(),
		// NAV 4's map draws from the pictures of font/map.glyphs, imported as text (src/controls/map/Nav4Map.tsx)
		glyphsAsText(),
		resolve({extensions: IMPORT_EXTENSIONS}),
		// msa.json of the core, beside the ephemeris file
		copyMsa(`${buildTargetDir}/${EPHEMERIS_ASSETS_DIR}`),
		copyResourcesAndUpdateManifest({
			outputPath: buildTargetDir,
		}),
		// The sources that ship, the core's among them, against what Coherent GT has
		typescriptBundle('tsconfig.src.json'),
		versionInSource(unitVersion()),
		// Fails the build on syntax the sim's engine cannot parse: such a script is not run at all
		coherentSyntax(),
	]
}
