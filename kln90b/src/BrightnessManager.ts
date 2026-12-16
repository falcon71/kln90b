import {EventBus, HEvent, MathUtils, SimVarValueType, Wait} from "@microsoft/msfs-sdk";
import {PowerEvent, PowerEventData} from "@klncore/PowerEvent";
import {KLN90PlaneSettings} from "./settings/KLN90BPlaneSettings";
import {EVT_BRT_DEC, EVT_BRT_INC} from "./HEvents";

const BRIGHTNESS_STEP = 0.05;
const TIME_UNTIL_COLD = 10 * 60 * 1000; //The device is considered "cold" after this time
const TIME_TO_WARM = 6000; //takes about 6 seconds to warm up: https://youtube.com/shorts/9We5fcd2-VE?feature=share

const BRIGHTNESS_TICKRATE = 100;
const TIME_TO_REACH_FULL_BRIGHTNESS = 4000;

export class BrightnessManager {

    private brightnessSetting = 1; //Position of the knob
    private possibleBrightness = 0; //Depends on power
    private container: HTMLElement;
    private simVarWritten: boolean = true; //False only while a write of our own is under way. Every other value of the LVar is the aircraft's (#600)
    private powerGeneration = 0; //Counts the power events, so that the ramp of an earlier power-on can tell it was overtaken

    constructor(bus: EventBus, private readonly planeSetting: KLN90PlaneSettings) {
        this.container = document.getElementById('InstrumentsContainer')!;
        bus.getSubscriber<PowerEvent>().on("powerEvent").handle(this.powerChanged.bind(this));
        //The brightness turns of the BRT/PUSH ON knob, in every power state
        bus.getSubscriber<HEvent>().on('hEvent').handle((e: string) => {
            switch (e) {
                case EVT_BRT_INC:
                    this.incBrightness();
                    break;
                case EVT_BRT_DEC:
                    this.decBrightness();
                    break;
            }
        });

        //Real unit: fictional as a signal. L:KLN90B_Brightness is the position of the front-panel brightness knob, which
        //has no connector pin. P901 pins 28, 29 and 32 dim only the panel lighting (Installation manual 2-6)
        this.brightnessSetting = SimVar.GetSimVarValue(this.planeSetting.lvars.BRIGHTNESS, SimVarValueType.Number);
        if(this.brightnessSetting === 0){
            this.setBrightness(1); //Initialize with 1
        }
    }

    public incBrightness(): void {
        this.setBrightness(this.brightnessSetting + BRIGHTNESS_STEP);
    }

    public decBrightness(): void {
        this.setBrightness(this.brightnessSetting - BRIGHTNESS_STEP);
    }

    public setBrightnessExternal(brightness: number): void {
        if (!this.simVarWritten) {
            if (this.brightnessSetting == brightness) {
                this.simVarWritten = true; //During startup it does not seem to work well. If both values are the same, then the SimVar has been written
                return;
            }
            //Happens when the users uses the events. We are about to write the simvar, but the read operation will still yield the old value, this resetting the user action
            console.log(`Ignoring setBrightnessExternal, last Value is not yet written. Current: ${this.brightnessSetting} External: ${brightness}`);
            return;
        }
        this.setBrightness(brightness);
    }

    private setBrightness(brightness: number): void {
        brightness = MathUtils.clamp(brightness, 0, 1);
        if(this.brightnessSetting === brightness){
            return;
        }

        this.brightnessSetting = brightness;
        this.updateLvar();
        this.refreshElement();
    }

    private updateLvar(): void{
        this.simVarWritten = false;
        //Real unit: fictional, the brightness knob's position (see the constructor)
        SimVar.SetSimVarValue(this.planeSetting.lvars.BRIGHTNESS, SimVarValueType.Number, this.brightnessSetting).then(() => this.simVarWritten = true);
    }


    private refreshElement() {
        console.log("Brightness", this.brightnessSetting, this.possibleBrightness);
        this.container.style.opacity = Math.min(this.brightnessSetting, this.possibleBrightness).toString();
    }

    private powerChanged(evt: PowerEventData) {
        this.powerGeneration++;
        if (evt.isPowered) {
            if (this.planeSetting.debugMode) {
                this.possibleBrightness = 1;
                this.refreshElement();
            } else {
                this.possibleBrightness = 0;
                this.refreshElement();
                this.powerUp(evt.timeSincePowerChange);
            }
        } else {
            this.possibleBrightness = 0;
            this.refreshElement();
        }
    }

    private async powerUp(timePoweredOff: number) {
        const generation = this.powerGeneration;
        const warmUpTime = Math.min(timePoweredOff / TIME_UNTIL_COLD * TIME_TO_WARM, TIME_TO_WARM);
        await Wait.awaitDelay(warmUpTime);
        const brightnessIncrease = 1 / TIME_TO_REACH_FULL_BRIGHTNESS * BRIGHTNESS_TICKRATE;
        while (this.possibleBrightness < 1) {
            await Wait.awaitDelay(BRIGHTNESS_TICKRATE);
            if (generation !== this.powerGeneration) {
                return; //Switched off, or on again with a ramp of its own, while this one was waiting
            }

            this.possibleBrightness = Math.min(this.possibleBrightness + brightnessIncrease, 1);
            this.refreshElement();
        }
    }
}