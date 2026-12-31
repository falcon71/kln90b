import {Facility, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {Button} from "../controls/Button";
import {CursorLook} from "../controls/FieldLook";
import {showScratchpad} from "../controls/StatusColumn";
import {NearestType} from "../data/navdata/NearestLists";
import {PAGE_COLUMNS} from "../Screen";
import {NearestCtrPage} from "./NearestCtrPage";
import {hasFssContact, NearestFssPage} from "./NearestFssPage";
import {NearestSuaPage} from "./NearestSuaPage";
import type {WaypointPage} from "./WaypointPage";
import type {MainPage} from "./MainPage";

/** The choices of the menu that are no waypoint type, each of which leads to a page of its own */
type OtherChoice = 'SUA' | 'FSS' | 'CTR';
type NearestChoice = NearestType | OtherChoice;

/** The choices in reading order, which the outer knob walks; three to a row */
const CHOICES: readonly NearestChoice[] = ['APT', 'VOR', 'NDB', 'INT', 'USR', 'SUA', 'FSS', 'CTR'];
const CHOICES_PER_ROW = 3;

/**
 * A choice of the menu: ENT leaves the cursor where it is, so that it stays on the choice after `No Nrst` (the trainer,
 * 2026-12-06). It has the data field's look: the text goes dark, the underline stays (the trainer, 2026-12-06)
 */
class MenuChoice extends Button {
    constructor(choice: NearestChoice, private readonly chosen: () => void) {
        super(`${choice}?`, () => {
        }, CursorLook.UnderlineStaysLit);
    }

    override enter(): Promise<EnterResult> {
        this.chosen();
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }
}

/**
 * The NRST menu (KLN 89 3-26, 3-27; spec of session 7a, section 8.1; the KLN 89 trainer, 2026-12-06), a page of the page
 * area pushed on the page stack by NRST (MainPage). The page area's cells 7 to 22:
 *
 * ```
 *    NEAREST         NEAREST in cells 10-16
 * APT? VOR? NDB?     the choices in cells 7-10, 12-15 and 17-20
 * INT? USR? SUA?
 * FSS? CTR?
 * ```
 *
 * - The cursor is on from the start, on `APT?` every time: the status column shows `*CRSR*` and the Ent prompt flashes.
 *   No page bar.
 * - The outer knob walks the choices in reading order and stops at `CTR?` and, counter-clockwise, at `APT?`: the trainer
 *   goes on from there to the mode field `Leg` of the frame (design of session 13, section 8.3).
 * - The inner knob, pushed or pulled, and CRSR do nothing; the page takes them, so that MainPage never pops it for them.
 * - CLR pops the menu: the page before shows with its cursor as it was (#668). NRST again does the same (MainPage). MSG
 *   and D-> leave the menu beneath the page they open, the cursor on its choice (the trainer, 2026-12-31, #718).
 * - ENT on a waypoint type: with the type's nearest list empty (also before its first search has answered) `No Nrst`
 *   shows in the scratchpad (3-11; 5 s, the trainer measured about 5.5 s) and the menu stays with the cursor on the
 *   choice. Otherwise the menu goes and page 1 of the type shows the list's rank 1 as a nearest waypoint, the cursor
 *   off, whatever page of the type was shown last.
 * - ENT on `CTR?`: the CTR page (NearestCtrPage) in the menu's place; outside every Center (also before the first search
 *   has answered) `No Nrst` shows and the menu stays (the trainer, 2026-12-31, #654).
 * - ENT on `FSS?`: the FSS page (NearestFssPage) in the menu's place, page 1; with no contact `No Nrst` shows and the
 *   menu stays (spec of session 7b, section 7.4).
 * - ENT on `SUA?`: SUA 1 (NearestSuaPage) in the menu's place, at rank 1 of the SUA list; with the list empty (also
 *   before its first search has answered) `No Nrst` shows and the menu stays (spec of session 7b, section 7.6).
 * - In keyboard mode no key does anything on a choice, as on any Button; Enter is ENT and Home, End and Backspace the
 *   outer knob, as everywhere (the trainer has no keyboard; the builder's call).
 */
export class NearestMenuPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children: UIElementChildren<any>;
    readonly cursorController: CursorController;
    private readonly choices: MenuChoice[];

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     */
    constructor(props: PageProps, private readonly mainPage: MainPage) {
        super(props);
        this.choices = CHOICES.map(choice => new MenuChoice(choice, () => this.choose(choice)));
        this.children = UIElementChildren.forList(this.choices);
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        const rows: (VNode | string)[] = ['   NEAREST      \n'];
        for (let row = 0; row * CHOICES_PER_ROW < this.choices.length; row++) {
            const inRow = this.choices.slice(row * CHOICES_PER_ROW, (row + 1) * CHOICES_PER_ROW);
            inRow.forEach((choice, index) => {
                if (index > 0) {
                    rows.push(' ');
                }
                rows.push(choice.render());
            });
            const used = inRow.length * 5 - 1;
            rows.push(' '.repeat(PAGE_COLUMNS - used) + (row < 2 ? '\n' : ''));
        }
        return (<pre>{rows}</pre>);
    }

    /** CRSR does nothing; the cursor stays on (the trainer, 2026-12-06) */
    public override cursorPressed(): boolean {
        return true;
    }

    /**
     * OBS changes the mode and keeps the cursor on the choice, the course not underlined (the KLN 89 trainer, 2026-12-08;
     * design of session 13, section 3a). The menu takes the stop at the mode field all the same
     */
    public override obsMovesCursor(): boolean {
        return false;
    }

    /** CLR returns to the page before (the trainer, 2026-12-06), its cursor as it was (#668) */
    public override clear(): boolean {
        this.mainPage.popPage(this);
        return true;
    }

    public override hasPageBar(): boolean {
        return false;
    }

    /**
     * ALT drops the menu, so that the third ALT returns to the page beneath (the KLN 89 trainer, 2026-12-09). NRST on the
     * menu pops it before it asks this; on the Direct To page over the menu NRST drops both and opens a new one
     * (MainPage.nearestPressed; the trainer, 2026-12-31, #718)
     */
    public override closesForNearestMenu(): boolean {
        return true;
    }

    private choose(choice: NearestChoice): void {
        if (choice === 'CTR') {
            if (this.props.nearestCenter.frequencies().length === 0) {
                showScratchpad(this.props.bus, ['No', 'Nrst']);
                return;
            }
            this.mainPage.popPage(this);
            this.mainPage.pushPage(new NearestCtrPage(this.props, this.mainPage));
            return;
        }
        if (choice === 'FSS') {
            if (!hasFssContact(this.props)) {
                showScratchpad(this.props.bus, ['No', 'Nrst']);
                return;
            }
            this.mainPage.popPage(this);
            this.mainPage.pushPage(new NearestFssPage(this.props, this.mainPage));
            return;
        }
        if (choice === 'SUA') {
            const suas = this.props.nearestSua.list();
            if (suas.length === 0) {
                showScratchpad(this.props.bus, ['No', 'Nrst']);
                return;
            }
            this.mainPage.popPage(this);
            this.mainPage.pushPage(new NearestSuaPage(this.props, this.mainPage, suas[0].area));
            return;
        }
        const type = choice as NearestType;
        const list = this.props.nearestLists.list(type);
        if (list.length === 0) {
            showScratchpad(this.props.bus, ['No', 'Nrst']);
            return;
        }
        const nearest = list[0].facility;
        //This page is destroyed here; its cursor only refocuses the choice afterwards, which does no harm
        this.mainPage.popPage(this);
        this.mainPage.showFirstPage(type, page => (page as WaypointPage<Facility>).showNearest(nearest));
    }
}
