import {
    ComponentProps,
    DisplayComponent,
    DisplayComponentFactory,
    EventBus,
    FSComponent,
    NodeReference,
    Publisher,
    VNode,
} from "@microsoft/msfs-sdk";
import {DisplayTickable, TickController} from "@klncore/TickController";
import {Page, PageProps} from "../pages/Page";
import {CHAR_HEIGHT, CHAR_WIDTH, MARGIN_X, MARGIN_Y, ZOOM_FACTOR} from "../data/Constants";
import {KeyboardEvent, KeyboardEventData} from "./StatusLine";
import {PowerEvent} from "@klncore/PowerEvent";
import {KLN90BUserSettings} from "../settings/KLN90BUserSettings";
import {ErrorPage} from "./ErrorPage";
import {PanelXmlErrorPage} from "./PanelXmlErrorPage";
import {PropsReadyEvent} from "../KLN90BCore";
import {EepromCalibration} from "../failures/EepromCalibration";
import KEY_ENTER = KeyCode.KEY_ENTER;
import KEY_ESCAPE = KeyCode.KEY_ESCAPE;


export type KeyboardSide = KeyboardEventData['side'];

export interface PageContainerProps extends ComponentProps {
    bus: EventBus;
    userSettings: KLN90BUserSettings,
}

/**
 * This class is needed, so the keyboard is always available and retains its state if the active page changes
 */
export class PageContainer extends DisplayComponent<PageContainerProps> implements DisplayTickable {

    private keyboardRef: NodeReference<HTMLInputElement> = FSComponent.createRef<HTMLInputElement>();
    private containerRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();

    private readonly keyboardPublisher: Publisher<KeyboardEvent>;

    private keyBoardInitialized = false;
    private readonly keyboardId = this.genGuid();
    private currentPage: DisplayComponent<PageProps> & Page | undefined;

    /** Exists once the services do: the container is built before them */
    private eepromCalibration: EepromCalibration | undefined;
    /** The shift last set, in screen pixels, so that the style is set only when it changes */
    private screenShiftX = 0;
    private screenShiftY = 0;

    constructor(props: PageContainerProps) {
        super(props);
        this.keyboardPublisher = props.bus.getPublisher<KeyboardEvent>();
        props.bus.getSubscriber<PowerEvent>().on("powerEvent").handle(this.resetKeyboard.bind(this));
        props.bus.getSubscriber<PropsReadyEvent>().on("propsReady").handle(pageProps => this.eepromCalibration = pageProps.eepromCalibration);
    }

    private _isLeftKeyboardActive = false;

    public get isLeftKeyboardActive(): boolean {
        return this._isLeftKeyboardActive;
    }

    private _isRightKeyboardActive = false;

    public get isRightKeyboardActive(): boolean {
        return this._isRightKeyboardActive;
    }

    render(): VNode {
        return (<div>
            <div id="pageContainer" ref={this.containerRef} class="glow"></div>
            <input class="keyboard" ref={this.keyboardRef}></input>
            <PanelXmlErrorPage bus={this.props.bus}></PanelXmlErrorPage>
            <ErrorPage bus={this.props.bus}></ErrorPage>
        </div>);
    }

    tick(blink: boolean): void {
        if (!TickController.checkRef(this.keyboardRef)) {
            return;
        }


        if (!this.keyBoardInitialized) {
            this.setupKeyboard();
        }

        //The cursor went off, or the page shows no KYBD: keyboard mode is on only where the pilot can see it (#636)
        if (this._isLeftKeyboardActive && !this.canEnterKeyboard('LEFT')) {
            this.resetKeyboard();
        }
        if (this._isRightKeyboardActive && !this.canEnterKeyboard('RIGHT')) {
            this.resetKeyboard();
        }


        this.getCurrentPage().tick(blink);
        this.getCurrentPage().children.walk((el) => el.tick(blink));
        this.shiftScreen();
    }

    /**
     * A failed EEPROM leaves the CRT uncentered (#459, EepromCalibration), so every page of the unit, the FLR pages
     * included, is off center. The simulator's error pages are not the unit's screen and stay centered
     */
    private shiftScreen(): void {
        if (this.eepromCalibration === undefined) {
            return;
        }
        const x = this.eepromCalibration.screenShiftXPx();
        const y = this.eepromCalibration.screenShiftYPx();
        if (x === this.screenShiftX && y === this.screenShiftY) {
            return;
        }
        this.screenShiftX = x;
        this.screenShiftY = y;
        this.containerRef.instance.style.transform = x === 0 && y === 0 ? "" : `translate(${x}px, ${y}px)`;
    }

    public setCurrentPage<T extends ComponentProps>(type: DisplayComponentFactory<T>, props: T) {
        //todo this is too fast, we must move the rerendering to the next tick!
        this.currentPage?.destroy();

        const page = FSComponent.buildComponent(type, props);
        this.currentPage = page?.instance as unknown as DisplayComponent<PageProps> & Page;

        this.rerenderCurrentPage();
    }

    onInteractionEvent(evt: string): void {
        this.currentPage!.onInteractionEvent(evt);
    }

    public getCurrentPage(): (DisplayComponent<PageProps> & Page) {
        return this.currentPage!;
    }

    public rerenderCurrentPage() {
        this.containerRef.instance.innerHTML = "";

        FSComponent.render(this.currentPage!.render()!, this.containerRef.instance);
    }

    override destroy() {
        console.log("destroy PageContainer");
        if (this._isLeftKeyboardActive || this._isRightKeyboardActive) { //Very important that we clean up, otherwise the user cannot click anything
            this.resetKeyboard();
        }
        super.destroy();
    }

