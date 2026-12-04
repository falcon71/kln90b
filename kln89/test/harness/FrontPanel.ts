import {
    EVT_ALT,
    EVT_APPR_ARM,
    EVT_CLR,
    EVT_CURSOR,
    EVT_DCT,
    EVT_ENT,
    EVT_INNER_LEFT,
    EVT_INNER_RIGHT,
    EVT_MSG,
    EVT_NRST,
    EVT_OBS,
    EVT_OUTER_LEFT,
    EVT_OUTER_RIGHT,
    EVT_POWER,
    EVT_SCAN,
} from '../../src/HEvents';

/**
 * The unit's controls, driven through the H events of HEvents.ts as the sim and the aircraft's hardware send them. Every
 * method sends at once and advances no time: the screen shows the result after the next display tick (HeadlessUnit.ticks).
 */
export class FrontPanel {

    /**
     * @param sendEvent hands an event to the unit
     * @param isScanPulled whether the unit has the inner knob pulled out
     */
    constructor(private readonly sendEvent: (evt: string) => void, private readonly isScanPulled: () => boolean) {
    }

    /** A raw event string, also one no control of the KLN 89B sends */
    public send(event: string): void {
        this.sendEvent(event);
    }

    /** Turns the power knob to the other position */
    public power(): void {
        this.send(EVT_POWER);
    }

    public msg(): void {
        this.send(EVT_MSG);
    }

    public obs(): void {
        this.send(EVT_OBS);
    }

    public alt(): void {
        this.send(EVT_ALT);
    }

    public nrst(): void {
        this.send(EVT_NRST);
    }

    public directTo(): void {
        this.send(EVT_DCT);
    }

    public clr(): void {
        this.send(EVT_CLR);
    }

    public ent(): void {
        this.send(EVT_ENT);
    }

    public crsr(): void {
        this.send(EVT_CURSOR);
    }

    /** The GPS APR switch */
    public apprArm(): void {
        this.send(EVT_APPR_ARM);
    }

    /** The outer knob; positive clicks turn it clockwise */
    public outer(clicks: number): void {
        this.turn(clicks, EVT_OUTER_RIGHT, EVT_OUTER_LEFT);
    }

    /** The inner knob; positive clicks turn it clockwise */
    public inner(clicks: number): void {
        this.turn(clicks, EVT_INNER_RIGHT, EVT_INNER_LEFT);
    }

    /** Pulls the inner knob out; sends nothing when it is out already */
    public pullScan(): void {
        if (!this.isScanPulled()) {
            this.send(EVT_SCAN);
        }
    }

    /** Pushes the inner knob in; sends nothing when it is in already */
    public pushScan(): void {
        if (this.isScanPulled()) {
            this.send(EVT_SCAN);
        }
    }

    private turn(clicks: number, clockwise: string, counterclockwise: string): void {
        for (let i = 0; i < Math.abs(clicks); i++) {
            this.send(clicks > 0 ? clockwise : counterclockwise);
        }
    }
}
