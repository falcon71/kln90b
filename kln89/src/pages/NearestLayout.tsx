import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";

/**
 * The parts of a waypoint page that differ between its plain layout and its nearest layout (KLN 89 3-45, 3-46, 3-49,
 * 3-51; spec of session 7a, section 8.4; the KLN 89 trainer, 2026-12-06): APT 1, APT 2, VOR 1 and NDB 1. Each part
 * stands in a span of its own; the one of the other layout is hidden by `d-none`, so that nothing covers. The page calls
 * show() in its redraw, which redraws when the layout changes (WaypointPage.isNearestShown).
 */
export class NearestLayout {
    private readonly plainRefs = new Map<string, NodeReference<HTMLSpanElement>>();
    private readonly nearestRefs = new Map<string, NodeReference<HTMLSpanElement>>();

    /** @param nearest whether the page shows its nearest layout */
    constructor(private readonly nearest: () => boolean) {
    }

    /** A part of the plain layout, by a key unique on the page */
    public plain(key: string, content: VNode | string | (VNode | string)[]): VNode {
        return this.part(this.plainRefs, key, content, !this.nearest());
    }

    /** A part of the nearest layout, by a key unique on the page */
    public nearestPart(key: string, content: VNode | string | (VNode | string)[]): VNode {
        return this.part(this.nearestRefs, key, content, this.nearest());
    }

    private part(refs: Map<string, NodeReference<HTMLSpanElement>>, key: string, content: VNode | string | (VNode | string)[], shown: boolean): VNode {
        const ref = FSComponent.createRef<HTMLSpanElement>();
        refs.set(key, ref);
        return (<span ref={ref} class={shown ? '' : 'd-none'}>{content}</span>);
    }

    /** Shows the parts of the layout the page is in and hides the others; nothing before the page is rendered */
    public show(): void {
        const nearest = this.nearest();
        this.plainRefs.forEach(ref => this.toggle(ref, nearest));
        this.nearestRefs.forEach(ref => this.toggle(ref, !nearest));
    }

    private toggle(ref: NodeReference<HTMLSpanElement>, hidden: boolean): void {
        if (TickController.checkRef(ref)) {
            ref.instance.classList.toggle('d-none', hidden);
        }
    }
}
