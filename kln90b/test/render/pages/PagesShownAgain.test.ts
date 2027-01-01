import {describe, expect, it, vi} from 'vitest';
import {BoundaryType} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, NEAREST_SEARCH_WAIT_MS, settle} from '../../harness/boot';
import {airport, ndb, vor} from '@klncore/testing/navdata/builders';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {savedFlightplan, savedUserWaypoints} from '../../harness/storage';
import {AIRDATA, ALTITUDE_ALERT, APR_ARM_SWITCH, fuelComputer, panelXml} from '../../harness/panelXml';
import {sidStarWorld} from '../../harness/fixtures';
import {MainPage} from '../../../src/pages/MainPage';
import {SixLineHalfPage} from '../../../src/pages/FiveSegmentPage';
import {PageProps} from '../../../src/pages/Page';
import {buildLeftPageTree, buildRightPageTree, LEFT_PAGE_TREE, RIGHT_PAGE_TREE} from '../../../src/pages/PageTrees';
import {Set0DummyPage} from '../../../src/pages/left/Set0Page';
import {Set2Page} from '../../../src/pages/left/Set2Page';
import {Sta1Page} from '../../../src/pages/left/Sta1Page';
import {Tri2Page} from '../../../src/pages/left/Tri2Page';
import {Tri4Page} from '../../../src/pages/left/Tri4Page';
import {Tri6Page} from '../../../src/pages/left/Tri6Page';

/*
 * A page that another one covered is drawn anew when it shows again, and must look as before (#724, #753, #754). The tests
 * walk the page trees themselves, so a new page is swept as soon as it has its slot, in the state this world gives it. They read
 * the text only: not the maps, nor the steps and questions of a page
 */

type PageSlot = new (props: PageProps) => SixLineHalfPage;
type Side = 'left' | 'right';

/** More screens than any slot has; the scan of a waypoint page's list ends there too */
const MAX_SCREENS = 12;

/** A unit with every optional page, a flight plan with its first waypoint active, and a waypoint of every type nearby */
async function bootWithEveryPage(): Promise<HeadlessUnit> {
    const world = sidStarWorld({sids: ['DEP1'], stars: true});
    const {lat, lon} = world.position;
    const plan = world.facilities.filter(f => ['ENRAA', 'KPRC'].includes(f.icaoStruct.ident));
    const unit = await bootUnit({
        facilities: [...world.facilities, vor('VVV', lat + 0.1, lon), ndb('NNN', lat + 0.2, lon)],
        position: world.position,
        panelXml: panelXml({...APR_ARM_SWITCH, ...AIRDATA, ...fuelComputer(), ...ALTITUDE_ALERT(true)}),
        storage: {
            ...savedFlightplan(0, plan),
            ...savedFlightplan(3, plan),
            ...savedUserWaypoints([{kind: 'sup', ident: 'USUP', lat: lat + 0.3, lon}]),
            //The lines of these pages that only show with the alert on
            altAlertEnabled: true,
            htAboveAptEnabled: true,
            airspaceAlertEnabled: true,
        },
    });
    await settle(unit);
    await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
    return unit;
}

const main = (unit: HeadlessUnit) => unit.props.pageManager.getCurrentPage() as MainPage;
const halfPage = (side: Side) => document.querySelector(`#pageContainer .${side}-page`)!;

/** What a half page shows. Read from the elements and not by Screen, which refuses the version of an unbuilt unit on STA 3 */
function shown(side: Side): string {
    const copy = halfPage(side).cloneNode(true) as Element;
    copy.querySelectorAll('.d-none').forEach(el => el.remove());
    return copy.textContent!;
}

/** Pages with a clock or the signals of the satellites, which move on meanwhile: there the digits may differ */
const LIVE: PageSlot[] = [Set2Page, Sta1Page];

const withoutDigits = (text: string) => text.replace(/\d/g, '#');

/** Covers the page with the ALT page and uncovers it, and returns the page's text before and after */
async function coverAndUncover(unit: HeadlessUnit, side: Side): Promise<{ before: string, after: string }> {
    const page = () => side === 'left' ? main(unit).getLeftPage() : main(unit).getRightPage();
    await vi.advanceTimersByTimeAsync(2000); //A page's search ends meanwhile
    const before = shown(side);
    const covered = page();
    const element = halfPage(side).firstChild;
    await unit.panel.alt();
    expect(page()).not.toBe(covered);
    await unit.panel.alt();
    expect(page()).toBe(covered);
    await vi.advanceTimersByTimeAsync(1000);
    expect(halfPage(side).firstChild).not.toBe(element); //Else the page was not drawn anew, and the test shows nothing
    return {before, after: shown(side)};
}

