import {CalcTickable} from "@klncore/TickController";

export interface Message {
    seen: boolean;
    readonly message: string[];
    isConditionValid: () => boolean;
    /**
     * Called by MessageHandler.clear when the unit is switched off, for a persistent message that keeps state of the
     * power-on in which it was posted
     */
    onPowerOff?: () => void;
}

/**
 * This message will be shown once to the pilot and removes once seen
 */
export class OneTimeMessage implements Message {

    public seen: boolean = false;

    constructor(public readonly message: string[]) {
    }

    /** The KLN 89's status column calls this in every display tick, so a condition must be pure and cheap. */
    public isConditionValid(): boolean {
        return !this.seen;
    }
}

export class MessageHandler implements CalcTickable {

    //A lot of messages depent on state. All those messages are kept here
    public persistentMessages: Message[] = [];
    //The messages, that are currently presented to the user
    private activeMessages: Message[] = [];

    public hasMessages(): boolean {
        return this.activeMessages.length > 0;
    }

    public getMessages(): Message[] {
        return this.activeMessages;
    }

    public hasUnreadMessages(): boolean {
        return this.activeMessages.filter(m => !m.seen).length > 0;
    }

    public addMessage(message: Message): void {
        this.activeMessages.push(message);
    }

    /**
     * Removes a message at once. The 1 Hz tick would drop an ended one only at its next run, which would leave the MSG
     * light on for up to a second after the status line cleared it
     */
    public removeMessage(message: Message): void {
        this.activeMessages = this.activeMessages.filter(m => m !== message);
    }

    /**
     * A message describes the power-on in which it was posted, so the unit loses them all when it is switched off.
     * The persistent messages come back at the next tick when their condition holds. A read one comes back read: its
     * seen flag is kept (the maintainer's ruling, #351). One whose condition has lapsed by the first tick after the
     * power-on has its seen flag reset by tick, as at any other time.
     */
    public clear(): void {
        this.activeMessages = [];
        for (const message of this.persistentMessages) {
            message.onPowerOff?.();
        }
    }

    public tick() {
        this.activeMessages = this.activeMessages.filter(m => m.isConditionValid());
        for (const message of this.persistentMessages) {
            const isValid = message.isConditionValid();
            if (isValid) {
                if (!this.activeMessages.includes(message)) {
                    this.activeMessages.push(message);
                }
            } else {
                message.seen = false;
            }
        }
    }
}
