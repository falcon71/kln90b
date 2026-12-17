import {MSA, MsaGrid} from '../../src/services/MSA';

/**
 * Puts a test grid into an MSA service, in place of the file it loads: `base` feet everywhere from 60S to 74N but in the
 * 1-degree cells named by their south-west corner, `{'46/8': 5000}`
 */
export function setMsaSectors(msa: MSA, sectors: Record<string, number>, base: number = 1000): void {
    const rows: number[][] = [];
    for (let lat = -60; lat < 74; lat++) {
        const row: number[] = [];
        for (let lon = -180; lon < 180; lon++) {
            row.push((sectors[`${lat}/${lon}`] ?? base) / 100);
        }
        rows.push(row);
    }
    // Set where MSA.init puts the parsed file
    (msa as unknown as { grid: MsaGrid }).grid = {south: -60, north: 74, west: -180, rows};
}

/** An MSA service over a test grid, without loading a file; see setMsaSectors */
export function msaOf(sectors: Record<string, number>, base: number = 1000): MSA {
    const msa = new MSA();
    setMsaSectors(msa, sectors, base);
    return msa;
}
