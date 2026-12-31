import {AirportFacility} from "@microsoft/msfs-sdk";
import {FssContact, nearestFssContacts} from "@klncore/data/navdata/NearestFss";
import {NearestWpt} from "@klncore/data/navdata/NearestList";
import {PageProps} from "./Page";
import {NearestResultPage} from "./NearestResultPage";
import {PAGE_COLUMNS} from "../Screen";
import type {MainPage} from "./MainPage";

/** The two nearest points of contact: two pages (KLN 89 3-31) */
const MAX_CONTACTS = 2;
/** Rows 1 to 3 hold a frequency each */
const MAX_FREQUENCIES = 3;
/** The first cell of the frequencies: page cells 6 to 11 (the trainer, 2026-12-06: cells 13 to 18 of the screen) */
const FREQUENCY_COLUMN = 6;

/**
 * The station and its service type in one row of 16 cells (KLN 89 3-31, figure 3-96): `GREEN BAY FSS`. A station too
 * long for the row loses its end, so that the service type stays (the KLN 90B's rule over two lines, #534)
 */
export function fssNameLine(contact: FssContact): string {
    const room = PAGE_COLUMNS - 1 - contact.service.length;
    const station = contact.station.length > room ? contact.station.substring(0, room).replace(/\s+$/, '') : contact.station;
    return `${station} ${contact.service}`;
}

/**
 * The FSS page of the NRST menu (KLN 89 3-31, figures 3-96 and 3-97; spec of session 7b, section 7.4; the KLN 89
 * trainer, 2026-12-06): one point of contact per page, the two nearest, both pages `FSS+1` (with one contact `FSS 1`).
 *
 * ```
 * GREEN BAY FSS    row 0: the station and its service
 *       118.70     rows 1 to 3: up to three frequencies
 * ```
 *
 * As the KLN 90B's OTH 1, the contacts are derived in every display tick from the airports of the nearest airport list,
 * and the page keeps its number below the number of contacts. Without a contact it closes (NearestResultPage). The contacts through
 * a VOR (`Tx` and `Rec`, figure 3-97) are not built: the sim has no such data.
 */
export class NearestFssPage extends NearestResultPage {
    private contacts: FssContact[] = [];
    private shownRows = '';

    constructor(props: PageProps, mainPage: MainPage) {
        super(props, mainPage);
        this.updateContacts();
    }

    public pageId(): string {
        return this.numPages > 1 ? 'FSS+1' : 'FSS 1';
    }

    protected hasNothingToShow(): boolean {
        return this.contacts.length === 0;
    }

    protected rows(): readonly string[] {
        const contact = this.contacts[this.currentPage];
        if (contact === undefined) {
            return ['', '', '', ''];
        }
        const rows = [fssNameLine(contact)];
        for (let i = 0; i < MAX_FREQUENCIES; i++) {
            rows.push(i < contact.frequencies.length ? ' '.repeat(FREQUENCY_COLUMN) + contact.frequencies[i] : '');
        }
        return rows;
    }

    override tick(blink: boolean): void {
        this.updateContacts();
        super.tick(blink);
    }

    private updateContacts(): void {
        const airports = this.props.nearestLists.list('APT') as NearestWpt<AirportFacility>[];
        this.contacts = nearestFssContacts(airports).slice(0, MAX_CONTACTS);
        this.numPages = Math.min(Math.max(this.contacts.length, 1), MAX_CONTACTS);
        if (this.currentPage >= this.numPages) {
            this.currentPage = this.numPages - 1;
        }
        const shown = this.rows().join('\n');
        if (shown !== this.shownRows) {
            this.shownRows = shown;
            this.requiresRedraw = true;
        }
    }
}

/** The contacts of the page that would show now, for the menu: whether FSS? has anything to show */
export function hasFssContact(props: PageProps): boolean {
    return nearestFssContacts(props.nearestLists.list('APT') as NearestWpt<AirportFacility>[]).length > 0;
}
