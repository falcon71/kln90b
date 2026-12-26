import {BitFlags, BoundaryType, FacilityFrequency} from "@microsoft/msfs-sdk";
import {TICK_TIME_DISPLAY} from "@klncore/TickController";
import {ErrorEvent} from "@klncore/ErrorEvent";
import {centerFrequencies} from "@klncore/data/navdata/CenterFrequencies";
import {formatFrequency} from "@klncore/data/navdata/Frequencies";
import {convertTextToKLNCharset} from "@klncore/data/Text";
import {PageProps} from "./Page";
import {NearestResultPage} from "./NearestResultPage";
import {PAGE_COLUMNS} from "../Screen";
import type {MainPage} from "./MainPage";

/** The look-up of the Center runs every 10 s while the page shows (#251 of the KLN 90B, 3-52; the KLN 89 trainer) */
const LOOKUP_PERIOD_TICKS = 10000 / TICK_TIME_DISPLAY;
/** Rows 1 to 3 hold a frequency each (KLN 89 3-32) */
const MAX_FREQUENCIES = 3;
const CTR = ' CTR';
/** The first cell of the frequencies: page cells 6 to 11 */
const FREQUENCY_COLUMN = 6;

/**
 * The CTR page (KLN 89 3-32, figure 3-98; spec of session 7b, section 7.5; the KLN 89 trainer, 2026-12-06): the Center
 * (ARTCC) at the present position and its frequencies. Its look-up model is the KLN 90B's OTH 2 (#251):
 *
 * ```
 * MEMPHIS CTR      row 0: the name of the first frequency and CTR, cut so that CTR stays within 16 cells
 *       118.55     rows 1 to 3: up to three frequencies, sorted and without duplicates
 * ```
 *
 * The first look-up starts when the page is created, a new one every 10 s while it shows, one at a time. Outside every
 * Center, and before the first answer, the rows are blank. A look-up that rejects keeps the rows and goes to the error
 * page.
 */
export class NearestCtrPage extends NearestResultPage {
    private frequencies: FacilityFrequency[] = [];
    private ticksToSearch = LOOKUP_PERIOD_TICKS;
    private isSearching = false;

    constructor(props: PageProps, mainPage: MainPage) {
        super(props, mainPage);
        this.lookUp();
    }

    public pageId(): string {
        return 'CTR';
    }

    protected rows(): readonly string[] {
        if (this.frequencies.length === 0) {
            return ['', '', '', ''];
        }
        const name = convertTextToKLNCharset(this.frequencies[0].name);
        const room = PAGE_COLUMNS - CTR.length;
        const cut = name.length > room ? name.substring(0, room).replace(/\s+$/, '') : name;
        const rows = [cut + CTR];
        for (let i = 0; i < MAX_FREQUENCIES; i++) {
            rows.push(i < this.frequencies.length ? ' '.repeat(FREQUENCY_COLUMN) + formatFrequency(this.frequencies[i].freqMHz) : '');
        }
        return rows;
    }

    override tick(blink: boolean): void {
        this.ticksToSearch--;
        if (this.ticksToSearch <= 0 && !this.isSearching) {
            this.lookUp();
        }
        super.tick(blink);
    }

    private lookUp(): void {
        this.ticksToSearch = LOOKUP_PERIOD_TICKS;
        this.isSearching = true;
        const coords = this.props.gps.coords;
        this.props.nearestUtils.getAirspacesAt(coords.lat, coords.lon, 20, BitFlags.createFlag(BoundaryType.Center)).then(
            centers => {
                //The flag clears even when the body throws, or the page would never search again
                try {
                    this.frequencies = centerFrequencies(centers);
                    this.requiresRedraw = true;
                } finally {
                    this.isSearching = false;
                }
            },
            e => {
                //A failed look-up keeps the rows, shows on the error page, and the next one runs (as OTH 2, #95)
                this.isSearching = false;
                console.error(e);
                if (e instanceof Error) {
                    this.props.bus.getPublisher<ErrorEvent>().pub("error", e);
                }
            },
        );
    }
}
