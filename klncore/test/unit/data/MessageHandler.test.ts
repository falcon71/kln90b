import {describe, expect, it} from 'vitest';
import {Message, MessageHandler, OneTimeMessage} from '../../../src/data/MessageHandler';

/** A persistent message whose condition the test switches */
class Condition implements Message {
    public seen = false;
    public valid = false;
    public powerOffCalls = 0;
    public readonly message: string[];

    constructor(text: string) {
        this.message = [text];
    }

    public isConditionValid(): boolean {
        return this.valid;
    }

    public onPowerOff(): void {
        this.powerOffCalls++;
    }
}

function texts(handler: MessageHandler): string[] {
    return handler.getMessages().map(m => m.message.join(' '));
}

// These tests are characterizations of the handler as the KLN 90B runs it; the KLN 89 uses it unchanged.
describe('MessageHandler (core)', () => {
    it('lists a one-time message unread after addMessage', () => {
        const handler = new MessageHandler();
        handler.addMessage(new OneTimeMessage(['A']));

        expect(texts(handler)).toEqual(['A']);
        expect(handler.hasMessages()).toBe(true);
        expect(handler.hasUnreadMessages()).toBe(true);
    });

    it('keeps a read one-time message until the next tick, which drops it', () => {
        const handler = new MessageHandler();
        const message = new OneTimeMessage(['A']);
        handler.addMessage(message);
        message.seen = true;

        expect(texts(handler)).toEqual(['A']);
        expect(handler.hasUnreadMessages()).toBe(false);

        handler.tick();

        expect(handler.hasMessages()).toBe(false);
        expect(handler.hasUnreadMessages()).toBe(false);
    });

    it('lists a persistent message once while its condition holds, however often it ticks', () => {
        const handler = new MessageHandler();
        const message = new Condition('P');
        handler.persistentMessages.push(message);

        handler.tick();
        expect(texts(handler)).toEqual([]);

        message.valid = true;
        handler.tick();
        handler.tick();

        expect(texts(handler)).toEqual(['P']);
    });

    it('resets seen of a read persistent message when its condition lapses', () => {
        const handler = new MessageHandler();
        const message = new Condition('P');
        message.valid = true;
        handler.persistentMessages.push(message);
        handler.tick();
        message.seen = true;

        handler.tick();
        expect(message.seen).toBe(true);

        message.valid = false;
        handler.tick();

        expect(message.seen).toBe(false);
        expect(handler.hasMessages()).toBe(false);
    });

    it('clear empties the list, calls onPowerOff of every persistent message and keeps seen (#351)', () => {
        const handler = new MessageHandler();
        const a = new Condition('A');
        const b = new Condition('B');
        a.valid = true;
        b.valid = true;
        handler.persistentMessages.push(a, b);
        handler.addMessage(new OneTimeMessage(['O']));
        handler.tick();
        a.seen = true;

        handler.clear();

        expect(handler.hasMessages()).toBe(false);
        expect(a.powerOffCalls).toBe(1);
        expect(b.powerOffCalls).toBe(1);
        expect(a.seen).toBe(true);
        expect(b.seen).toBe(false);
    });

    it('removeMessage takes one message out at once, without a tick', () => {
        const handler = new MessageHandler();
        const a = new OneTimeMessage(['A']);
        const b = new OneTimeMessage(['B']);
        handler.addMessage(a);
        handler.addMessage(b);

        handler.removeMessage(a);

        expect(texts(handler)).toEqual(['B']);
    });
});