    public resetKeyboard() {
        this.keyboardRef.instance.blur();
    }

    /**
     * #83: the H event of a side. Leaves keyboard mode when that side is in it, and otherwise enters it under the rules
     * of the left click on the CRSR field
     */
    public toggleKeyboard(side: KeyboardSide) {
        if (this.isKeyboardActive(side)) {
            this.resetKeyboard();
        } else if (this.canEnterKeyboard(side)) {
            this.enterKeyboard(side);
        }
    }

    private isKeyboardActive(side: KeyboardSide): boolean {
        return side === 'LEFT' ? this._isLeftKeyboardActive : this._isRightKeyboardActive;
    }

    private canEnterKeyboard(side: KeyboardSide): boolean {
        const cursorActive = side === 'LEFT' ? this.currentPage!.isLeftCursorActive() : this.currentPage!.isRightCursorActive();
        return cursorActive && this.currentPage!.hasStatusline();
    }

    private enterKeyboard(side: KeyboardSide) {
        this.keyboardRef.instance.value = "";

        if (this.isKeyboardActive(side === 'LEFT' ? 'RIGHT' : 'LEFT')) {
            this.resetKeyboard();
        }

        if (side === 'LEFT') {
            this._isLeftKeyboardActive = true;
        } else {
            this._isRightKeyboardActive = true;
        }
        this.keyboardRef.instance.focus(); //A click focuses the input itself, the H event does not (#83)
        Coherent.trigger('FOCUS_INPUT_FIELD', this.keyboardId, '', '', '', false);
        Coherent.on('mousePressOutsideView', () => {
            console.log('mousePressOutsideView');
            this.resetKeyboard();
        });
    }

    private setupKeyboard() {
        /**
         * The keyboard works like this:
         * We have one huge unvisible input element on top of the screen.
         * We capture all mouse clicks, if it is a left click and at the region of the CRSR fields, we enter
         * keyboard mode by focusing the input element
         * We capture all keys and send them via the event bus
         * Left clicks do nothing, because repeated enter keys trigger a left click
         * Right click causes a blur. We check every tick if the cursor for the keyboard is still active and the page has a
         * status line to show KYBD, if not it will trigger a blur.
         * All blurs exit keyboard mode.
         */

        console.log("Setting up keyboards");

        this.keyBoardInitialized = true;

        this.keyboardRef.instance.onkeydown = (event) => {
            //console.log(event);
            if (!this._isLeftKeyboardActive && !this._isRightKeyboardActive) {
                return;
            }
            const side = this._isLeftKeyboardActive ? 'LEFT' : 'RIGHT';
            this.keyboardPublisher.pub("keyboardevent", {side: side, keyCode: event.keyCode});
            event.preventDefault();
        };
        // noinspection JSDeprecatedSymbols
        this.keyboardRef.instance.onkeypress = (event) => {
            //console.log(event);
            if (!this._isLeftKeyboardActive && !this._isRightKeyboardActive) {
                return;
            }
            if (event.keyCode == KEY_ENTER) { //Enter somehow does not trigger onkeydown
                const side = this._isLeftKeyboardActive ? 'LEFT' : 'RIGHT';
                this.keyboardPublisher.pub("keyboardevent", {side: side, keyCode: event.keyCode});
                event.preventDefault();
                this.keyboardRef.instance.value = "";
            } else if (event.keyCode == KEY_ESCAPE) { //Escape somehow does not trigger onkeydown
                event.preventDefault();
                setTimeout(() => {
                    //The sim will display the pause menu when pressing escape without the timeout
                    this.resetKeyboard();
                    this.keyboardRef.instance.value = "";
                }, 100);
            }
        };
        this.keyboardRef.instance.onblur = (event) => {
            console.log(event);
            this._isLeftKeyboardActive = false;
            this._isRightKeyboardActive = false;

            Coherent.trigger('UNFOCUS_INPUT_FIELD', '');
            Coherent.off('mousePressOutsideView');
        };
        this.keyboardRef.instance.onmousedown = (event) => {
            console.log(event);
            if (event.button == 0) { //Left Click
                if (this.canEnterKeyboard('LEFT') && !this._isLeftKeyboardActive && this.isWithinX(event.screenX, 1, 5) && this.isWithinY(event.screenY, 6)) {
                    this.enterKeyboard('LEFT');
                }

                if (this.canEnterKeyboard('RIGHT') && !this._isRightKeyboardActive && this.isWithinX(event.screenX, 18, 22) && this.isWithinY(event.screenY, 6)) {
                    this.enterKeyboard('RIGHT');
                }
            } else if (event.button == 2) {  //Right click
                if ((this._isLeftKeyboardActive || this._isRightKeyboardActive)) {
                    this.resetKeyboard();
                }
            }

        };
    }

    private isWithinX(screenX: number, charLeft: number, charRight: number) {
        return screenX >= (MARGIN_X + charLeft * CHAR_WIDTH) * ZOOM_FACTOR && screenX <= (MARGIN_X + (charRight) * CHAR_WIDTH) * ZOOM_FACTOR;
    }

    private isWithinY(screenY: number, row: number) {
        return screenY >= (MARGIN_Y + row * CHAR_HEIGHT) * ZOOM_FACTOR && screenY <= (MARGIN_Y + (row + 1) * CHAR_HEIGHT) * ZOOM_FACTOR;
    }

    /**
     * Generates a unique id.
     * @returns A unique ID string.
     */
    private genGuid(): string {
        return 'INPT-xxxyxxyy'.replace(/[xy]/g, c => {
            const r = Math.random() * 16 | 0,
                v = c == 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
    }
}