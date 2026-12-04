import {afterEach, describe, expect, it, vi} from 'vitest';
import {EventBus} from '@microsoft/msfs-sdk';
import {ErrorEvent, reportErrors} from '../../src/ErrorEvent';

afterEach(() => {
    vi.restoreAllMocks();
});

/** A bus and the errors published on it */
function errorBus(): { bus: EventBus, errors: Error[] } {
    const bus = new EventBus();
    const errors: Error[] = [];
    bus.getSubscriber<ErrorEvent>().on('error').handle(e => errors.push(e));
    return {bus, errors};
}

/** Lets the handlers of settled promises run */
function settle(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, 0));
}

describe('reportErrors', () => {
    it('logs an Error of a rejected promise and publishes it', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {bus, errors} = errorBus();
        const failure = new Error('ENT failed');
        reportErrors(Promise.reject(failure), bus);
        await settle();
        expect(errors).toEqual([failure]);
        expect(consoleError.mock.calls).toEqual([[failure]]);
    });

    it('logs a rejection that is not an Error, publishes nothing and does not throw', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {bus, errors} = errorBus();
        expect(() => reportErrors(Promise.reject('a string'), bus)).not.toThrow();
        await settle();
        expect(errors).toEqual([]);
        expect(consoleError.mock.calls).toEqual([['a string']]);
    });

    it('publishes nothing and logs nothing for a resolved promise', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {bus, errors} = errorBus();
        reportErrors(Promise.resolve('done'), bus);
        await settle();
        expect(errors).toEqual([]);
        expect(consoleError).not.toHaveBeenCalled();
    });
});
