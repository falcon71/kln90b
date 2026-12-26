import {Facility, FSComponent, ICAO, LatLonInterface, NodeReference} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {airspacesAlongRoute} from "../../services/AirspacesAlongRoute";
import {formatAirspaceName, formatAirspaceTypeName} from "../../data/navdata/AirspaceAlertTexts";
import type {AirspaceListResult} from "../../data/VolatileMemory";

/**
 * The two display lines of one airspace: the first 11 characters of the name, then the rest of the name that still
 * fits and the type (3-39).
 */
export function formatAreaLines(name: string, typeName: string): [string, string] {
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
 * The common base of the TRI pages that list the airspaces along a route (TRI 2, TRI 4, TRI 6). The pages break between
 * whole areas, so an area never splits over two pages (5-4, trainer 2026-11-28, #526). The first page holds the header,
 * the ESA line and two areas, in the list lines line0 to line4. Every later page has no header and no ESA and holds
 * three areas over six list lines, line0 to line5. The page's render wraps the header row in a span with `headerRef`
 * and the row of line5 in one with `line5Ref`, which starts hidden.
 */
export abstract class AirspaceListPage extends SixLineHalfPage {

    /** Which entry of `VolatileMemory.triAirspaces` the page keeps its result in (#547) */
    protected abstract readonly resultSlot: 'tri2' | 'tri4' | 'tri6';

    /** The text of the list lines of each page; `redraw` shows the one of the current page (#526) */
    protected pageLines: string[][] = [[]];

    /** The header row with its line break; hidden from the second page on (#526) */
    protected readonly headerRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /** The line break and the sixth list line; shown from the second page on (#526) */
    protected readonly line5Ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /** Counts the searches and clears; a search result is applied only while its token is the latest (#524) */
    private searchToken = 0;

    /**
     * Set while the search runs, or waits to start, and the page was entered by turning back: the result opens on its
     * last page (#525). Every entry that starts a search or shows a kept list clears it, and so does clearList; only the
     * search that a waiting page starts keeps it.
     */
    private lastPageRequested = false;

    /** True from the start of a search until its result is shown (#525) */
    private computing = false;

    /**
     * Set by a page whose search waits for something before it can start (TRI 2: the fix, #528). A turn back meanwhile
     * asks for the last page of the result, as while the search runs (#525)
     */
    protected waitingForSearch = false;

    protected override redraw() {
        const later = this.currentPage > 0;
        const lines = this.pageLines[this.currentPage] ?? [];

        if (later) {
            this.headerRef.instance.classList.add("d-none");
            this.line5Ref.instance.classList.remove("d-none");
        } else {
            this.headerRef.instance.classList.remove("d-none");
            this.line5Ref.instance.classList.add("d-none");
        }

        for (let i = 0; i < 6; i++) {
            this.children.get(`line${i}` as any).text = lines[i] ?? "";
        }
    }

    /**
     * Turned back onto the page: the last page of the list, or, while the search runs, the last page of its result
     * (#525)
     */
    public override showLastPage(): void {
        if (this.computing || this.waitingForSearch) {
            this.lastPageRequested = true;
        } else {
            super.showLastPage();
        }
    }

    /**
     * Pressing CRSR does nothing from the second page on: the trainer shows no cursor there and the page has no field
     * (5-4, trainer 2026-11-28, #526)
     */
    public override cursorPressed(): boolean {
        if (this.currentPage > 0) {
            return true;
        }
        return super.cursorPressed();
    }

    /**
     * Shows the kept result when it was computed for this route, else searches the route with COMPUTING on the screen.
     * The KLN 89 trainer computes again at every entry; keeping the result is the maintainer's choice (#547).
     * @param key The route, from `routeKey`
     * @param esa The ESA of the route, null shows dashes
     * @param route The points to search, see `startSearch`
     * @param afterWait The search that a waiting page starts: a turn back meanwhile still asks for the last page (#525)
     */
    protected showOrSearch(key: string, esa: number | null, route: LatLonInterface[], afterWait = false): void {
        const kept = this.props.memory.triAirspaces[this.resultSlot];
        if (kept !== null && kept.routeKey === key) {
            this.searchToken++; // A search that still runs belongs to another route
            if (!afterWait) {
                this.lastPageRequested = false; // An entry shows page 1; the tree asks for the last page after the constructor
            }
            this.show(kept.esa, kept.areas);
        } else {
            this.startSearch(key, esa, route, afterWait);
        }
    }

    /**
     * Shows COMPUTING, searches the airspaces along the route and lists the ESA and the airspaces once the search is
     * done. Only the page's latest search keeps its result and shows it: one that a later search or a clear has
     * outdated changes nothing (#524, #547).
     * @param key The route the search is for
     * @param esa The ESA of the route, null shows dashes
     * @param route The search reads the route again after its awaits, so pass points that do not move in place (#402)
     * @param afterWait See `showOrSearch`
     */
    private startSearch(key: string, esa: number | null, route: LatLonInterface[], afterWait: boolean): void {
        const token = ++this.searchToken;
        this.computing = true;
        if (!afterWait) {
            this.lastPageRequested = false;
        }
        this.pageLines = [["ESA -----ft", " COMPUTING"]];
        this.numPages = 1;
        this.currentPage = 0;
        this.requiresRedraw = true;
        airspacesAlongRoute(route, this.props.nearestUtils).then(airspaces => {
            if (token !== this.searchToken) {
                return;
            }
            //#582: a TMA or CTA by its stem, with its type
            const areas = airspaces.map(a => ({name: formatAirspaceName(a), type: formatAirspaceTypeName(a)}));
            const result: AirspaceListResult = {routeKey: key, esa: esa, areas: areas};
            this.props.memory.triAirspaces[this.resultSlot] = result;
            this.show(esa, areas);
        });
    }

    /** Builds the pages from the areas: the first holds the ESA and two areas, each later one three areas (#526) */
    private show(esa: number | null, areas: { name: string, type: string }[]): void {
        const areaLines = areas.map(a => formatAreaLines(a.name, a.type));
        const first: string[] = ["ESA " + (esa?.toString().padStart(5, " ") ?? "-----") + "ft"];
        for (const lines of areaLines.slice(0, 2)) {
            first.push(...lines);
        }
        this.pageLines = [first];
        for (let i = 2; i < areaLines.length; i += 3) {
            this.pageLines.push(([] as string[]).concat(...areaLines.slice(i, i + 3)));
        }
        this.numPages = this.pageLines.length;
        this.currentPage = 0;
        this.computing = false;
        if (this.lastPageRequested) {
            this.lastPageRequested = false;
            this.showLastPage();
        }
        this.requiresRedraw = true;
    }

    /**
     * Shows an empty list on one page.
     */
    protected clearList(): void {
        this.searchToken++;
        this.computing = false;
        this.lastPageRequested = false;
        this.pageLines = [[]];
        this.numPages = 1;
        this.currentPage = 0;
        this.requiresRedraw = true;
    }
}
