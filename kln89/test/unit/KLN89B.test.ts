// @vitest-environment happy-dom
/// <reference types="node" />
import {afterEach, describe, expect, it, vi} from 'vitest';
import fs from 'fs';
import '../../src/KLN89B';
import {ELEMENT_NAME, TEMPLATE_ID} from '../../src/BorrowedIdentity';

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
// - and links KLN90B.css.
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

    it('ships the stylesheet the bridge page links, with no rule in it', () => {
        expect(fs.readFileSync(`${PACKAGE}/KLN90B.css`, 'utf8')).not.toContain('{');
    });

    it('loads its bundle from the path the build writes it to', () => {
        const html = fs.readFileSync(`${PACKAGE}/KLN90B.html`, 'utf8');
        expect(html).toContain('import-script="/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B/KLN90B.js"');
    });

    it('is interactive, so that the sim delivers H events', () => {
        expect(instrument().isInteractive).toBe(true);
    });

    it('shows the hello world lines in the instrument container', () => {
        document.body.innerHTML = '<div id="InstrumentsContainer"></div>';
        instrument().connectedCallback();
        const lines = document.getElementById('InstrumentsContainer')!.textContent!.split('\n');
        expect(lines).toHaveLength(4);
        expect(lines[0]).toBe('KLN 89B  ORS 02');
        expect(lines[1]).toBe('HELLO WORLD');
        // The build injects the version; the source holds the placeholder
        expect(lines[2]).toBe('VERSION [VI]{version}[/VI]');
        expect(lines[3]).toBe('SUNRISE KOJC 2026-12-03 13:20 UTC');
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
