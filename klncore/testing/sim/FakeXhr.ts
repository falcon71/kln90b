/// <reference types="node" />

import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'node:url';
import {EPHEMERIS_SOURCE_DIR, generateEphemerisJson} from '../../tools/ephemeris.mjs';
import {MSA_SOURCE} from '../../tools/msaAsset.mjs';

/** The MSA grid the packages ship, which the fake serves for msa.json; tests read the expected values from it */
export {MSA_SOURCE};

/**
 * The frozen ephemeris sources the tests fly on (#550), absolute like EPHEMERIS_SOURCE_DIR, found from this file. Behavior
 * tests were built around this sky, so an update of the shipped data in ephemeris/ touches none of them.
 */
export const TEST_EPHEMERIS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/ephemeris-2022');

/** 'frozen' serves TEST_EPHEMERIS_DIR, 'shipped' serves klncore/ephemeris, the data the packages ship */
export type EphemerisSource = 'frozen' | 'shipped';

const ephemerisJson = new Map<EphemerisSource, string>();

/** The build generates the ephemeris file from its sources; the harness does the same, once per process and source. */
function ephemeris(source: EphemerisSource): string {
    let json = ephemerisJson.get(source);
    if (json === undefined) {
        json = generateEphemerisJson(source === 'frozen' ? TEST_EPHEMERIS_DIR : EPHEMERIS_SOURCE_DIR);
        ephemerisJson.set(source, json);
    }
    return json;
}

/**
 * XMLHttpRequest for coui:// URLs, served from the unit's resources folder, which rollup copies into the package root,
 * where coui:// URLs point. The ephemeris file is not in resources/: it is generated as
 * the build does, from the frozen test sources unless a boot asks for the shipped ones. Used by GPSSatComputer
 * (ephemeris) and MSA. The MSA grid is not in resources/ either: the packages ship it from klncore/assets (msaAsset.mts), and
 * the fake serves that file.
 */
export class FakeXhr {
    public readonly requests: string[] = [];
    /** Set by every bootUnit (BootOptions.ephemeris, default 'frozen') */
    public ephemerisSource: EphemerisSource;
    private readonly resourcesDir: string;

    /** @param resourcesDir the unit's resources folder, absolute or relative to the working directory */
    constructor(resourcesDir: string, ephemeris: EphemerisSource = 'frozen') {
        this.resourcesDir = path.resolve(resourcesDir);
        this.ephemerisSource = ephemeris;
    }

    public install(g: any): void {
        const requests = this.requests;
        const xhr = this;
        const resources = this.resourcesDir;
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
                    const file = path.join(resources, this.url.replace(/^coui:\/\//, ''));
                    try {
                        this.responseText = this.url.endsWith('Assets/gps_ephemeris.json') ? ephemeris(xhr.ephemerisSource)
                            : this.url.endsWith('Assets/msa.json') ? fs.readFileSync(MSA_SOURCE, 'utf8')
                                : fs.readFileSync(file, 'utf8');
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

/**
 * Installs the XHR fake into the globals and returns it, for its request log and for the ephemeris a test flies on.
 * @param options.resourcesDir the unit's resources folder, which the fake serves coui:// URLs from
 * @param options.ephemeris 'frozen' (default) or 'shipped'
 */
export function installFakeXhr(options: { resourcesDir: string; ephemeris?: EphemerisSource }): FakeXhr {
    const xhr = new FakeXhr(options.resourcesDir, options.ephemeris);
    xhr.install(globalThis as any);
    return xhr;
}
