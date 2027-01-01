import {Editor, Rawvalue} from "./Editor";
import {Facility, FacilitySearchType, FSComponent, IcaoValue, VNode} from "@microsoft/msfs-sdk";
import {AlphabetEditorField, EditorField, EditorFieldValue, FirstIdentEditorField} from "./EditorField";
import {PageProps, PageSide} from "../../pages/Page";
import type {MainPage} from "../../pages/MainPage";
import {EnterResult} from "../../pages/CursorController";
import {DuplicateWaypointPage} from "../../pages/left/DuplicateWaypointPage";
import {isWapointPage, unpackFacility} from "../../pages/right/WaypointPage";
import {SixLineHalfPage} from "../../pages/FiveSegmentPage";
import type {SupPage} from "../../pages/right/SupPage";
import {reportErrors} from "@klncore/ErrorEvent";
import {filterInDatabase, firstInDatabase, isInDatabase} from "@klncore/data/navdata/DatabaseVor";

interface WaypointEditorProps extends PageProps {
    value?: Facility | null,
    enterCallback: (text: Facility | null) => void,
    emptyFieldValue?: EditorFieldValue,

    pageSite?: PageSide,

    parent: SixLineHalfPage,

    /**
     * False: CLR does not blank the ident, it only closes an open edit (Editor's CLR). SET 1, checked in the KLN 89
     * trainer, 2026-10-12 (#244). Default true: CLR blanks the ident and waits for ENT (3-29)
     */
    clearBlanks?: boolean,

    /**
     * #490: asked at each CLR; true makes CLR act as with clearBlanks false: it only closes an open edit (or a waypoint
     * awaiting its approval), and the old value stays. The REF field of a stored INT or SUP waypoint, checked in the KLN
     * 89 trainer, 2026-11-26 (USR 2). False, or not given: clearBlanks decides
     */
    clearKeepsValue?: () => boolean,

    /**
     * #262 4-2: true on the flight plan pages and D->: ENT on an ident in no database brings up the SUP page that
     * creates a user waypoint of that name, and the new waypoint then waits for the normal approval. Default false: every
     * other host answers NO SUCH WPT (C-2)
     */
    offerCreation?: boolean,

}

//#489: the results searched for the first waypoint of the database when the first one found is not in it
const AUTOCOMPLETE_SEARCH_SIZE = 1000;

/**
 * 3-14 3.4.2 Data Entry
 */
export class WaypointEditor extends Editor<Facility | null> {

    /**
     * True if we await confirmation for the entered value (might be CLR)
     * @private
     */
    private isAwaitingConfirmation: boolean = false;
    /** Whether the approval waited for is that of the field's own value (confirmCurrentValue), not of an entry */
    private approvesOwnValue = false;
    /** Counts the searches that fill in the rest of the ident, so that only the answer of the last one counts (#749) */
    private searchCount = 0;
    /**
     * The look-up of the entry, from its ENT until its waypoint is accepted or the entry ends; null without one. An answer counts
     * only while its own look-up is still this one (#697). `listShown`: it waits for the pilot, on the list of duplicates
     */
    private lookUp: { listShown: boolean } | null = null;
    private valueToConfirm: Facility | null = null;
    /**
     * #262: the SUP page that creates the typed ident, from the ENT that brought it up until the waypoint is stored or
     * the creation is canceled. The editor stays entered meanwhile and leaves ENT to that page
     */
    private creationPage: SupPage | null = null;


    constructor(private props: WaypointEditorProps) {
        super(props.bus, [
            new FirstIdentEditorField(),
            new AlphabetEditorField(),
            new AlphabetEditorField(),
            new AlphabetEditorField(),
            new AlphabetEditorField(),
        ], props.value ?? null, props.enterCallback, props.emptyFieldValue === undefined ? 0 : props.emptyFieldValue);

        this.DEFAULT_FIELD_VALUE = 0;
    }

    public render(): VNode {
        return (<span ref={this.containerRef}>
            {this.editorFields[0].render()}{this.editorFields[1].render()}{this.editorFields[2].render()}{this.editorFields[3].render()}{this.editorFields[4].render()}
        </span>);
    }

