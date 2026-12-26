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
import {EPHEMERIS_ASSETS_DIR} from "./tools/packageFiles.mts";
import {writeFonts} from "./tools/font/font.mts";
import {glyphsAsText} from "../klncore/tools/glyphsAsText.mjs";

// communityDir is the sim's Community folder. Without it the package goes to build/ in the repository root.
// The fonts lie in the Assets folder of the instrument, beside the ephemeris file
const FONTS_DIR = EPHEMERIS_ASSETS_DIR;
const buildTargetDir = `${process.env.communityDir ?? '../build'}/falcon71-kln90b`;
const instrumentDir = `${buildTargetDir}/html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B`;

/**
 * Copies all resources to the build directory and inserts the version number from the package.json into the manifest.
 * It also writes the font files from the glyph tables in font/, and generates the ephemeris file from the sources in klncore/ephemeris/ and warns about unusual data in it. Once rollup
 * has written the bundle, it writes the layout.json from the files of the package.
 * @param userConfig
 * @returns {{generateBundle(*, *): void, writeBundle(): void}}
 */
function copyResourcesAndUpdateManifest(userConfig) {
	return {
		generateBundle(outputOptions, bundle) {
			fs.cpSync('resources', userConfig.outputPath, {recursive: true});
			const manifest = fs.readFileSync('resources/manifest.json', 'utf8');
			fs.writeFileSync(`${userConfig.outputPath}/manifest.json`, injectVersion(manifest, unitVersion(), 'manifest.json'));

			writeFonts(`${userConfig.outputPath}/${FONTS_DIR}`);
			writePackagedEphemeris(userConfig.outputPath, EPHEMERIS_ASSETS_DIR, generateEphemerisJson(EPHEMERIS_SOURCE_DIR));
			warnUnusualEphemeris(checkEphemerisSources(EPHEMERIS_SOURCE_DIR));
		},
		writeBundle() {
			writePackageLayout(userConfig.outputPath);
		}
	}
}

/**
 * Fails the build on an import cycle in the sources (#557). A class inside a cycle cannot move to klncore without its
 * cycle partners, so the cycles of the UI were removed and a new one stops the build. Cycles inside node_modules are not
 * ours and stay warnings, as does everything else.
 * @param warning
 * @param {function} warn
 */
function failOnImportCycle(warning, warn) {
	if (warning.code === 'CIRCULAR_DEPENDENCY' && !warning.ids.some(id => id.includes('node_modules'))) {
		throw new Error(`Import cycle (#557): ${warning.ids.join(' -> ')}`);
	}
	warn(warning);
}

export default {
	input: 'src/KLN90B.tsx',
	onwarn: failOnImportCycle,
	output: {
		sourcemap: true,
		dir: instrumentDir,
		format: 'es'
	},
	plugins: [
		sass({api: 'modern', output: `${instrumentDir}/KLN90B.css`}),
		klncoreAlias(),
		// The map's glyph table is imported as text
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