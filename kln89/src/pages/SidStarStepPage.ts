import {AirportFacility, Procedure} from "@microsoft/msfs-sdk";
import {KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {PageProps} from "./Page";
import {ProcedureStepPage} from "./ProcedureStepPage";
import type {MainPage} from "./MainPage";
import {KLN89B_PROCEDURE_NAMES, sidStarSelectionHeader} from "../data/navdata/ApproachTexts";

/** What the steps of a SID's or STAR's selection hold: the airport, the procedure and its type, chosen on APT 7 or ACT 7 */
export interface SidStarSelection {
    readonly airport: AirportFacility;
    readonly proc: Procedure;
    readonly type: KLNLegType.SID | KLNLegType.STAR;
    /** The page type the steps stand in: APT for APT 7, ACT for ACT 7 */
    readonly pageType: 'APT' | 'ACT';
}

/**
 * The base of the steps of a SID's or STAR's selection (design of session 20, section 6), over ProcedureStepPage, which
 * has what the steps of every procedure share (the page id `APT 7` or `ACT 7`, CLR, CRSR, no mode stop): the lists and
 * the preview (SidStarSteps) and the questions after `ADD TO FPL 0?` (SidStarQuestions). Row 0 of every step is the
 * selection header from cell 7: the procedure's name right-aligned in six cells, `-SID` or `-STAR`, the airport in 19 to
 * 22 (`TRUDO1-STAR KMKE`, the trainer, 2026-12-11, report of session 20, sections 4 and 11; sidStarSelectionHeader).
 */
export abstract class SidStarStepPage extends ProcedureStepPage {
    readonly pageNumber = 7;

    protected constructor(props: PageProps, mainPage: MainPage, protected readonly selection: SidStarSelection) {
        super(props, mainPage, selection.pageType);
    }

    /** Row 0: the selection header from cell 7 */
    protected headerRow(): string {
        const name = KLN89B_PROCEDURE_NAMES.procedureName(this.selection.proc, this.selection.type);
        return `${sidStarSelectionHeader(name, this.selection.airport)}\n`;
    }
}
