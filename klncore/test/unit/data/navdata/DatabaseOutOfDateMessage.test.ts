import {describe, expect, it} from 'vitest';
import {DatabaseOutOfDateMessage} from '../../../../src/data/navdata/DatabaseOutOfDateMessage';
import {Database} from '../../../../src/data/navdata/Database';

// KLN 90B B-2 and 3-16, KLN 89 B-2: posted when the data base becomes out of date while the unit is on (#175)
function setup() {
    const state = {current: true};
    const db = {isAiracCurrent: () => state.current} as unknown as Database;
    const message = new DatabaseOutOfDateMessage(['DB'], () => db);
    return {state, message};
}

describe('DatabaseOutOfDateMessage', () => {
    it('takes the message text first, as the unit gives it', () => {
        expect(setup().message.message).toEqual(['DB']);
    });

    it('is posted at the tick the data base becomes out of date and stays until it is read', () => {
        const {state, message} = setup();
        message.tick();
        expect(message.isConditionValid()).toBe(false);
        state.current = false;
        message.tick();
        message.tick();
        expect(message.isConditionValid()).toBe(true);
        message.seen = true;
        message.tick();
        expect(message.isConditionValid()).toBe(false);
    });

    it('answers from the tick, not from the data base', () => {
        const {state, message} = setup();
        message.tick();
        state.current = false;
        expect(message.isConditionValid()).toBe(false);
    });

    it('is not posted for a data base that was out of date from the start', () => {
        const {state, message} = setup();
        state.current = false;
        message.tick();
        message.tick();
        expect(message.isConditionValid()).toBe(false);
    });

    it('is cleared by the power-off', () => {
        const {state, message} = setup();
        message.tick();
        state.current = false;
        message.tick();
        expect(message.isConditionValid()).toBe(true); // Precondition: posted
        message.onPowerOff();
        expect(message.isConditionValid()).toBe(false);
    });

    it('posts nothing for a data base that expired while the unit was off', () => {
        const {state, message} = setup();
        message.tick();
        message.onPowerOff();
        state.current = false;
        message.tick();
        expect(message.isConditionValid()).toBe(false);
    });

    it('is posted again when the data base becomes out of date again after the read', () => {
        const {state, message} = setup();
        message.tick();
        state.current = false;
        message.tick();
        message.seen = true;
        message.tick();
        state.current = true;
        message.tick();
        state.current = false;
        message.seen = false;
        message.tick();
        expect(message.isConditionValid()).toBe(true);
    });

    it('checks nothing until the data base is built', () => {
        const message = new DatabaseOutOfDateMessage(['DB'], () => null);
        message.tick();
        expect(message.isConditionValid()).toBe(false);
    });
});
