/// <reference types="node" />

import fs from 'fs';
import path from 'path';
import {EPHEMERIS_SOURCE_DIR, generateEphemerisJson} from '../../../tools/ephemeris/ephemeris.mjs';

/** rollup copies resources/ into the package root, which is where coui:// URLs point. */
const RESOURCES = path.resolve(process.cwd(), 'resources');

/**
 * The frozen ephemeris sources the tests fly on (#550), relative to the repo root as EPHEMERIS_SOURCE_DIR is. Behavior
 * tests were built around this sky, so an update of the shipped data in ephemeris/ touches none of them.
 */
export const TEST_EPHEMERIS_DIR = 'test/fixtures/ephemeris-2022';

/** 'test' serves TEST_EPHEMERIS_DIR, 'shipped' serves ephemeris/, the data the package ships */
export type EphemerisSource = 'test' | 'shipped';

const ephemerisJson = new Map<EphemerisSource, string>();

/** The build generates the ephemeris file from its sources; the harness does the same, once per process and source. */
function ephemeris(source: EphemerisSource): string {
    let json = ephemerisJson.get(source);
    if (json === undefined) {
        json = generateEphemerisJson(source === 'test' ? TEST_EPHEMERIS_DIR : EPHEMERIS_SOURCE_DIR);
        ephemerisJson.set(source, json);
    }
    return json;
}

/**
 * XMLHttpRequest for coui:// URLs, served from resources/. The ephemeris file is not in resources/: it is generated as
 * the build does, from the frozen test sources unless a boot asks for the shipped ones. Used by GPSSatComputer
 * (ephemeris) and MSA.
 */
export class FakeXhr {
    public readonly requests: string[] = [];
    /** Set by every bootUnit (BootOptions.ephemeris, default 'test') */
    public ephemerisSource: EphemerisSource = 'test';

    public install(g: any): void {
        const requests = this.requests;
        const xhr = this;
        g.XMLHttpRequest = class FakeXMLHttpRequest {
            static readonly DONE = 4;
            public readyState = 0;
            public status = 0;
            public responseText = '';
            public response: unknown = '';
            public onreadystatechange: (() => void) | null = null;
            public onload: (() => void) | null = null;
            public onerror: (() => void) | null = null;
            private url = '';

            open(_method: string, url: string): void {
                this.url = url;
            }

            setRequestHeader(): void {
            }

            overrideMimeType(): void {
            }

            addEventListener(type: string, cb: () => void): void {
                if (type === 'load') this.onload = cb;
                if (type === 'error') this.onerror = cb;
                if (type === 'readystatechange') this.onreadystatechange = cb;
            }

            send(): void {
                requests.push(this.url);
                setTimeout(() => {
                    const file = path.join(RESOURCES, this.url.replace(/^coui:\/\//, ''));
                    try {
                        this.responseText = this.url.endsWith('Assets/gps_ephemeris.json')
                            ? ephemeris(xhr.ephemerisSource) : fs.readFileSync(file, 'utf8');
                        this.response = this.responseText;
                        this.status = 200;
                    } catch {
                        this.status = 404;
                    }
                    this.readyState = 4;
                    this.onreadystatechange?.();
                    if (this.status === 200) this.onload?.(); else this.onerror?.();
                }, 0);
            }
        };
    }
}
