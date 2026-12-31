import {convertTextToKLNCharset} from "@klncore/data/Text";
import {formatFrequency} from "@klncore/data/navdata/Frequencies";
import {NearestResultPage} from "./NearestResultPage";
import {PAGE_COLUMNS} from "../Screen";

/** Rows 1 to 3 hold a frequency each (KLN 89 3-32) */
const MAX_FREQUENCIES = 3;
const CTR = ' CTR';
/** The first cell of the frequencies: page cells 6 to 11 */
const FREQUENCY_COLUMN = 6;

/**
 * The CTR page (KLN 89 3-32, figure 3-98; spec of session 7b, section 7.5; the KLN 89 trainer, 2026-12-06): the Center
 * (ARTCC) at the present position and its frequencies, from the background search of `props.nearestCenter`:
 *
 * ```
 * MEMPHIS CTR      row 0: the name of the first frequency and CTR, cut so that CTR stays within 16 cells
 *       118.55     rows 1 to 3: up to three frequencies, sorted and without duplicates
 * ```
 *
 * It follows the search while it shows, and closes outside every Center (NearestResultPage).
 */
export class NearestCtrPage extends NearestResultPage {
    private shownRows = '';

    public pageId(): string {
        return 'CTR';
    }

    protected hasNothingToShow(): boolean {
        return this.props.nearestCenter.frequencies().length === 0;
    }

    protected rows(): readonly string[] {
        const frequencies = this.props.nearestCenter.frequencies();
        if (frequencies.length === 0) {
            return ['', '', '', ''];
        }
        const name = convertTextToKLNCharset(frequencies[0].name);
        const room = PAGE_COLUMNS - CTR.length;
        const cut = name.length > room ? name.substring(0, room).replace(/\s+$/, '') : name;
        const rows = [cut + CTR];
        for (let i = 0; i < MAX_FREQUENCIES; i++) {
            rows.push(i < frequencies.length ? ' '.repeat(FREQUENCY_COLUMN) + formatFrequency(frequencies[i].freqMHz) : '');
        }
        return rows;
    }

    override tick(blink: boolean): void {
        const shown = this.rows().join('\n');
        if (shown !== this.shownRows) {
            this.shownRows = shown;
            this.requiresRedraw = true;
        }
        super.tick(blink);
    }
}
