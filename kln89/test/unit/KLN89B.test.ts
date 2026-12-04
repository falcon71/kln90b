// @vitest-environment happy-dom
/// <reference types="node" />
import {afterEach, describe, expect, it, vi} from 'vitest';
import fs from 'fs';
import '../../src/KLN89B';
import {ELEMENT_NAME, TEMPLATE_ID} from '../../src/BorrowedIdentity';
import {BUNDLE_FILE, INSTRUMENT_DIR, STYLESHEET_FILE} from '../../tools/packageFiles.mjs';

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

// TEMPORARY, all of it: what an aircraft built for the KLN 90B refers to (kln89/CLAUDE.md).
// An aircraft either names our template file in its panel.cfg, or it brings a bridge page of its own (the wiki's
// "Hot Swapping and Package Detection"; seen in the Black Square Turbine Duke, 2026-12-03). The bridge page
// - looks for Assets/gps_ephemeris.json of the package and shows "package not found" without it,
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

    it('ships the file the package detection of an aircraft looks for', () => {
        expect(JSON.parse(fs.readFileSync(`${PACKAGE}/Assets/gps_ephemeris.json`, 'utf8'))).toEqual({});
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
        expect(fs.readFileSync('rollup.config.mjs', 'utf8')).toContain('scss({ fileName: STYLESHEET_FILE })');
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

    it('shows the SET 3 screen of the reference photo in the instrument container', () => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        document.body.innerHTML = '<div id="InstrumentsContainer"></div>';
        instrument().connectedCallback();
        const container = document.getElementById('InstrumentsContainer')!;
        expect(container.children).toHaveLength(1);
        expect(container.children[0].className).toBe('kln89b');
        expect([...container.querySelectorAll('pre.row')].map(row => row.textContent)).toEqual([
            '--.-nm| Update DB on   ',
            '------| ground only    ',
            '   Leg|Key   DEADBABE  ',
            'SET 3 |Update pub DB?  ',
        ]);
        // The page bar over SET: dot column 136, at 5 pixels per dot
        expect([...container.querySelectorAll<HTMLElement>('pre.page-bar')].map(bar => [bar.textContent, bar.style.left]))
            .toEqual([['\uE000', '680px']]);
    });

    it('prints the hello line to the console once when it starts', () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        document.body.innerHTML = '<div id="InstrumentsContainer"></div>';
        instrument().connectedCallback();
        // The build injects the version; the source holds the placeholder
        expect(log.mock.calls).toEqual([['KLN 89B [VI]{version}[/VI] hello world, sunrise KOJC 2026-12-03 13:20 UTC']]);
    });

    it('prints a recognized H event and an ignored one to the console, and nothing else happens', () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        const inst = instrument();
        inst.onInteractionEvent(['KLN90B_LeftLargeKnob_Right']);
        inst.onInteractionEvent(['KLN90B_Brt_Inc']);
        expect(log.mock.calls).toEqual([
            ['KLN 89B H event: EVT_NRST (KLN90B_LeftLargeKnob_Right)'],
            ['KLN 89B H event ignored: KLN90B_Brt_Inc'],
        ]);
    });
});
