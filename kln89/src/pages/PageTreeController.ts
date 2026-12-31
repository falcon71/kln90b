import {FourLinePage} from "./FourLinePage";
import {PageProps} from "./Page";
import {PAGE_TYPES, PageType} from "../Screen";

/**
 * A page tree: the groups the outer knob selects (the page types on the bezel), each with the page classes the inner
 * knob walks. The tree of the unit is in PageTrees.ts. This module imports no page, so that no page that owns a
 * controller closes an import cycle through it (the KLN 90B's build fails on an import cycle, #557)
 */
export type PageTree = readonly (readonly PageSlot[])[];

/**
 * A slot of the page tree: a page class. The knobs pass over none, NAV 4 with an empty map included (#626: a real KLN 89B
 * at rest, the video "KLN-89B Approach programming", 05:22)
 */
export type PageSlot = new (props: PageProps) => FourLinePage;

/**
 * This class handles navigation in the page tree. A copy of the KLN 90B's controller (kln90b/docs/architecture.md,
 * "PageTreeController") over the KLN 89B's FourLinePage
 */
export class PageTreeController {
    private readonly tree: PageTree;
    private readonly subPageIndices: number[];
    private pageIndex: number = 0;

    constructor(tree: PageTree, public currentPage: FourLinePage, public props: PageProps, private readonly onPageChanged: (newpage: FourLinePage) => void) {
        this.tree = tree;
        this.subPageIndices = this.tree.map(() => 0);

        [this.pageIndex, this.subPageIndices[this.pageIndex]] = this.getPageIndices(currentPage);
    }

    public setPage(page: FourLinePage): void {
        if (this.currentPage === page) {
            return;
        }
        this.currentPage = page;
        [this.pageIndex, this.subPageIndices[this.pageIndex]] = this.getPageIndices(page);
        this.onPageChanged(page);
    }

    /**
     * Selects the next page in the right pagetree. Each group remembers the page it was left on
     * @param direction forward or backwards
     */
    public movePage(direction: number): void {
        this.pageIndex += direction;
        if (this.pageIndex < 0) {
            this.pageIndex = this.tree.length - 1;
        } else if (this.pageIndex >= this.tree.length) {
            this.pageIndex = 0;
        }

        const type = this.tree[this.pageIndex][this.getPageSubIndex()];
        this.setPage(this.createPage(type));
    }

    /**
     * Selects the page type next to the type of the given page, which need not be the page shown: a waypoint page shown
     * for its approval over another page (WaypointConfirmPage). The page its type comes back on is the one viewed last
     * (pageViewed)
     * @param page a page of the type to count from; its class must be a slot of the tree
     * @param direction forward or backwards
     */
    public movePageFrom(page: FourLinePage, direction: number): void {
        [this.pageIndex] = this.getPageIndices(page);
        this.movePage(direction);
    }

    /**
     * A page of a type was viewed: its type comes back on the page of that slot, the one viewed last (3-12). For a page
     * that shows over the base page or shows again; the base page itself and the type the knobs count from stay. A page
     * outside the tree (the Direct To page) changes nothing
     */
    public pageViewed(page: FourLinePage): void {
        const indices = this.findPageIndices(page);
        if (indices !== null) {
            this.subPageIndices[indices[0]] = indices[1];
        }
    }

    /**
     * The slot the type comes back on: the one viewed last (pageViewed)
     * @param type the page type, one of the groups in the order of PAGE_TYPES
     */
    public slotOf(type: PageType): PageSlot {
        const pageIndex = PAGE_TYPES.indexOf(type);
        return this.tree[pageIndex][this.subPageIndices[pageIndex]];
    }

