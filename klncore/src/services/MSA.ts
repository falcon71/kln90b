import {Feet} from "@klncore/data/Units";
import {GeoPoint, LatLonInterface} from "@microsoft/msfs-sdk";

/**
 * How far the MSA reaches around a position, in degrees of latitude: 4.99 NM. The value of the KLN 89 trainer's program
 * (2026-12-17), which its ALT 1 confirms (2026-10-26, 2026-12-13; #597)
 */
const REACH = 0.083183;

/** The difference of two longitudes in degrees, the short way round */
function shortWay(dLon: number): number {
    return dLon > 180 ? dLon - 360 : dLon < -180 ? dLon + 360 : dLon;
}

/**
 * The grid of assets/msa.json: rows[i][j] is the 1-degree cell whose south edge is south + i and whose west edge is
 * west + j, in hundreds of feet. The file's header also holds its license, which must stay with the data (#196).
 */
export interface MsaGrid {
    readonly south: number;
    readonly north: number;
    readonly west: number;
    readonly rows: number[][];
}

/**
 * KLN 90B 3-33, KLN 89 3-59
 * Since the sim does not expose MSAs, we have to rely on our own data: a Grid MORA from the open terrain and obstacle
 * data of https://github.com/falcon71/msa-generator, for flight simulation only. It covers the units' navigation area
 * from 60S to 74N (KLN 90B 3-1, #196); outside it there is no MSA.
 */
export class MSA {

    private grid: MsaGrid | undefined;

    /** The highest MSA of the leg being walked, null once the leg has left the grid */
    private walked: Feet | null = 0;

    /**
     * KLN 90B 3-33, KLN 89 3-59; the KLN 89 trainer (2026-12-13, #597): the MSA is the highest cell that reaches into a box
     * of REACH north, south, east and west of the position. Null outside the grid; rows beyond its edge do not count.
     */
    public getMSA(coord: LatLonInterface): Feet | null {
        return this.boxed(coord.lat, coord.lon);
    }

    private boxed(lat: number, lon: number): Feet | null {
        const grid = this.grid!;
        if (!(lat < grid.north && lat >= grid.south) || isNaN(lon)) {
            return null;
        }
        const reachLon = REACH / Math.cos(lat * Avionics.Utils.DEG2RAD);
        const north = Math.min(lat + REACH, grid.north);
        let msa = 0;
        for (let i = Math.max(Math.floor(lat - REACH), grid.south); i < north; i++) {
            const row = grid.rows[i - grid.south];
            for (let j = Math.floor(lon - reachLon); j < lon + reachLon; j++) {
                msa = Math.max(msa, row[((j - grid.west) % 360 + 360) % 360]); //180E is 180W
            }
        }
        return msa * 100;
    }

    /**
     * KLN 90B 3-33, KLN 89 3-59: the ESA of a leg is the highest MSA along it. This is the routine of the KLN 89 trainer's
     * program, read on 2026-12-17 and confirmed by ten trips on its CAL 1 (docs/kln89-trainer-record.md, #597): the great
     * circle in pieces of about 5 degrees, each walked as a straight line in latitude and longitude.
     */
    public getMSAFromTo(coord0: LatLonInterface, coord1: LatLonInterface): Feet | null {
        if (GeoPoint.equals(coord0, coord1)) {
            return this.getMSA(coord0);
        }
        this.walked = 0;
        //Longitudes run on past 180 degrees, so that a leg over the date line is walked as any other
        const dLon = shortWay(coord1.lon - coord0.lon);
        const size = Math.abs(coord1.lat - coord0.lat) + Math.abs(dLon);
        const pieces = Math.abs(dLon) < 0.01 ? 1 : Math.min(29, Math.floor(0.2 * size + 1));
        const tan0 = Math.tan(coord0.lat * Avionics.Utils.DEG2RAD);
        const tan1 = Math.tan(coord1.lat * Avionics.Utils.DEG2RAD);

        let lat = coord0.lat;
        let lon = coord0.lon;
        this.look(lat, lon);
        for (let i = 1; i <= pieces; i++) {
            let nextLat = coord1.lat;
            const along = dLon * i / pieces;
            if (i < pieces) {
                //The great circle's latitude at this longitude
                const toEnd = Math.sin((dLon - along) * Avionics.Utils.DEG2RAD);
                const fromStart = Math.sin(along * Avionics.Utils.DEG2RAD);
                nextLat = Math.atan((tan0 * toEnd + tan1 * fromStart) / Math.sin(dLon * Avionics.Utils.DEG2RAD)) * Avionics.Utils.RAD2DEG;
            }
            const nextLon = coord0.lon + along;
            this.walkPiece(lat, lon, nextLat, nextLon);
            this.look(nextLat, nextLon);
            lat = nextLat;
            lon = nextLon;
        }
        return this.walked;
    }