/** Shows a slot of the tree on the side, and compares each of its screens before and after the cover. Returns the screens */
async function sweep(unit: HeadlessUnit, side: Side, Slot: PageSlot): Promise<string[]> {
    const page = () => side === 'left' ? main(unit).getLeftPage() : main(unit).getRightPage();
    const slot = new Slot(unit.props);
    if (side === 'left') {
        main(unit).setLeftPage(slot);
    } else {
        main(unit).setRightPage(slot);
    }
    const before: Record<string, string> = {};
    const after: Record<string, string> = {};
    for (let i = 0; i < MAX_SCREENS && page() === slot; i++) {
        const screen = `${slot.name} screen ${slot.currentPage + 1}`;
        if (screen in before) {
            break;
        }
        const texts = await coverAndUncover(unit, side);
        before[screen] = LIVE.includes(Slot) ? withoutDigits(texts.before) : texts.before;
        after[screen] = LIVE.includes(Slot) ? withoutDigits(texts.after) : texts.after;
        await unit.panel.inner(side === 'left' ? 'L' : 'R', 1);
    }
    expect(Object.keys(before)).not.toHaveLength(0);
    expect(after).toEqual(before);
    expect(unit.errors).toEqual([]);
    return Object.keys(before);
}

const slots = (tree: Function[][]) => tree.reduce((all, group) => all.concat(group), []) as PageSlot[];
const named = (all: PageSlot[]) => all.map(slot => [slot.name, slot] as const);

describe('the right pages look the same after the ALT page was over them (#724)', () => {
    it.each(named(slots(RIGHT_PAGE_TREE)))('%s', async (_, Slot) => {
        const unit = await bootWithEveryPage();
        expect(slots(buildRightPageTree(unit.props))).toContain(Slot);
        await sweep(unit, 'right', Slot);
    });

    // CTR, REF and D/T show something else beside a flight plan page
    it.each(named(slots(RIGHT_PAGE_TREE)))('%s beside FPL 0', async (_, Slot) => {
        const unit = await bootWithEveryPage();
        await unit.panel.selectPage('L', 'FPL 0');
        await sweep(unit, 'right', Slot);
    });
});

describe('the left pages look the same after the ALT page was over them (#754)', () => {
    // SET 0 is a page over the whole screen, which the ALT page does not cover
    it.each(named(slots(LEFT_PAGE_TREE).filter(slot => slot !== Set0DummyPage)))('%s', async (_, Slot) => {
        const unit = await bootWithEveryPage();
        expect(slots(buildLeftPageTree(unit.props))).toContain(Slot);
        await sweep(unit, 'left', Slot);
    });
});

describe('a list of airspaces looks the same on its second page too (#754)', () => {
    // The second page has no header, and areas on all six rows (#526)
    it.each([['TRI 2', Tri2Page], ['TRI 4', Tri4Page], ['TRI 6', Tri6Page]] as [string, PageSlot][])('%s', async (name, Slot) => {
        const [kaaa, kbbb] = [airport('KAAA', 47, 8), airport('KBBB', 46, 8)];
        const area = (half: number) => airspace(`R-${half}`, BoundaryType.Restricted,
            [[46.5 + half, 8 - half], [46.5 + half, 8 + half], [46.5 - half, 8 + half], [46.5 - half, 8 - half]]);
        const unit = await bootUnit({
            facilities: [kaaa, kbbb], position: {lat: 47, lon: 8}, airspaces: [0.05, 0.07, 0.09, 0.11, 0.13].map(area),
            panelXml: panelXml(ALTITUDE_ALERT(true)), storage: savedFlightplan(0, [kaaa, kbbb]),
        });
        await settle(unit);
        Object.assign(unit.props.memory.triPage, {tri1To: kbbb, tri3From: kaaa, tri3To: kbbb});
        expect(await sweep(unit, 'left', Slot)).toEqual([`${name} screen 1`, `${name} screen 2`]);
    });
});
