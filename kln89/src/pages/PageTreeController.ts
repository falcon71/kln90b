import {FourLinePage} from "./FourLinePage";
import {PageProps} from "./Page";

/**
 * A page tree: the groups the outer knob selects (the page types on the bezel), each with the page classes the inner
 * knob walks. The tree of the unit is in PageTrees.ts. This module imports no page, so that no page that owns a
 * controller closes an import cycle through it (the KLN 90B's build fails on an import cycle, #557)
 */
export type PageTree = readonly (readonly (new (props: PageProps) => FourLinePage)[])[];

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
     * for its approval over another page (WaypointConfirmPage). The page given is not shown, and the page its type was
     * left on stays the one the type remembers
     * @param page a page of the type to count from; its class must be a slot of the tree
     * @param direction forward or backwards
     */
    public movePageFrom(page: FourLinePage, direction: number): void {
        [this.pageIndex] = this.getPageIndices(page);
        this.movePage(direction);
    }

    /**
     * Selects the next subpage in the right pagetree. The screens of the page shown are read at each step, so a page
     * whose number of screens changes while it shows (OTH 2) is walked by the number it has now (FourLinePage.numPages)
     * @param direction forward or backwards
     */
    public moveSubpage(direction: number): void {
        if (direction < 0) {
            if (this.currentPage.currentPage > 0) {
                this.currentPage.setCurrentPage(this.currentPage.currentPage + direction);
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

    /** A new page of the slot, or the page that stands in for it (FourLinePage.standIn) */
    private createPage(type: new (props: PageProps) => FourLinePage): FourLinePage {
        return new type(this.props).standIn();
    }

    /**
     * The group and the page of the slot the page stands in: the slot that is the page's slot class or a class it extends
     * (FourLinePage.slotClass), so that a page outside the tree that stands in for a slot is found there
     */
    private getPageIndices(page: FourLinePage): [number, number] {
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
        throw new Error(`page ${page} not found in pagetree`);
    }

    private getPageSubIndex(): number {
        return this.subPageIndices[this.pageIndex];
    }

    private setPageSubIndex(rightSubpageIndex: number): void {
        this.subPageIndices[this.pageIndex] = rightSubpageIndex;
    }
}
