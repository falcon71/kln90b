import {FSComponent, VNode} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {PageProps, UIElementChildren} from "../Page";
import {NO_CURSOR_CONTROLLER} from "../CursorController";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {FssContact, fssNameLines, nearestFssContacts} from "@klncore/data/navdata/NearestFss";

type Oth1PageTypes = {
    line0: TextDisplay,
    line1: TextDisplay,
    line2: TextDisplay,
    line3: TextDisplay,
    line4: TextDisplay,
    line5: TextDisplay,
}

const LINE_LENGTH = 11;
/** 3-52: there are normally two OTH 1 pages */
const MAX_CONTACTS = 2;

/**
 * 3-52, figures 3-160 and 3-161: the two nearest points of contact with a flight service station (or an RDO or INF
 * service), one per page. They are derived on every display tick from the airports of the nearest airport list
 * (#534, docs/superpowers/specs/2026-11-27-oth1-nearest-fss-design.md).
 * The empty page can be seen here: https://www.youtube.com/shorts/9We5fcd2-VE
 */
export class Oth1Page extends SixLineHalfPage {

    public readonly cursorController = NO_CURSOR_CONTROLLER;
    readonly children: UIElementChildren<Oth1PageTypes>;

    readonly name: string = "OTH 1";

    private contacts: FssContact[] = [];
    private shownLines: string[] = [];

    constructor(props: PageProps) {
        super(props);

        this.children = new UIElementChildren<Oth1PageTypes>({
            line0: new TextDisplay(""),
            line1: new TextDisplay(""),
            line2: new TextDisplay(""),
            line3: new TextDisplay(""),
            line4: new TextDisplay(""),
            line5: new TextDisplay(""),
        });

        //PageTreeController reads numPages right after creating the page, when the knob turns back from OTH 2
        this.updateContacts();
    }

    public render(): VNode {
        return (<pre>
            {this.children.get("line0").render()}<br/>
            {this.children.get("line1").render()}<br/>
            {this.children.get("line2").render()}<br/>
            {this.children.get("line3").render()}<br/>
            {this.children.get("line4").render()}<br/>
            {this.children.get("line5").render()}
        </pre>);
    }

    override tick(blink: boolean): void {
        this.updateContacts();
        super.tick(blink);
    }

    protected override redraw(): void {
        const lines = this.buildLines();
        for (let i = 0; i < lines.length; i++) {
            this.children.get(`line${i}` as keyof Oth1PageTypes).text = lines[i];
        }
        this.shownLines = lines;
    }

    private updateContacts(): void {
        this.contacts = nearestFssContacts(this.props.nearestLists.aptNearestList.getNearestList());
        this.numPages = Math.min(Math.max(this.contacts.length, 1), MAX_CONTACTS);
        if (this.currentPage >= this.numPages) {
            this.currentPage = this.numPages - 1;
        }
        if (this.buildLines().join("\n") !== this.shownLines.join("\n")) {
            this.requiresRedraw = true;
        }
    }

    private buildLines(): string[] {
        let lines: string[];
        if (this.contacts.length === 0) {
            lines = ["NO NEAREST", "FSS"];
        } else {
            const contact = this.contacts[this.currentPage];
            lines = [...fssNameLines(contact), ...contact.frequencies.map(f => f.padStart(LINE_LENGTH, " "))];
        }
        while (lines.length < 6) {
            lines.push("");
        }
        return lines.map(l => l.padEnd(LINE_LENGTH, " "));
    }
}
