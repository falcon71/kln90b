import typescript from '@rollup/plugin-typescript';
import resolve from '@rollup/plugin-node-resolve';
import scss from "rollup-plugin-scss";
import versionInjector from "rollup-plugin-version-injector";
import fs from "fs";
import {
	checkEphemerisSources,
	EPHEMERIS_SOURCE_DIR,
	generateEphemerisJson,
	warnUnusualEphemeris,
	writePackagedEphemeris
} from "../klncore/tools/ephemeris.mts";
import {KLNCORE_FILTER_ROOT, klncoreAlias} from "../klncore/tools/rollupKlncore.mjs";
import {copyMsa} from "../klncore/tools/msaAsset.mts";
import {writePackageLayout} from "../klncore/tools/packageLayout.mts";
import {coherentSyntax} from "../klncore/tools/coherentSyntax.mts";
import {EPHEMERIS_ASSETS_DIR} from "./tools/packageFiles.mts";
import {writeFonts} from "./tools/font/font.mts";
import {glyphsAsText} from "../klncore/tools/glyphsAsText.mjs";

// communityDir is the sim's Community folder. Without it the package goes to build/ in the repository root.
// The fonts lie in the Assets folder of the instrument, beside the ephemeris file
const FONTS_DIR = EPHEMERIS_ASSETS_DIR;
const buildTargetDir = `${process.env.communityDir ?? '../build'}/falcon71-kln90b`;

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
			const packageFile = JSON.parse(fs.readFileSync('package.json', 'utf8'));
			const version = packageFile.version;

			fs.cpSync('resources', userConfig.outputPath, {recursive: true});
			let content = fs.readFileSync('resources/manifest.json', 'utf8');
			content = content.replace('[VI]{version}[/VI]', version);
			fs.writeFileSync(`${userConfig.outputPath}/manifest.json`, content);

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
		dir: `${buildTargetDir}/html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B`,
		format: 'es'
	},
	plugins: [
		scss({ fileName: 'KLN90B.css' }),
		klncoreAlias(),
		// The map's glyph table is imported as text
		glyphsAsText(),
		resolve(),
		// msa.json of the core, beside the ephemeris file
		copyMsa(`${buildTargetDir}/${EPHEMERIS_ASSETS_DIR}`),
		copyResourcesAndUpdateManifest({
			outputPath: buildTargetDir,
		}),
		versionInjector({
			injectInComments: false,
		}),
		// The plugin compiles what lies under its filter root, by default this folder. The core lies beside it.
		typescript({filterRoot: KLNCORE_FILTER_ROOT}),
		// Fails the build on syntax the sim's engine cannot parse: such a script is not run at all
		coherentSyntax(),
	]
}