import {FSComponent, GeoPoint, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {AirspaceArea, isInsideArea, nearestEdgePointOfArea} from "@klncore/data/navdata/AirspaceAreas";
import {bearingBetween} from "@klncore/data/navdata/Bearing";
import {PageProps, UIElementChildren} from "./Page";
import {NearestResultPage} from "./NearestResultPage";
import {RankField} from "../controls/RankField";
import {DEGREE, formatBearing3, formatDistance4} from "../data/Format";
import {suaTypeOfArea, verticalPosition} from "@klncore/data/navdata/SuaRules";
import {suaLimits, suaName} from "../data/navdata/SuaTexts";
import {PAGE_COLUMNS} from "../Screen";
import type {MainPage} from "./MainPage";

/** The cells of the type and the blanks before the rank: the rank stands in page cell 7, screen cell 14 (3-30) */
const TYPE_CELLS = 7;
/** The arrows of the relative bearing, by quarter from ahead clockwise: up, right, down, left (the font has all four) */
const ARROWS = ['\u2191', '\u2192', '\u2193', '\u2190'];
/** The rows that replace the bearing line while the aircraft is laterally inside (3-30) */
const INSIDE = '*A/C INSIDE SUA*';
const ABOVE = '*A/C ABOVE SUA*';
const BELOW = '*A/C BELOW SUA*';

type SuaChildren = {
    rank: RankField,
};

/**
 * SUA 1 and SUA 2 of the NRST menu (KLN 89 3-30, 3-31, figures 3-93 to 3-95; spec of session 7b, sections 7.1 to 7.3):
 * one special use airspace of the five nearest, which the page holds. Cells of the page area:
 *
 * ```
 * KANSAS CITY        row 0: the name (SuaTexts.suaName)
 * CL B   1           row 1: the type in cells 0-3, the rank in cell 7, flashing (RankField's look, no cursor stop)
 *  Below 8000ft      row 2: the limits from cell 1 (SuaTexts.suaLimits), SUA 1 only
 *  012deg  ^   9.3nm row 3: the bearing line, SUA 1 only
 * ```
 *
 * - The bearing line: the magnetic bearing to the nearest edge point in cells 1-3 and the degree sign; the arrow of the
 *   bearing relative to the ground track in cell 7, rounded to the nearest of the four, blank below 2 kt where the
 *   track is not valid (the builder's call); the distance in the unit of SET 8 in cells 10-15. Without a fix the
 *   bearing and the distance are dashes and the arrow blank, as the waypoint pages' bearing line (session 4's call).
 * - Laterally inside, row 3 shows `*A/C INSIDE SUA*`, or `*A/C ABOVE SUA*` and `*A/C BELOW SUA*` by the indicated
 *   altitude (3-30, 3-69); without an altitude input every altitude counts as inside (SuaRules.verticalPosition).
 * - SUA 2 shows rows 0 and 1 only; CLR does not jump from it (spec section 4).
 * - The page holds its area while the list changes: each display tick looks the rank up anew, and its bearing and
 *   distance are refreshed from the area held, at each new position of the receiver. While the area is in the list, the
 *   page takes the list's present one of its key, so that the limits, the distance and whether the aircraft is inside
 *   follow the sectors that come in (#699). When the area is no longer one of the five the page closes, also with others
 *   in the list (the KLN 89 trainer, 2026-12-31, #654). While the search still grows to its radius
 *   (NearestSuaList.isComplete) an area missing from the list may be one of the five all the same: the page then stays,
 *   without a rank.
 * - The pulled inner knob steps to the next or the previous rank of the list (3-31) and stops at rank 1 and at the last
 *   (the last: the trainer, 2026-12-31); from an area without a rank it goes to rank 1. The other keys are those of the
 *   base.
 */
export class NearestSuaPage extends NearestResultPage {
    override readonly children: UIElementChildren<SuaChildren>;
    override numPages = 2;

    private area: AirspaceArea;
    private shownRows = '';
    private readonly row0Ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly typeRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly row2Ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly row3Ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    //The geometry of the area held, computed again only for a new position or a new area, into reused objects
    private readonly edgePoint = new GeoPoint(0, 0);
    private readonly position = new GeoPoint(0, 0);
    private geometryArea: AirspaceArea | null = null;
    private geometryLat = NaN;
    private geometryLon = NaN;
    private inside = false;
    private distanceNm = 0;
    private bearingTrue: number | null = null;

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param area the area shown first: rank 1 of the list (spec 7.6)
     */
    constructor(props: PageProps, mainPage: MainPage, area: AirspaceArea) {
        super(props, mainPage);
        this.area = area;
        this.children = new UIElementChildren<SuaChildren>({
            rank: new RankField(() => this.props.nearestSua.rankOf(this.area.key), () => false),
        });
    }

    public pageId(): string {
        return `SUA ${this.currentPage + 1}`;
    }

    protected hasNothingToShow(): boolean {
        return this.props.nearestSua.isComplete() && this.props.nearestSua.rankOf(this.area.key) === null;
    }

    protected rows(): readonly string[] {
        const row1 = suaTypeOfArea(this.area).padEnd(TYPE_CELLS, ' ');
        if (this.currentPage === 1) {
            return [suaName(this.area), row1, '', ''];
        }
        return [suaName(this.area), row1, ` ${suaLimits(this.area, this.props.unitFormat)}`, this.bearingLine()];
    }

    private bearingLine(): string {
        const gps = this.props.gps;
        const unitFormat = this.props.unitFormat;
        if (!gps.isValid()) {
            return ` ${formatBearing3(null)}${DEGREE}     ${formatDistance4(null)}${unitFormat.distanceUnit()}`;
        }
        this.updateGeometry(gps.coords.lat, gps.coords.lon);
        if (this.inside) {
            switch (verticalPosition(this.area, this.props.airdata.getIndicatedAlt())) {
                case 'inside':
                    return INSIDE;
                case 'above':
                    return ABOVE;
                case 'below':
                    return BELOW;
            }
        }
        const bearing = this.props.magvar.trueToMag(this.bearingTrue);
        const track = gps.getTrackTrueRespectingGroundspeed();
        let arrow = ' ';
        if (track !== null && this.bearingTrue !== null) {
            const relative = ((this.bearingTrue - track) % 360 + 360) % 360;
            arrow = ARROWS[Math.round(relative / 90) % 4];
        }
        return ` ${formatBearing3(bearing)}${DEGREE}  ${arrow}  ${formatDistance4(unitFormat.distance(this.distanceNm))}${unitFormat.distanceUnit()}`;
    }

    /** Inside, the distance and the bearing of the area held at the position; the same position and area keep them */
    private updateGeometry(lat: number, lon: number): void {
        if (this.geometryArea === this.area && this.geometryLat === lat && this.geometryLon === lon) {
            return;
        }
        this.geometryArea = this.area;
        this.geometryLat = lat;
        this.geometryLon = lon;
        this.inside = isInsideArea(this.area, lat, lon);
        if (this.inside) {
            this.distanceNm = 0;
            this.bearingTrue = null;
        } else {
            this.distanceNm = nearestEdgePointOfArea(this.area, lat, lon, this.edgePoint);
            this.bearingTrue = bearingBetween(this.position.set(lat, lon), this.edgePoint);
        }
    }

    private padded(row: string): string {
        return row.padEnd(PAGE_COLUMNS, ' ').substring(0, PAGE_COLUMNS);
    }

    override render(): VNode {
        const rows = this.rows();
        return (
            <pre>
                <span ref={this.row0Ref}>{this.padded(rows[0])}</span>{'\n'}
                <span ref={this.typeRef}>{rows[1].substring(0, TYPE_CELLS)}</span>{this.children.get('rank').render()}
                {' '.repeat(PAGE_COLUMNS - TYPE_CELLS - 1)}{'\n'}
                <span ref={this.row2Ref}>{this.padded(rows[2])}</span>{'\n'}
                <span ref={this.row3Ref}>{this.padded(rows[3])}</span>
            </pre>
        );
    }

    override tick(blink: boolean): void {
        this.area = this.props.nearestSua.areaOf(this.area.key) ?? this.area;
        const shown = this.rows().join('\n');
        if (shown !== this.shownRows) {
            this.shownRows = shown;
            this.requiresRedraw = true;
        }
        super.tick(blink);
    }

    protected override redraw(): void {
        if (!TickController.checkRef(this.row0Ref, this.typeRef, this.row2Ref, this.row3Ref)) {
            return;
        }
        const rows = this.rows();
        setText(this.row0Ref.instance, this.padded(rows[0]));
        setText(this.typeRef.instance, rows[1].substring(0, TYPE_CELLS));
        setText(this.row2Ref.instance, this.padded(rows[2]));
        setText(this.row3Ref.instance, this.padded(rows[3]));
    }

    /** The next rank of the list, on the page shown; it stops at the last (3-31) */
    public override scanRight(): boolean {
        if (this.isCursorActive()) {
            return false; //the pulled knob steps the OBS course on the mode field (design 8.2)
        }
        this.stepRank(1);
        return true;
    }

    /** The previous rank of the list; it stops at rank 1 */
    public override scanLeft(): boolean {
        if (this.isCursorActive()) {
            return false;
        }
        this.stepRank(-1);
        return true;
    }

    private stepRank(step: number): void {
        const list = this.props.nearestSua.list();
        if (list.length === 0) {
            return;
        }
        const rank = this.props.nearestSua.rankOf(this.area.key);
        const target = rank === null ? 1 : Math.min(Math.max(rank + step, 1), list.length);
        this.area = list[target - 1].area;
    }
}

function setText(element: HTMLElement, text: string): void {
    if (element.textContent !== text) {
        element.textContent = text;
    }
}