    override async enter(): Promise<EnterResult> {
        if (this.isCreationPageOpen()) {
            //#262 ENT belongs to the creation page on the right, or to the page it pushed (the approval of a REF waypoint)
            return EnterResult.Not_Handled;
        }
        this.creationPage = null; //A creation page closed on the right: the typed ident is searched again
        if (this.isAwaitingConfirmation) {
            return this.currentValueConfirmed();
        } else if (!this.isEntered) {
            //3.15 3.4.3 Alternate Waypoint Data Entry Methode
            const facility = this.rightPageFacility();
            if (facility === null) {
                return EnterResult.Not_Handled;
            }
            const editedValue = this.convertFromValue(facility);
            await this.confirmValue(editedValue, facility);
            return EnterResult.Handled_Move_Focus;
        } else {
            const mainPage = this.props.pageManager.getMainPage();
            const editedValue = this.editorFields.map(f => f.value ?? 0);
            const lookUp = {listShown: false};
            this.lookUp = lookUp;
            const value = await this.convertToValue(editedValue);
            if (!this.isStillShownOn(mainPage)) {
                return EnterResult.Handled_Keep_Focus; //#452 the unit was turned off during the search: the entry is lost
            }
            if (this.lookUp !== lookUp) {
                //#747 the entry was closed during the search, by MSG, ALT or the cursor, or a second ENT has started the next one
                return EnterResult.Handled_Keep_Focus;
            }
            this.lookUp = null;
            if (value === null) {
                //#343: only the trailing blanks go, a blank inside the ident stays
                const ident = editedValue.map((v, i) => this.editorFields[i].charset[v]).join("").replace(/ +$/, "");
                if (this.props.offerCreation && ident !== "" && !ident.startsWith(" ")) {
                    this.showCreationPage(ident);
                } else {
                    this.statusLineMessagePublisher.pub("statusLineMessage", "NO SUCH WPT");
                }
                return EnterResult.Handled_Keep_Focus;
            }
            this.setEntered(false);
            await this.confirmValue(editedValue, value);
            return EnterResult.Handled_Move_Focus;
        }
    }

    /**
     * #380: true when ENT on this closed editor takes the waypoint of the waypoint page on the right (3-15)
     */
    public offersRightPageWaypoint(): boolean {
        return !this.isCreationPageOpen() && !this.isAwaitingConfirmation && !this.isEntered && this.rightPageFacility() !== null;
    }

    /**
     * The waypoint of the waypoint page on the right, which ENT on a closed editor takes (3-15), or null. #539: not the
     * page that holds this editor (REF on INT and SUP), where ENT on the closed field does nothing (checked in the KLN 89
     * trainer, 2026-11-26)
     */
    private rightPageFacility(): Facility | null {
        const rightPage = (this.props.pageManager.getCurrentPage() as MainPage).getRightPage();
        return isWapointPage(rightPage) && rightPage !== this.props.parent ? unpackFacility(rightPage.facility) : null;
    }

    /**
     * True while the waypoint (or the CLR of it) waits for the approval with ENT
     */
    public isWaitingForConfirmation(): boolean {
        return this.isAwaitingConfirmation;
    }

    /**
     * The waypoint that waits for its approval with ENT, or null: no approval is pending, or the pending one is the CLR
     * of the ident
     */
    public pendingValue(): Facility | null {
        return this.isAwaitingConfirmation ? this.valueToConfirm : null;
    }

    /** True from ENT on a typed ident until its look-up has answered: the approval, or the list of duplicates, is on its way (#697) */
    public isLookingUp(): boolean {
        return this.lookUp !== null && !this.lookUp.listShown;
    }

    /**
     * True when the field is blank with nothing left to clear: no waypoint, no ident being typed, at most the CLR of the
     * ident waiting for ENT (#607)
     */
    public isBlank(): boolean {
        return this.isAwaitingConfirmation ? this.valueToConfirm === null : !this.isEntered && this.value === null;
    }

    /**
     * #262: true while the SUP page that creates the typed ident is on the right stack, shown or covered by a page it
     * pushed (the approval of a REF waypoint). FlightplanListItem.clear reads it before and after CLR: true before and
     * false after means CLR canceled the creation
     */
    public isWaitingForCreation(): boolean {
        return this.isCreationPageOpen();
    }

    /**
     * True if we are showing the waypoint page on the right.
     * Might be different than isAwaitingConfirmation, if we confirm a CLR
     * @private
     */
    private isShowingWaypointPage(): boolean {
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        return mainPage.isWaypointConfirmationShown();
    }

