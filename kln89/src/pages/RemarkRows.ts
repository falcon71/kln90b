import {Facility} from "@microsoft/msfs-sdk";
import {PageProps} from "./Page";
import {RemarkEditor} from "../controls/editors/RemarkEditor";
import {showScratchpad} from "../controls/StatusColumn";
import {BLANK_ROW, NO_MATCH_ROWS} from "./WaypointRows";
import {OneTimeMessage} from "@klncore/data/MessageHandler";

/** Row 1 of APT 6 and USR 3 for a waypoint without a remark: `[Remarks]` in cells 9 to 17 (the KLN 89 trainer, 2026-12-05) */
const NO_REMARKS_ROW = '  [Remarks]     ';
/** The scratchpad when the store holds the remarks of 100 waypoints (appendix C) */
export const REMARKS_FULL_MESSAGE = ['Remrks', 'Full'] as const;
/**
 * The message listed with the scratchpad when the store is full: the text of the trainer's program, where the guide's
 * OTH 4 differs (the maintainer's decision; the trainer, 2026-12-06)
 */
export const REMARKS_USED_MESSAGE = ['All Wpt Remarks Used', 'Delete on OTH 5 Page'];

/**
 * The three remark lines of rows 1 to 3 of APT 6 and USR 3 (3-50, 3-51, 3-57; spec of session 5, section 8, and of
 * session 6, section 6.5), each a RemarkEditor of 16 cells, 7 to 22, over the store `props.remarks`, keyed by the
 * waypoint's ICAO. The page puts the lines among its fields and keeps the rules of its cursor.
 *
 * - Without a remark, row 1 shows `[Remarks]`; a remark whose lines are all blank stays stored and shows blank lines
 *   (#567); only the list of OTH 5 deletes it.
 * - ENT stores the line with the other two at once. A new waypoint's remark when the store holds 100 is refused: the
 *   scratchpad shows `Remrks` / `Full` (appendix C), and the line keeps its old text and the cursor (a call).
 * - Without a waypoint the rows show `No Matching` / `Waypoint`.
 */
export class RemarkRows {
    private readonly editors: [RemarkEditor, RemarkEditor, RemarkEditor];

    /**
     * @param props the services: the remarks and the bus
     * @param facility the page's waypoint, or null
     */
    constructor(private readonly props: PageProps, private readonly facility: () => Facility | null) {
        this.editors = [this.line(0), this.line(1), this.line(2)];
    }

    /** The editors of lines 1 to 3 */
    public lines(): [RemarkEditor, RemarkEditor, RemarkEditor] {
        return this.editors;
    }

    /** Drops an open line unsaved: the page's waypoint changes under it */
    public dropOpenLines(): void {
        this.editors.forEach(line => line.clear());
    }

    /** Whether the lines are no cursor stops: without a waypoint, and during a creation on USR 3 */
    public setReadonly(readonly: boolean): void {
        this.editors.forEach(line => line.isReadonly = readonly);
    }

    private line(index: number): RemarkEditor {
        return new RemarkEditor(() => this.lineText(index), line => this.storeLine(index, line));
    }

    /** The text of a row of the remark, as it shows closed */
    private lineText(index: number): string {
        const facility = this.facility();
        if (facility === null) {
            return index < NO_MATCH_ROWS.length ? NO_MATCH_ROWS[index] : BLANK_ROW;
        }
        const remarks = this.props.remarks;
        if (!remarks.hasRemarks(facility.icaoStruct)) {
            return index === 0 ? NO_REMARKS_ROW : BLANK_ROW;
        }
        return remarks.getRemarks(facility.icaoStruct)[index];
    }

    /** Lists the message of a full store unless an unread one of this text is listed already */
    private listFullMessage(): void {
        const handler = this.props.messageHandler;
        const listed = handler.getMessages().some(m => !m.seen && m.message.length === REMARKS_USED_MESSAGE.length
            && m.message.every((line, i) => line === REMARKS_USED_MESSAGE[i]));
        if (!listed) {
            handler.addMessage(new OneTimeMessage(REMARKS_USED_MESSAGE));
        }
    }

    /** Stores the approved line with the other two; false when the store is full */
    private storeLine(index: number, line: string): boolean {
        const facility = this.facility();
        if (facility === null) {
            return false;
        }
        const remarks = this.props.remarks;
        const lines = remarks.getRemarks(facility.icaoStruct).slice() as [string, string, string];
        lines[index] = line;
        try {
            remarks.saveRemarks(facility.icaoStruct, lines);
        } catch (e) {
            if (e instanceof Error && e.message === 'RMKS FULL') {
                showScratchpad(this.props.bus, REMARKS_FULL_MESSAGE);
                this.listFullMessage();
                return false;
            }
            throw e;
        }
        return true;
    }
}