    /**
     * Selects the next subpage in the right pagetree. The screens of the page shown are read at each step, so a page
     * whose number of screens changes while it shows (OTH 2) is walked by the number it has now (FourLinePage.numPages).
     * In a type with one slot (ACT) the screens wrap: the pushed inner knob walks the pages of the waypoint ACT shows
     * and wraps (KLN 89 4-11; the video of the ACT pages at 05:18 and 08:35; design of session 10, section 9)
     * @param direction forward or backwards
     */
    public moveSubpage(direction: number): void {
        const oneSlot = this.tree[this.pageIndex].length === 1;
        if (direction < 0) {
            if (this.currentPage.currentPage > 0) {
                this.currentPage.setCurrentPage(this.currentPage.currentPage + direction);
            } else if (oneSlot) {
                this.currentPage.setCurrentPage(this.currentPage.numPages - 1);
            } else {
                let newIdx = this.getPageSubIndex() + direction;
                if (newIdx < 0) {
                    newIdx = this.tree[this.pageIndex].length - 1;
                }
                if (newIdx !== this.getPageSubIndex()) {
                    this.setPageSubIndex(newIdx);
                    const type = this.tree[this.pageIndex][this.getPageSubIndex()];
                    this.setPage(this.createPage(type));
                    this.currentPage.showLastPage();
                }
            }

        } else {
            if (this.currentPage.currentPage + 1 < this.currentPage.numPages) {
                this.currentPage.setCurrentPage(this.currentPage.currentPage + direction);
            } else if (oneSlot) {
                this.currentPage.setCurrentPage(0);
            } else {
                let newIdx = this.getPageSubIndex() + direction;
                if (newIdx >= this.tree[this.pageIndex].length) {
                    newIdx = 0;
                }
                if (newIdx !== this.getPageSubIndex()) {
                    this.setPageSubIndex(newIdx);
                    const type = this.tree[this.pageIndex][this.getPageSubIndex()];
                    this.setPage(this.createPage(type));
                    this.currentPage.setCurrentPage(0);
                }
            }
        }
    }

    /**
     * Shows page 1 of the type as the base page, whatever page of the type was shown last; the pages pushed over the old
     * base page close. The NRST menu's ENT (KLN 89 3-26; the KLN 89 trainer, 2026-12-06)
     * @param type the page type, one of the groups in the order of PAGE_TYPES
     * @param prepare called with the new page before the page that stands in for it is chosen (FourLinePage.standIn),
     *                so that a waypoint shown on it at once decides that: USR 1 stands in USR 0 only without one
     * @returns the page shown
     * @throws Error if the type's first slot is not a page of the type
     */
    public showFirstPage(type: PageType, prepare: (page: FourLinePage) => void = () => {
    }): FourLinePage {
        const pageIndex = PAGE_TYPES.indexOf(type);
        const page = new this.tree[pageIndex][0](this.props);
        if (page.pageType !== type) {
            page.destroy();
            throw new Error(`showFirstPage: the first slot of group ${pageIndex} is not a page of ${type}`);
        }
        try {
            prepare(page);
        } catch (e) {
            page.destroy();
            throw e;
        }
        const shown = page.standIn();
        this.setPage(shown);
        return shown;
    }

    /** A new page of the slot, or the page that stands in for it (FourLinePage.standIn) */
    private createPage(type: new (props: PageProps) => FourLinePage): FourLinePage {
        return new type(this.props).standIn();
    }

    /**
     * The group and the page of the slot the page stands in: the slot that is the page's slot class or a class it extends
     * (FourLinePage.slotClass), so that a page outside the tree that stands in for a slot is found there
     */
    private getPageIndices(page: FourLinePage): [number, number] {
        const indices = this.findPageIndices(page);
        if (indices === null) {
            throw new Error(`page ${page} not found in pagetree`);
        }
        return indices;
    }

    /** As getPageIndices, null for a page outside the tree */
    private findPageIndices(page: FourLinePage): [number, number] | null {
        const slotClass = page.slotClass();
        for (let pageIndex = 0; pageIndex < this.tree.length; pageIndex++) {
            const subPageTree = this.tree[pageIndex];
            for (let subpageIndex = 0; subpageIndex < subPageTree.length; subpageIndex++) {
                const subpage = subPageTree[subpageIndex];
                if (slotClass === subpage || slotClass.prototype instanceof subpage) {
                    return [pageIndex, subpageIndex];
                }
            }
        }
        return null;
    }

    private getPageSubIndex(): number {
        return this.subPageIndices[this.pageIndex];
    }

    private setPageSubIndex(rightSubpageIndex: number): void {
        this.subPageIndices[this.pageIndex] = rightSubpageIndex;
    }
}
