import {SixLineHalfPage} from "./FiveSegmentPage";
import {PageProps} from "./Page";

/**
 * A page tree: the groups the outer knob selects, each with the page classes the inner knob walks. The trees of the unit
 * are in PageTrees.ts and WaypointPageTree.ts, FLR_PAGE_TREE in Flr1Page.tsx. This module imports no page, so that no
 * page that owns a controller closes an import cycle through it (#557)
 */
export type PageTree = readonly (readonly Function[])[];

/**
 * Returns a copy of the tree without the removed page classes. The module-level trees are shared by every controller
 * (each power-on, every ACT visit and every waypoint confirmation builds one), so they are never changed (#90)
 */
export function filterPageTree(tree: PageTree, removed: readonly Function[]): Function[][] {
    return tree.map(group => group.filter(page => !removed.includes(page)));
}

/**
 * This class handles navigation in the page tree
 */
export class PageTreeController {
    private readonly tree: PageTree;
    private readonly subPageIndices: number[];
    private pageIndex: number = 0;

    constructor(tree: PageTree, public currentPage: SixLineHalfPage, public props: PageProps, private readonly onPageChanged: (newpage: SixLineHalfPage) => void) {
        this.tree = tree;
        this.subPageIndices = this.tree.map(() => 0);

        [this.pageIndex, this.subPageIndices[this.pageIndex]] = this.getPageIndices(currentPage);
    }

    public setPage(page: SixLineHalfPage) {
        if (this.currentPage === page) {
            return;
        }
        this.currentPage = page;
        [this.pageIndex, this.subPageIndices[this.pageIndex]] = this.getPageIndices(page);
        this.onPageChanged(page);
    }

    /**
     * Selects the next page in the right pagetree
     * @param direction forward or backwards
     * @private
     */
    public movePage(direction: number) {
        this.pageIndex += direction;
        if (this.pageIndex < 0) {
            this.pageIndex = this.tree.length - 1;
        } else if (this.pageIndex >= this.tree.length) {
            this.pageIndex = 0;
        }

        this.turnToPage();
    }

    /**
     * A page of a group was viewed: the group comes back on it (3-12). The page the knobs count from stays. A page outside
     * the tree changes nothing
     */
    public pageViewed(page: SixLineHalfPage): void {
        const indices = this.findPageIndices(page);
        if (indices !== null) {
            this.subPageIndices[indices[0]] = indices[1];
        }
    }

    /**
     * Selects the next subpage in the right pagetree
     * @param direction forward or backwards
     * @private
     */
    public moveSubpage(direction: number) {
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
                    this.turnToPage();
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
                    this.turnToPage();
                    this.currentPage.setCurrentPage(0);
                }
            }
        }
    }

    /** Leaves the current page for the one the indices name. The new page is built last: it may read what the old one gives back (#720) */
    private turnToPage(): void {
        this.currentPage.left();
        this.setPage(this.createPage(this.tree[this.pageIndex][this.getPageSubIndex()]));
    }

    private createPage(type: any): SixLineHalfPage {
        return new type(this.props);

    }

    private getPageIndices(page: SixLineHalfPage): [number, number] {
        const indices = this.findPageIndices(page);
        if (indices === null) {
            throw new Error(`page ${page} not found in pagetree`);
        }
        return indices;
    }

    private findPageIndices(page: SixLineHalfPage): [number, number] | null {
        for (let pageIndex = 0; pageIndex < this.tree.length; pageIndex++) {
            const subPageTree = this.tree[pageIndex];
            for (let subpageIndex = 0; subpageIndex < subPageTree.length; subpageIndex++) {
                const subpage = subPageTree[subpageIndex];
                // noinspection SuspiciousTypeOfGuard
                if (page instanceof subpage) {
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

/**
 * The WaypointConfirmPage and ActPage have dynamic trees depending on the type of data they show
 */
export interface CustomPageTreeController {
    pageTreeController: PageTreeController;
}

export function isCustomPageTreeController(page: any): page is CustomPageTreeController {
    return "pageTreeController" in page;
}
