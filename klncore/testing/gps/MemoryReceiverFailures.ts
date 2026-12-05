import {EventBus} from '@microsoft/msfs-sdk';
import {ReceiverFailureChangedEvents, ReceiverFailureKey, ReceiverFailureSource} from '../../src/gps/failures/ReceiverFailureSource';

/**
 * A failure source for tests: the stored text per key, as the KLN 90B's failure settings hold it. A key is active while
 * its text is not "". It imports nothing of a unit but the source's types, so that a second unit can use it.
 * `isEffective` equals `isActive` because every receiver failure is always eligible in the KLN 90B's catalog.
 */
export class MemoryReceiverFailures implements ReceiverFailureSource {
    private readonly texts = new Map<ReceiverFailureKey, string>();

    constructor(private readonly bus: EventBus) {
    }

    /** Starts a failure with the given stored values and publishes failureChanged, unsynced. Does nothing while it is active */
    public fail(key: ReceiverFailureKey, values: Record<string, number> = {}): void {
        if (this.isActive(key)) {
            return;
        }
        this.texts.set(key, JSON.stringify(values));
        this.publish(key, true);
    }

    public repair(key: ReceiverFailureKey): void {
        if (!this.isActive(key)) {
            return;
        }
        this.texts.set(key, "");
        this.publish(key, false);
    }

    /** The raw stored text, "" for a failure that is not active; for tests that store hand-written text */
    public text(key: ReceiverFailureKey): string {
        return this.texts.get(key) ?? "";
    }

    /** Stores text as it is and publishes nothing, as writing the setting does */
    public setText(key: ReceiverFailureKey, text: string): void {
        this.texts.set(key, text);
    }

    /** For tests that assert activity; not part of ReceiverFailureSource */
    public isActive(key: ReceiverFailureKey): boolean {
        return this.text(key) !== "";
    }

    public isEffective(key: ReceiverFailureKey): boolean {
        return this.isActive(key);
    }

    public values(key: ReceiverFailureKey): Record<string, number> {
        const text = this.text(key);
        if (text === "") {
            return {};
        }
        try {
            const parsed: unknown = JSON.parse(text);
            if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
                return parsed as Record<string, number>;
            }
        } catch (e) {
            //Falls through to {}
        }
        return {};
    }

    public setValues(key: ReceiverFailureKey, values: Record<string, number>): void {
        if (!this.isActive(key)) {
            return;
        }
        this.texts.set(key, JSON.stringify(values));
    }

    private publish(key: ReceiverFailureKey, active: boolean): void {
        this.bus.getPublisher<ReceiverFailureChangedEvents>().pub("failureChanged", {key, active}, false, false);
    }
}