    /**
     * True while the approval shown is that of the field's own value, which confirmCurrentValue put up: nothing was entered
     */
    public isApprovingOwnValue(): boolean {
        return this.isAwaitingConfirmation && this.approvesOwnValue;
    }

    /**
     * Used in the direct to page. This control will immediatly ask for confirmation of the entered value
     */
    public confirmCurrentValue(): Promise<void> {
        if (this.value === null) {
            return this.confirmValue(null, null, true);
        } else {
            const editedValue = this.convertFromValue(this.value);
            return this.confirmValue(editedValue, this.value, true);
        }

    }

    override tick(blink: boolean) {
        this.children.walk((child) => (child as EditorField).isParentBlink = this.isAwaitingConfirmation);

        super.tick(blink);

    }

    override outerLeft(): boolean {
        if (this.isAwaitingConfirmation) {
            return true; //We don't want the cursor to move
        }
        return super.outerLeft();
    }

    override outerRight(): boolean {
        if (this.isAwaitingConfirmation) {
            return true; //We don't want the cursor to move
        }
        return super.outerRight();
    }

    override innerLeft(): boolean {
        this.cancelCreation(); //#262 the ident is changed: its creation page goes
        if (this.isAwaitingConfirmation) { //3-28 Note: If an incorrect identifier has been entered, you may immediately start using the left inner knob to re-enter the correct identifier
            this.cancelAwaitingConfirmation();
        }
        const startsEntry = !this.isEntered;
        const handled = super.innerLeft();
        if (startsEntry) {
            this.startEntryWith("9");
        }
        return handled;
    }

    override innerRight(): boolean {
        this.cancelCreation(); //#262 the ident is changed: its creation page goes
        if (this.isAwaitingConfirmation) { //3-28 Note: If an incorrect identifier has been entered, you may immediately start using the left inner knob to re-enter the correct identifier
            this.cancelAwaitingConfirmation();
        }
        const startsEntry = !this.isEntered;
        const handled = super.innerRight();
        if (startsEntry) {
            this.startEntryWith("A");
        }
        return handled;
    }

    /**
     * #311: the click that starts an entry gives the first character of the wheel in its direction, an A clockwise and a
     * 9 counterclockwise, and offers the first identifier that begins with it (3-14, checked in the KLN 89 trainer,
     * 2026-10-08 and 2026-10-15). The numeric editors keep the blank of Editor.setEntered, so this is not done there
     */
    private startEntryWith(ch: string): void {
        this.editorFields[0].setDisplayValue(ch);
        reportErrors(this.onCharChanged(), this.props.bus);
    }

    override isEnterAccepted(): boolean {
        if (this.isCreationPageOpen()) {
            return false; //#262 MainPage passes ENT on to the right side, where the creation page is open
        }
        return super.isEnterAccepted();
    }

    override isClearAccepted(): boolean {
        if (this.props.clearBlanks === false || this.clearKeepsValue()) {
            return super.isClearAccepted();
        }
        return true;
    }

    override clear(): boolean {
        if (this.props.clearBlanks === false || this.clearKeepsValue()) {
            return super.clear();
        }
        if (this.isCreationPageOpen()) {
            const rightPage = (this.props.pageManager.getCurrentPage() as MainPage).getRightPage();
            if (rightPage.hasOpenEntry()) {
                //An open entry on the right is closed first, as on any page (#307): a latitude being typed on the
                //creation page, or the REF waypoint waiting for its approval on the page above it (#359)
                return rightPage.clear();
            }
            //#262, checked in the KLN 89 trainer, 2026-10-15: CLR on the creation choices creates nothing and leaves a
            //blank field without a pending approval
            this.cancelCreation();
            this.value = null;
            this.convertedValue = null;
            this.setEntered(false);
            return true;
        }
        if (this.isAwaitingConfirmation) {
            this.cancelAwaitingConfirmation();
        }
        this.confirmValue(null, null);

        return true;
    }

    private clearKeepsValue(): boolean {
        return this.props.clearKeepsValue !== undefined && this.props.clearKeepsValue();
    }

    protected convertFromValue(value: Facility): Rawvalue {
        const ident = value.icaoStruct.ident.padEnd(5);

        return [
            this.editorFields[0].charset.indexOf(ident.substring(0, 1)),
            this.editorFields[1].charset.indexOf(ident.substring(1, 2)),
            this.editorFields[2].charset.indexOf(ident.substring(2, 3)),
            this.editorFields[3].charset.indexOf(ident.substring(3, 4)),
            this.editorFields[4].charset.indexOf(ident.substring(4, 5)),
        ];
    }

