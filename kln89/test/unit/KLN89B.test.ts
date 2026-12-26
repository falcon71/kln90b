// @vitest-environment happy-dom
/// <reference types="node" />
import {afterEach, describe, expect, it, vi} from 'vitest';
import fs from 'fs';
import '../../src/KLN89B';
import {KLN89BCore} from '../../src/KLN89BCore';
import {ELEMENT_NAME, INSTRUMENT_PATH, TEMPLATE_ID} from '../../src/BorrowedIdentity';
import {ASSETS_DIR, BUNDLE_FILE, EPHEMERIS_ASSETS_DIR, INSTRUMENT_DIR, STYLESHEET_FILE} from '../../tools/packageFiles.mjs';

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

// TEMPORARY, all of it: what an aircraft built for the KLN 90B refers to (kln89/CLAUDE.md).
// An aircraft either names our template file in its panel.cfg, or it brings a bridge page of its own (the wiki's
// "Hot Swapping and Package Detection"; seen in the Black Square Turbine Duke, 2026-12-03). The bridge page
// - looks for Assets/gps_ephemeris.json of the package and shows "package not found" without it (the build generates
//   the file, the receiver's ephemeris),
// - then loads KLN90B.js, which has to register the element kln-90b,
// - holds the template itself, under the id KLN90B,
// - and links KLN90B.css, which is the unit's stylesheet under that name.
const PACKAGE = 'resources/html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B';

/** A new instrument of the class that KLN89B.tsx registers (the core's fake registerInstrument keeps it) */
function instrument(): any {
    const Cls = (globalThis as any).__registeredInstruments.get('kln-90b');
    return new Cls();
}

describe('KLN89B instrument', () => {
    it('registers under the element name of the KLN 90B, which the bridge page of an aircraft expects', () => {
        expect(ELEMENT_NAME).toBe('kln-90b');
        expect([...(globalThis as any).__registeredInstruments.keys()]).toEqual(['kln-90b']);
    });

    it('has the template id of the KLN 90B, in its own template file as in the bridge page of an aircraft', () => {
        const html = fs.readFileSync(`${PACKAGE}/KLN90B.html`, 'utf8');
        expect(/<script id="([^"]+)" type="text\/html">/.exec(html)![1]).toBe('KLN90B');
        expect(TEMPLATE_ID).toBe('KLN90B');
        expect(instrument().templateID).toBe('KLN90B');
    });

    it('generates the file the package detection of an aircraft looks for into the Assets folder of the instrument', () => {
        expect(ASSETS_DIR).toBe('Assets');
        // The path the build writes it to, as a literal: a change of the instrument folder moves it with it, on purpose
        expect(EPHEMERIS_ASSETS_DIR).toBe('html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B/Assets');
        expect(EPHEMERIS_ASSETS_DIR).toBe(`${INSTRUMENT_DIR}/${ASSETS_DIR}`);
        expect(fs.readFileSync('rollup.config.mjs', 'utf8')).toContain(
            'writePackagedEphemeris(userConfig.outputPath, EPHEMERIS_ASSETS_DIR, generateEphemerisJson(EPHEMERIS_SOURCE_DIR))');
        // The build writes it. A file of that name in the resources would be copied into the package too
        expect(fs.existsSync(`${PACKAGE}/Assets/gps_ephemeris.json`)).toBe(false);
    });

    it('ships msa.json from the core in the Assets folder of the instrument, beside the ephemeris file', () => {
        expect(fs.readFileSync('rollup.config.mjs', 'utf8')).toContain('copyMsa(`${buildTargetDir}/${EPHEMERIS_ASSETS_DIR}`)');
        // The core ships the file; a copy in the resources would be copied into the package too
        expect(fs.existsSync(`${PACKAGE}/Assets/msa.json`)).toBe(false);
    });

    it('ships the emptied gps_sbas.json of the KLN 90B, so that the receiver adds no WAAS satellite', () => {
        expect(JSON.parse(fs.readFileSync(`${PACKAGE}/Assets/gps_sbas.json`, 'utf8'))).toEqual([]);
    });

    it('loads the receiver files from the folder the build writes the instrument to', () => {
        expect(INSTRUMENT_PATH).toBe(INSTRUMENT_DIR);
    });

    it('builds into the folder of the KLN 90B, where an aircraft looks for the instrument', () => {
        expect(`resources/${INSTRUMENT_DIR}`).toBe(PACKAGE);
    });

    it('builds its stylesheet under the name the bridge page links, and its own template file links it too', () => {
        expect(STYLESHEET_FILE).toBe('KLN90B.css');
        // The link as a parser sees it: not one inside a comment
        const template = new DOMParser().parseFromString(fs.readFileSync(`${PACKAGE}/KLN90B.html`, 'utf8'), 'text/html');
        expect([...template.querySelectorAll('link[rel="stylesheet"]')].map(link => link.getAttribute('href'))).toEqual(['KLN90B.css']);
        // The build writes the stylesheet only because the instrument imports its source
        expect(fs.readFileSync('src/KLN89B.tsx', 'utf8')).toMatch(/^import '\.\.\/KLN89B\.scss';\r?$/m);
        expect(fs.readFileSync('rollup.config.mjs', 'utf8')).toContain('output: `${instrumentDir}/${STYLESHEET_FILE}`');
        // The build writes the stylesheet. A file of that name in the resources would be copied into the package too
        expect(fs.existsSync(`${PACKAGE}/KLN90B.css`)).toBe(false);
    });

    it('loads its bundle from the path the build writes it to', () => {
        expect(BUNDLE_FILE).toBe('KLN90B.js');
        const html = fs.readFileSync(`${PACKAGE}/KLN90B.html`, 'utf8');
        expect(html).toContain('import-script="/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B/KLN90B.js"');
    });

    it('is interactive, so that the sim delivers H events', () => {
        expect(instrument().isInteractive).toBe(true);
    });

    it('hands its aircraft configuration to the core at Init', () => {
        const init = vi.spyOn(KLN89BCore.prototype, 'init').mockResolvedValue(undefined);
        const unit = instrument();
        const xmlConfig = new DOMParser().parseFromString('<PlaneHTMLConfig></PlaneHTMLConfig>', 'text/xml');
        unit.xmlConfig = xmlConfig;
        unit.Init();
        expect(init.mock.calls).toEqual([[xmlConfig]]);
        expect(init.mock.contexts[0]).toBe(unit.core);
    });

    it('hands every H event to the core', () => {
        const onInteractionEvent = vi.spyOn(KLN89BCore.prototype, 'onInteractionEvent').mockImplementation(() => undefined);
        const unit = instrument();
        unit.onInteractionEvent(['KLN90B_Brt_Inc']);
        expect(onInteractionEvent.mock.calls).toEqual([[['KLN90B_Brt_Inc']]]);
        expect(onInteractionEvent.mock.contexts[0]).toBe(unit.core);
    });
});
