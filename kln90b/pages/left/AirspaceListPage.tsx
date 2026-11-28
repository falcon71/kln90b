import {BoundaryType, Facility, ICAO, LatLonInterface} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {airspacesAlongRoute} from "../../services/AirspacesAlongRoute";
import {formatAirspaceTypeName} from "../../data/navdata/AirspaceAlert";
import type {AirspaceListResult} from "../../data/VolatileMemory";

/**
 * The two display lines of one airspace: the first 11 characters of the name, then the rest of the name that still
 * fits and the type.
 */
export function formatAreaLines(name: string, type: BoundaryType): [string, string] {
    const typeName = formatAirspaceTypeName(type);
    let line2 = ` ${typeName}`;
    if (name.length > 11) {
        line2 = ` ${name.substring(11, 21 - line2.length)}${line2}`;
    }
    return [name.substring(0, 11), line2];
}

/**
 * Identifies the route a list was computed for, so that the kept result of a page is shown only for the same route.
 * A moved user waypoint has the same identifier but other coordinates, so the coordinates are part of the key (#547).
 * @param points The waypoints of the route, in order
 * @param prefix What else belongs to the route, such as the flight plan number of TRI 6
 */
export function routeKey(points: Facility[], prefix = ''): string {
    return prefix + points.map(p => `${ICAO.valueToStringV2(p.icaoStruct)}@${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join('|');
}

/**
 * The common base of the TRI pages that list the airspaces along a route (TRI 2, TRI 4, TRI 6). The page has five
 * list lines below its header, line0 to line4, and pages through `lines` five at a time.
 */
export abstract class AirspaceListPage extends SixLineHalfPage {

    /** Which entry of `VolatileMemory.triAirspaces` the page keeps its result in (#547) */
    protected abstract readonly resultSlot: 'tri2' | 'tri4' | 'tri6';

    /** The text of the list lines below the header; `redraw` pages through them five at a time */
    protected lines: string[] = [];

    /** Counts the searches and clears; a search result is applied only while its token is the latest (#524) */
    private searchToken = 0;

    protected redraw() {
        const startIndex = this.currentPage * 5;

        for (let i = 0; i < 5; i++) {
            if (i + startIndex < this.lines.length) {
                this.children.get(`line${i}` as any).text = this.lines[i + startIndex];
            } else {
                this.children.get(`line${i}` as any).text = "";
            }

        }
    }

    /**
     * Shows the kept result when it was computed for this route, else searches the route with COMPUTING on the screen.
     * The KLN 89 trainer computes again at every entry; keeping the result is the maintainer's choice (#547).
     * @param key The route, from `routeKey`
     * @param esa The ESA of the route, null shows dashes
     * @param route The points to search, see `startSearch`
     */
    protected showOrSearch(key: string, esa: number | null, route: LatLonInterface[]): void {
        const kept = this.props.memory.triAirspaces[this.resultSlot];
        if (kept !== null && kept.routeKey === key) {
            this.searchToken++; // A search that still runs belongs to another route
            this.show(kept.esa, kept.areas);
        } else {
            this.startSearch(key, esa, route);
        }
    }

    /**
     * Shows COMPUTING, searches the airspaces along the route and lists the ESA and the airspaces once the search is
     * done. Only the page's latest search keeps its result and shows it: one that a later search or a clear has
     * outdated changes nothing (#524, #547).
     * @param key The route the search is for
     * @param esa The ESA of the route, null shows dashes
     * @param route The search reads the route again after its awaits, so pass points that do not move in place (#402)
     */
    private startSearch(key: string, esa: number | null, route: LatLonInterface[]): void {
        const token = ++this.searchToken;
        this.lines = ["ESA -----ft", " COMPUTING"];
        this.numPages = 1;
        this.currentPage = 0;
        this.requiresRedraw = true;
        airspacesAlongRoute(route, this.props.nearestUtils).then(airspaces => {
            if (token !== this.searchToken) {
                return;
            }
            const areas = airspaces.map(a => ({name: a.facility.name, type: a.facility.type}));
            const result: AirspaceListResult = {routeKey: key, esa: esa, areas: areas};
            this.props.memory.triAirspaces[this.resultSlot] = result;
            this.show(esa, areas);
        });
    }

    /** Builds the lines from the areas: the ESA, then two lines for each area */
    private show(esa: number | null, areas: { name: string, type: BoundaryType }[]): void {
        this.lines = ["ESA " + (esa?.toString().padStart(5, " ") ?? "-----") + "ft"];
        for (const area of areas) {
            this.lines.push(...formatAreaLines(area.name, area.type));
        }
        this.numPages = Math.max(Math.ceil(this.lines.length / 5), 1);
        this.currentPage = 0;
        this.requiresRedraw = true;
    }

    /**
     * Shows an empty list on one page.
     */
    protected clearList(): void {
        this.searchToken++;
        this.lines = [];
        this.numPages = 1;
        this.currentPage = 0;
        this.requiresRedraw = true;
    }
}