    /** Counts the MSA of a point of the leg; a point outside the grid leaves the leg without an ESA */
    private look(lat: number, lon: number): void {
        const msa = this.boxed(lat, lon);
        this.walked = msa === null || this.walked === null ? null : Math.max(this.walked, msa);
    }

    /** Counts the MSA of a point beside a crossing. It may lie beyond the leg's end, so outside the grid it does not count */
    private lookAtCorner(lat: number, lon: number): void {
        const msa = this.boxed(lat, lon);
        if (msa !== null && this.walked !== null) {
            this.walked = Math.max(this.walked, msa);
        }
    }

    /**
     * Looks at every whole-degree parallel and meridian a piece crosses, and after each crossing at the point of the line
     * that lies closest to the next corner of the cells.
     *
     * Where the other coordinate falls along the walk, the routine takes the corner one degree too far: floor(x) - 1, not
     * floor(x). It then looks beyond the next corner, possibly past the end of the leg, and may miss a cell within reach. **This
     * is the trainer's own slip, copied on purpose** (the maintainer, 2026-12-17): OBK to GRB shows ESA 3500 there from a
     * cell south of OBK (3200 without the slip), and 58C to 61C shows 2800 (3400 without it).
     */
    private walkPiece(lat0: number, lon0: number, lat1: number, lon1: number): void {
        const length = Math.hypot(lat1 - lat0, lon1 - lon0);
        if (length === 0) {
            return;
        }

        //The parallels, northward
        const north = lat0 <= lat1;
        const latEnd = north ? lat1 : lat0;
        const lonEnd = north ? lon1 : lon0;
        let lat = north ? lat0 : lat1;
        let lon = north ? lon0 : lon1;
        let slope = latEnd - lat < 0.01 ? 0 : (lonEnd - lon) / (latEnd - lat);
        //Distance to a corner in the one coordinate -> way along the line in the other
        const projection = (latEnd - lat) / length * (lonEnd - lon) / length;
        for (let parallel = Math.floor(lat) + 1; parallel < latEnd; parallel++) {
            lon += (parallel - lat) * slope;
            lat = parallel;
            this.look(lat, lon);
            const corner = Math.floor(lon) + (lon < lonEnd ? 1 : -1);
            const dLat = (corner - lon) * projection;
            if (lat + dLat > latEnd) {
                break;
            }
            lat += dLat;
            lon += dLat * slope;
            this.lookAtCorner(lat, lon);
        }

        //The meridians, eastward
        const east = lon0 <= lon1;
        const latEast = east ? lat1 : lat0;
        const lonEast = east ? lon1 : lon0;
        lat = east ? lat0 : lat1;
        lon = east ? lon0 : lon1;
        slope = lonEast - lon < 0.01 ? 0 : (latEast - lat) / (lonEast - lon);
        for (let meridian = Math.floor(lon) + 1; meridian <= Math.floor(lonEast); meridian++) {
            lat += (meridian - lon) * slope;
            lon = meridian;
            //At an end on 60S rounding can put the crossing a hair outside the grid
            this.look(Math.min(Math.max(lat, Math.min(lat0, lat1)), Math.max(lat0, lat1)), lon);
            const corner = Math.floor(lat) + (lat < latEast ? 1 : -1);
            const dLon = (corner - lat) * projection;
            lon += dLon;
            lat += dLon * slope;
            this.lookAtCorner(lat, lon);
        }
    }

    public getMSAForRoute(coords: LatLonInterface[]): Feet | null {
        let esa: number | null = 0;
        for (let i = 1; i < coords.length; i++) {
            const legEsa = this.getMSAFromTo(coords[i - 1], coords[i]);
            if (legEsa === null) {
                return null
            }
            esa = Math.max(esa, legEsa);
        }
        return esa;
    }

    public async init(basePath: string): Promise<void> {
        return new Promise((resolve, reject) => {
            const request = new XMLHttpRequest();
            request.onreadystatechange = () => {
                if (request.readyState === XMLHttpRequest.DONE) {
                    if (request.status === 200) {
                        this.grid = JSON.parse(request.responseText);
                        resolve();
                    } else {
                        reject(`Could not initialize msa table: ${request.status}`);
                    }
                }
            };
            request.open('GET', `coui://${basePath}/Assets/msa.json`);
            request.send();
        });
    }
}