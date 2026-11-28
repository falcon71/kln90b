import {BoundaryType, LatLonInterface} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {airspacesAlongRoute} from "../../services/AirspacesAlongRoute";
import {formatAirspaceTypeName} from "../../data/navdata/AirspaceAlert";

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
 * The common base of the TRI pages that list the airspaces along a route (TRI 2, TRI 4, TRI 6). The page has five
 * list lines below its header, line0 to line4, and pages through `lines` five at a time.
 */
export abstract class AirspaceListPage extends SixLineHalfPage {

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
     * Searches the airspaces along the route and lists the ESA and the airspaces once the search is done.
     * The list stays empty until then.
     * @param esa The ESA of the route, null shows dashes
     * @param route The search reads the route again after its awaits, so pass points that do not move in place (#402)
     * A search that a later search or a clear has outdated changes nothing (#524).
     */
    protected startSearch(esa: number | null, route: LatLonInterface[]): void {
        const token = ++this.searchToken;
        this.lines = [];
        this.requiresRedraw = true;
        const lines = ["ESA " + (esa?.toString().padStart(5, " ") ?? "-----") + "ft"];
        airspacesAlongRoute(route, this.props.nearestUtils).then(airspaces => {
            if (token !== this.searchToken) {
                return;
            }
            for (const airspace of airspaces) {
                lines.push(...formatAreaLines(airspace.facility.name, airspace.facility.type));
            }

            this.lines = lines;

            this.numPages = Math.max(Math.ceil(this.lines.length / 5), 1);
            this.currentPage = 0;
            this.requiresRedraw = true;
        });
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
