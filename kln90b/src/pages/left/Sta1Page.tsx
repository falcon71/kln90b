import {
    FSComponent,
    GPSSatellite,
    GPSSatelliteState,
    NodeReference,
    VNode,
} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {PageProps, UIElementChildren} from "../Page";
import {NO_CURSOR_CONTROLLER} from "../CursorController";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {padInt} from "@klncore/data/NumberFormat";
import {halForMode} from "@klncore/services/ModeController";
import {ReceiverState, receiverRows, receiverState, SatelliteRow} from "@klncore/gps/ReceiverStatus";


type Sta1PageTypes = {
    line0: TextDisplay,
    line1: TextDisplay,
    line2: TextDisplay,
    line3: TextDisplay,
    line4: TextDisplay,
    line5: TextDisplay,
}

/**
 * 5-29
 */
export class Sta1Page extends SixLineHalfPage {

    public readonly cursorController = NO_CURSOR_CONTROLLER;
    readonly children: UIElementChildren<Sta1PageTypes> = new UIElementChildren<Sta1PageTypes>({
        line0: new TextDisplay("STATE"),
        line1: new TextDisplay(""),
        line2: new TextDisplay(""),
        line3: new TextDisplay(""),
        line4: new TextDisplay(""),
        line5: new TextDisplay(""),
    });

    readonly name: string = "STA 1";

    protected readonly ref: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();


    constructor(props: PageProps) {
        super(props);

        this.numPages = this.getRows().length <= 4 ? 1 : 2;
    }

    public render(): VNode {
        return (<pre>
                {this.children.get("line0").render()}<br/>
            {this.children.get("line1").render()}<br/>
            {this.children.get("line2").render()}<br/>
            {this.children.get("line3").render()}<br/>
            {this.children.get("line4").render()}<br/>
            {this.children.get("line5").render()}
        </pre>);
    }

    public override tick(blink: boolean): void {
        this.requiresRedraw = true;

        this.numPages = this.getRows().length <= 4 ? 1 : 2;
        //5-29: the second page goes with the fifth satellite; a unit on it falls back to the first page (#466)
        if (this.currentPage >= this.numPages) {
            this.currentPage = this.numPages - 1;
        }

        super.tick(blink);
    }

    protected override redraw(): void {
        const rows = this.getRows();

        if(this.currentPage === 0){
            this.children.get("line0").text = `STATE ${this.stateText()}`;
            this.children.get("line1").text = " SV SNR ELE";
            this.children.get("line2").text = this.drawSat(rows[0]);
            this.children.get("line3").text = this.drawSat(rows[1]);
            this.children.get("line4").text = this.drawSat(rows[2]);
            this.children.get("line5").text = this.drawSat(rows[3]);
        } else {
            //The photo of a real unit shows the header on this page too, although the Pilot's Guide (5-29) and the ORS 1
            //manual show none. The four satellites follow it
            this.children.get("line0").text = " SV SNR ELE";
            //No more than 8
            this.children.get("line1").text = this.drawSat(rows[4]);
            this.children.get("line2").text = this.drawSat(rows[5]);
            this.children.get("line3").text = this.drawSat(rows[6]);
            this.children.get("line4").text = this.drawSat(rows[7]);
            if (this.props.planeSettings.debugMode) {
                //Only one line is left, so the almanac and the time to fix share it
                const sats = this.props.sensors.in.gps.gpsSatComputer.getChannels().filter(sat => sat !== null) as GPSSatellite[];
                const ttf = Math.max(...sats.map(sat => (sat as any).data.timeToAcquire / 1000).filter(ttf => !Number.isNaN(ttf)));
                this.children.get("line5").text = `A:${this.props.sensors.in.gps.gpsSatComputer.isAlmanacValid() ? "Y" : "N"}${Math.round((this.props.sensors.in.gps.gpsSatComputer as any).almanacProgress * 100)} T:${Math.round(ttf)}`;
            } else {
                this.children.get("line5").text = "";
            }
        }
    }

    private stateText(): string {
        switch (receiverState(this.props.sensors.in.gps, halForMode(this.props.memory.navPage.navmode))) {
            case ReceiverState.Failed:
                return "FAILR";
            case ReceiverState.Degraded:
                return "DEGRD";
            case ReceiverState.NavData:
                return "NAV D";
            case ReceiverState.NavAltitude:
                return "NAV A";
            case ReceiverState.Nav:
                return "  NAV";
            case ReceiverState.Transition:
                return " TRAN";
            case ReceiverState.Acquisition:
                return "  ACQ";
            case ReceiverState.Init:
                return " INIT";
        }
    }

    private getRows(): SatelliteRow[] {
        return receiverRows(this.props.sensors.in.gps).slice().sort((a, b) => a.prn - b.prn);
    }

    private drawSat(row: SatelliteRow | undefined): string{
        if(row === undefined){
            return " ";
        }
        const state = row.state;
        const sv = row.prn;
        let used: string;
        let health: string;
        let snr: number;
        const ele = row.elevationDeg === null ? "--" : padInt(row.elevationDeg, 2);
        switch (state) {
            case GPSSatelliteState.InUse:
            case GPSSatelliteState.InUseDiffApplied:
                used = ' ';
                health = ' ';
                snr = row.snr; //5-29, 5-30, Installation Manual C-7: the receiver's own SNR estimate (#464, #467)
                break;
            case GPSSatelliteState.Unreachable:
                used = '*';
                health = '-';
                snr = 0;
                break;
            case GPSSatelliteState.Faulty:
                used = '*';
                health = 'B';
                snr = 0;
                break;
            case GPSSatelliteState.None:
            case GPSSatelliteState.Acquired:
            case GPSSatelliteState.DataCollected:
                used = '*';
                health = ' ';
                snr = 0; // https://youtu.be/8esFTk7Noj8?t=62
                break;

        }
        return `${used}${padInt(sv, 2)}${health} ${padInt(snr, 2)} ${ele}°`;
    }
}