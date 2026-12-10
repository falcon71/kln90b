import {AirspaceArea} from "@klncore/data/navdata/AirspaceAreas";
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

/**
 * AIRSPACE ALERT stays while the alert still warns of the area (the warned areas map its key to this message) and the
 * aircraft is not laterally inside any sector of it (#523). Reading the message does not remove it (#412). The alert
 * ends it in its own tick, when it removes or replaces the key or when the aircraft is inside the area; the message
 * only answers from that flag and reads no position. Once ended, it has left the MSG page for good and stays invalid,
 * so the next check that finds the area to warn of again posts a new one, even if the aircraft was back outside before
 * that check.
 */
export class AirspaceAlertMessage implements Message {

    public seen: boolean = false;
    private _ended: boolean = false;

    constructor(public message: string[], private _area: AirspaceArea, public readonly key: string) {
    }

    public get area(): AirspaceArea {
        return this._area;
    }

    public get ended(): boolean {
        return this._ended;
    }

    /** The alert hands each open message the area of its key on every check, so a sector that joined the search counts (#523) */
    public setArea(area: AirspaceArea): void {
        this._area = area;
    }

    /** Called by the alert, never by the message itself */
    public end(): void {
        this._ended = true;
    }

    public isConditionValid(): boolean {
        //TODO need to check that we are still closing in
        return !this._ended;
    }
}

/**
 * INSIDE SPC USE AIRSPACE stays while the aircraft is inside the area (the entered areas map its key to this message) and
 * laterally inside any sector of the area (#523). Reading the message does not remove it (#412). Like AIRSPACE ALERT,
 * the alert ends it in its own tick, and it stays invalid once ended, so the next check that finds the aircraft inside
 * again posts a new one.
 */
export class InsideAirspaceMessage implements Message {

    public seen: boolean = false;
    private _ended: boolean = false;

    constructor(public message: string[], private _area: AirspaceArea, public readonly key: string) {
    }

    public get area(): AirspaceArea {
        return this._area;
    }

    public get ended(): boolean {
        return this._ended;
    }

    /** The alert hands each open message the area of its key on every check, so a sector that joined the search counts (#523) */
    public setArea(area: AirspaceArea): void {
        this._area = area;
    }

    /** Called by the alert, never by the message itself */
    public end(): void {
        this._ended = true;
    }

    public isConditionValid(): boolean {
        return !this._ended;
    }
}
