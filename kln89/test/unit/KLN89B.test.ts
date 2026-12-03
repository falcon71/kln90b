// @vitest-environment happy-dom
/// <reference types="node" />
import {afterEach, describe, expect, it, vi} from 'vitest';
import fs from 'fs';
import '../../src/KLN89B';

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

// The template file the aircraft's panel.cfg refers to. TEMPORARY: under the KLN 90B's path and name (kln89/CLAUDE.md)
const TEMPLATE = 'resources/html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B/KLN90B.html';

/** A new instrument of the class that KLN89B.tsx registers (the core's fake registerInstrument keeps it) */
function instrument(): any {
    const Cls = (globalThis as any).__registeredInstruments.get('kln-89b');
    return new Cls();
}

describe('KLN89B instrument', () => {
    it('registers under its own element name, not the KLN 90B\'s', () => {
        expect([...(globalThis as any).__registeredInstruments.keys()]).toEqual(['kln-89b']);
    });

    it('has the template id of the script in its template file', () => {
        const html = fs.readFileSync(TEMPLATE, 'utf8');
        expect(/<script id="([^"]+)" type="text\/html">/.exec(html)![1]).toBe('KLN89B');
        expect(instrument().templateID).toBe('KLN89B');
    });

    it('loads its bundle from the path the build writes it to', () => {
        const html = fs.readFileSync(TEMPLATE, 'utf8');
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
