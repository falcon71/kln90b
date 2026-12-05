import {PAGE_TYPES, PageType} from "../Screen";
import {PageProps} from "./Page";
import {PageTree} from "./PageTreeController";
import {placeholderPage} from "./PlaceholderPage";
import {FourLinePage} from "./FourLinePage";
import {Set2Page} from "./Set2Page";
import {Set8Page} from "./Set8Page";
import {Oth1Page} from "./Oth1Page";
import {Set1Page} from "./Set1Page";
import {Set12Page} from "./Set12Page";
import {Oth2Page} from "./Oth2Page";

/** A page that is built: its class, which names its type and number */
type BuiltPage = new (props: PageProps) => FourLinePage;

/**
 * The slots of a page type in the order the inner knob walks them: a page that is built, or the number of a page and the
 * session that builds it
 */
type Slots = readonly (BuiltPage | readonly [number | null, number])[];

/** The numbers of `first` to `last`, all built by one session */
function range(first: number, last: number, session: number): Slots {
    const slots: [number, number][] = [];
    for (let number = first; number <= last; number++) {
        slots.push([number, session]);
    }
    return slots;
}

/**
 * The pages of every page type: the pages that are built, and for every other one the roadmap session that builds it.
 * Placeholders until then
 */
const SLOTS: Record<PageType, Slots> = {
    APT: range(1, 6, 5),
    VOR: range(1, 2, 4),
    NDB: range(1, 2, 4),
    INT: range(1, 2, 4),
    USR: range(0, 3, 6),
    ACT: [[null, 10]],
    NAV: [[1, 8], [2, 8], [3, 8], [4, 12]],
    FPL: range(0, 25, 10),
    CAL: range(1, 8, 15),
    SET: [Set1Page, Set2Page, [3, 16], [4, 11], [5, 4], [6, 7], [7, 17], Set8Page, [9, 14], [10, 16], [11, 16], Set12Page],
    OTH: [Oth1Page, Oth2Page, [3, 19], [4, 6], [5, 6], [6, 16]],
};

/** The page types in the order of PAGE_TYPES, the order of their names on the bezel */
export const PAGE_TREE: PageTree = PAGE_TYPES.map(type =>
    SLOTS[type].map(slot => typeof slot === 'function' ? slot : placeholderPage(type, slot[0], slot[1])));

/**
 * The tree for a unit that is running. Later sessions take out the pages the aircraft does not have
 * @param props the services of the unit
 */
export function buildPageTree(props: PageProps): PageTree {
    return PAGE_TREE;
}