    protected async convertToValue(rawValue: Rawvalue): Promise<Facility | null> {
        const val = Array(rawValue.length);
        for (let i = 0; i < rawValue.length; i++) {
            val[i] = this.editorFields[i].charset[rawValue[i]];
        }
        const ident = val.join("").trim();
        const mainPage = this.props.pageManager.getMainPage();
        const lookUp = this.lookUp;
        const results = (await this.props.facilityLoader.findNearestFacilitiesByIdent(FacilitySearchType.All, ident, this.props.sensors.in.gps.coords.lat, this.props.sensors.in.gps.coords.lon, 99))
            .filter(wpt => wpt.icaoStruct.ident === ident && isInDatabase(wpt)); //We only want exact matches of the database (#489)
        if (results.length === 0) {
            return null;
        } else if (results.length === 1) {
            return results[0];
        } else if (!this.isStillShownOn(mainPage) || this.lookUp !== lookUp) {
            return null; //#452 the unit was turned off during the search, or the entry was closed (#747): enter drops it
        } else {
            if (lookUp !== null) {
                lookUp.listShown = true; //Closed without a choice, the list never answers
            }
            return await this.selectDuplicateWaypoint(ident, results);
        }
    }

    /**
     * #452: false once the unit was turned off after the ident search started. A power-off replaces the main page, and
     * a power-on creates a new one, so a page pushed now would go to a page that is not there
     */
    private isStillShownOn(mainPage: MainPage | null): boolean {
        return mainPage !== null && this.props.pageManager.getCurrentPage() === mainPage;
    }

    /**
     * 3-14: The following characters are automatically appended based on the first match
     * @protected
     */
    protected override async onCharChanged(): Promise<void> {
        const search = ++this.searchCount;
        if (this.cursorIndex == 4) {
            return Promise.resolve();
        }

        let ident = this.editorFields
            .slice(0, this.cursorIndex + 1)
            .map(f => f.charset[f.value!])
            .join("");

        const values = await this.props.facilityLoader.searchByIdentWithIcaoStructs(FacilitySearchType.All, ident, 1);
        let first: IcaoValue | null = values.length > 0 ? values[0] : null;
        if (first !== null && (await filterInDatabase(this.props.facilityLoader, [first])).length === 0) {
            //#489: the first waypoint found is not in the database (a localizer, VOT or TACAN): the first one of a longer
            //search that is
            const longer = await this.props.facilityLoader.searchByIdentWithIcaoStructs(FacilitySearchType.All, ident, AUTOCOMPLETE_SEARCH_SIZE);
            first = await firstInDatabase(this.props.facilityLoader, longer);
        }
        if (first !== null) {
            ident = first.ident;
        }
        ident = ident.padEnd(5, " ");
        if (!this.isEntered || search !== this.searchCount) {
            return; //#749: the entry was closed during the search, or another character has started the next one
        }

        for (let i = this.cursorIndex; i < this.editorFields.length; i++) {
            this.editorFields[i].setDisplayValue(ident.substring(i, i + 1));
        }
        return Promise.resolve();
    }

    /**
     * #374: the first cell takes no blank (checked in the KLN 89 trainer, 2026-10-15). True for a blank that would go
     * into it: a key that starts an edit, or re-enters after the approval, goes to the first cell, as does a key with the
     * cursor on it. Callers that open the edit before they hand the key over (FlightplanListItem) ask first, so that a
     * refused key changes nothing
     */
    public refusesKey(key: string): boolean {
        return key === " " && (!this.isEntered || this.isAwaitingConfirmation || this.cursorIndex === 0);
    }

    public override keyboard(key: string): boolean {
        if (this.refusesKey(key)) {
            return false; //before the creation page and the approval are cancelled below
        }
        this.cancelCreation(); //#262 the ident is changed: its creation page goes
        if (this.isAwaitingConfirmation) { //3-28 Note: If an incorrect identifier has been entered, you may immediately start using the left inner knob to re-enter the correct identifier
            this.cancelAwaitingConfirmation();
        }
        return super.keyboard(key);
    }

