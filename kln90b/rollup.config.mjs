import typescript from '@rollup/plugin-typescript';
import resolve from '@rollup/plugin-node-resolve';
import scss from "rollup-plugin-scss";
import versionInjector from "rollup-plugin-version-injector";
import fs from "fs";
import {
	checkEphemerisSources,
	EPHEMERIS_SOURCE_DIR,
	generateEphemerisJson,
	writePackagedEphemeris
} from "../klncore/tools/ephemeris.mts";
import {KLNCORE_FILTER_ROOT, klncoreAlias} from "../klncore/tools/rollupKlncore.mjs";
import {writePackageLayout} from "../klncore/tools/packageLayout.mts";

// communityDir is the sim's Community folder. Without it the package goes to build/ in the repository root.
const buildTargetDir = `${process.env.communityDir ?? '../build'}/falcon71-kln90b`;

/** Where the generated ephemeris file lies in the packaged community folder. */
const ASSETS_DIR = 'html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B/Assets';

/**
 * Prints the unusual records of the shipped ephemeris in a banner (#550). The build goes on; the unit test
 * klncore/test/unit/ShippedEphemeris.test.ts fails on them.
 * @param {string[]} warnings
 */
function warnUnusualEphemeris(warnings) {
	if (warnings.length === 0) {
		return;
	}
	const rule = '='.repeat(100);
	console.warn([
		rule,
		'EPHEMERIS WARNING: the RINEX file in klncore/ephemeris/ has unusual data. It would stay in the unit until the next update;',
		'take the file of another day (klncore/ephemeris/README.md).',
		...warnings.map(w => `    ${w}`),
		rule,
	].join('\n'));
}

/**
 * Copies all resources to the build directory and inserts the version number from the package.json into the manifest.
 * It also generates the ephemeris file from the sources in klncore/ephemeris/ and warns about unusual data in it. Once rollup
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

			writePackagedEphemeris(userConfig.outputPath, ASSETS_DIR, generateEphemerisJson(EPHEMERIS_SOURCE_DIR));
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
		resolve(),
		copyResourcesAndUpdateManifest({
			outputPath: buildTargetDir,
		}),
		versionInjector({
			injectInComments: false,
		}),
		// The plugin compiles what lies under its filter root, by default this folder. The core lies beside it.
		typescript({filterRoot: KLNCORE_FILTER_ROOT}),
	]
}