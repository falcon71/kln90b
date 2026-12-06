import {HeadlessUnit} from '../boot';
import {PageProps} from '../../../src/pages/Page';
import {typeIdent} from '../identEntry';
import {mainPage} from '../pages';
import {Nav1Page} from '../../../src/pages/Nav1Page';
import {DirectToPage} from '../../../src/pages/DirectToPage';

/** The Direct To page's ident field: its row on the screen and its first cell (DirectToPage) */
const DTO_FIELD_ROW = 2;
const DTO_FIELD_COLUMN = 11;
/** Display ticks after an ENT, for the lookup of the ident to answer */
const ENT_TICKS = 2;

/**
 * The operations of a flight on the unit's controls (the unit's own FrontPanel, HeadlessUnit.panel), each with the
 * display ticks it needs, so that a flight test reads as the pilot's actions. Time passes, and the aircraft flies on.
 */
export class FrontPanel {

    constructor(private readonly unit: HeadlessUnit, private readonly props: PageProps) {
    }

    /**
     * A Direct To a typed ident (3-32): D->, the ident typed into the blank field, ENT shows the waypoint's page for
     * approval, ENT approves it and NAV 1 shows (the trainer, 2026-12-06)
     * @throws Error if the Direct To page did not show, or NAV 1 does not show the ident active afterwards
     */
    public async directTo(ident: string): Promise<void> {
        await this.openDirectTo();
        await typeIdent(this.unit, ident, DTO_FIELD_ROW, DTO_FIELD_COLUMN);
        this.unit.panel.ent();
        await this.unit.ticks(ENT_TICKS);
        this.unit.panel.ent();
        await this.unit.ticks(ENT_TICKS);
        this.expectNav1(ident);
    }

    /**
     * The recentering (3-34): D-> with the active waypoint as the default and ENT, which lays a new course from the
     * aircraft and shows NAV 1 without an approval (the trainer, 2026-12-06)
     * @throws Error if the Direct To page did not show, or NAV 1 does not show the same waypoint active afterwards
     */
    public async recenter(): Promise<void> {
        const active = this.activeIdent();
        if (active === null) {
            throw new Error('recenter: nothing is active');
        }
        await this.openDirectTo();
        this.unit.panel.ent();
        await this.unit.ticks(ENT_TICKS);
        this.expectNav1(active);
    }

    private async openDirectTo(): Promise<void> {
        this.unit.panel.directTo();
        await this.unit.ticks();
        if (!(mainPage(this.unit).getPage() instanceof DirectToPage)) {
            throw new Error(`D->: the Direct To page does not show\n${this.unit.screen.text().join('\n')}`);
        }
    }

    private activeIdent(): string | null {
        return this.props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident ?? null;
    }

    private expectNav1(ident: string): void {
        if (!(mainPage(this.unit).getPage() instanceof Nav1Page) || this.activeIdent() !== ident) {
            throw new Error(`Direct To ${ident}: NAV 1 does not show it active\n${this.unit.screen.text().join('\n')}`);
        }
    }
}