    private async selectDuplicateWaypoint(ident: string, waypoints: Facility[]): Promise<Facility> {
        const props = {
            ...this.props,
            ident: ident,
            waypoints: waypoints,
            side: this.props.pageSite ?? PageSide.LeftPage,
        };
        return DuplicateWaypointPage.selectDuplicateWaypoint(props);
    }

    protected override setEntered(isEntered: boolean) {
        this.lookUp = null; //An entry that ends or starts has none (#697)
        if (!isEntered) {
            this.cancelCreation(); //#262 the cursor was turned off or the page left: the creation page goes
        }
        if (!isEntered && this.isAwaitingConfirmation) {
            this.cancelAwaitingConfirmation();
        }
        super.setEntered(isEntered);
    }

    public currentValueConfirmed(): EnterResult {
        if (this.isShowingWaypointPage()) {//The waypoint confirm Page is shown. Return will be handled there
            const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
            mainPage.popRightPage();
        }

        this.isAwaitingConfirmation = false;

        if (this.valueToConfirm === null) {
            this.convertedValue = null;
        } else {
            this.convertedValue = this.convertFromValue(this.valueToConfirm);
        }
        this.value = this.valueToConfirm;

        this.enterCallback(this.valueToConfirm);
        this.isEntered = false;
        this.valueToConfirm = null;
        return EnterResult.Handled_Move_Focus;
    }

    private async confirmValue(editedValue: Rawvalue | null, value: Facility | null, isOwnValue: boolean = false): Promise<void> {
        this.searchCount++; //#749: what is approved fills the cells from now on, also the blank of CLR
        this.approvesOwnValue = isOwnValue;
        this.isEntered = true; //We still want to steal the cursor
        this.isAwaitingConfirmation = true;
        this.valueToConfirm = value;

        this.applyValueToFields(editedValue);

        if (value === null) {
            return Promise.resolve();
        }

        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        mainPage.showWaypointConfirmation({
            ...this.propsForPushedPage(),
            facility: value,
            callingEditor: this,
        }, this.props.parent);
        return Promise.resolve();
    }

    private cancelAwaitingConfirmation() {
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        if (this.isShowingWaypointPage()) {
            mainPage.popRightPage();
        }
        this.isAwaitingConfirmation = false;
        this.valueToConfirm = null;
        this.isEntered = false;
        this.applyValueToFields(this.convertedValue);
    }

    /**
     * #262 4-2, 5-16: the SUP page on the right offers to create the typed ident (CREATE NEW WPT AT:). The editor stays
     * entered and keeps the ident (checked in the KLN 89 trainer, 2026-10-15). The page is a child of this editor's page,
     * as the waypoint confirmation is
     */
    private showCreationPage(ident: string): void {
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        this.creationPage = mainPage.showWaypointCreation(this.propsForPushedPage(), {
            ident: ident,
            onCreated: this.waypointCreated.bind(this),
        }, this.props.parent);
    }

    /**
     * #262: the props of a page this editor pushes on the right. The REF editors of those pages are built from them and
     * keep NO SUCH WPT
     */
    private propsForPushedPage(): WaypointEditorProps {
        return {...this.props, offerCreation: false, clearKeepsValue: undefined}; //#490 the CLR of this field stays here
    }

    /**
     * #262: the creation page is on the right stack. It need not be the shown page: on USER POS? its REF waypoint is
     * approved on a waypoint page pushed on top of it (5-19), and a duplicate REF ident pushes the list of duplicates
     */
    private isCreationPageOpen(): boolean {
        if (this.creationPage === null) {
            return false;
        }
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        return mainPage.isInRightStack(this.creationPage);
    }

    /**
     * #262: the SUP page has stored the new waypoint. It now waits for the normal approval, whose ENT inserts it or
     * executes the Direct To (checked in the KLN 89 trainer, 2026-10-15)
     */
    private waypointCreated(facility: Facility): void {
        if (this.creationPage === null) {
            return;
        }
        this.cancelCreation();
        this.setEntered(false);
        reportErrors(this.confirmValue(this.convertFromValue(facility), facility), this.props.bus);
    }

    /**
     * #262: removes the creation page, with the pages it pushed on top of it, if it is still open, and ends the wait for
     * the creation
     */
    private cancelCreation(): void {
        if (this.isCreationPageOpen()) {
            const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
            while (mainPage.popRightPage() !== this.creationPage) {
                //The pages above the creation page belong to it
            }
        }
        this.creationPage = null;
    }
}