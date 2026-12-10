import {Message} from "@klncore/data/MessageHandler";

/**
 * A status line message (3-10) is also an entry on the MSG page (AVsoftech 90B trainer, 2026-10-24), so that a pilot who
 * could not see it, on Super NAV 5, can still read it. The status line posts it, counts its 5 seconds and ends it. It never
 * counts as read: reading it does not stop the MSG prompt from flashing, only the status line clearing it does (3-16).
 */
export class ScratchpadMessage implements Message {

    public readonly message: string[];
    /** The time the status line has shown it, null until its first visible display tick */
    public elapsedMs: number | null = null;
    public ended: boolean = false;

    constructor(text: string) {
        this.message = [text];
    }

    public get seen(): boolean {
        return false;
    }

    public set seen(_value: boolean) {
        //never read
    }

    public isConditionValid(): boolean {
        return !this.ended;
    }
}
