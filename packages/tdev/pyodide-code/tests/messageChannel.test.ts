import { afterEach, describe, expect, it } from 'vitest';
import { PageChannel, receiveWorkerMessages } from '../messageChannel';
import type { LogMessage, Message } from '../messages';

const log = (message: string): LogMessage => ({ type: 'log', message, id: 'editor', timeStamp: 0 });

const closers: (() => void)[] = [];

const connect = (handle: (message: Message) => void) => {
    const { port1, port2 } = new MessageChannel();
    const channel = new PageChannel(port1);
    const stopReceiving = receiveWorkerMessages(port2, handle);
    closers.push(() => channel.close(), stopReceiving);
    return channel;
};

afterEach(() => {
    closers.splice(0).forEach((close) => close());
});

describe('Pyodide message channel', () => {
    it('delivers posted and awaited messages in the order they were sent', async () => {
        const handled: string[] = [];
        const channel = connect((message) => handled.push((message as LogMessage).message));
        channel.post(log('first'));
        channel.post(log('second'));
        await channel.sendAndWait(log('third'));
        expect(handled).toEqual(['first', 'second', 'third']);
    });

    it('rejects an awaited message whose handler fails', async () => {
        const channel = connect(() => {
            throw new Error('handler failed');
        });
        await expect(channel.sendAndWait(log('frame'))).rejects.toThrow('handler failed');
    });

    it('drains after earlier posts and reports the first failure of a posted message', async () => {
        const handled: string[] = [];
        const channel = connect((message) => {
            const text = (message as LogMessage).message;
            handled.push(text);
            if (text !== 'ok') {
                throw new Error(`${text} failed`);
            }
        });
        channel.post(log('ok'));
        channel.post(log('first'));
        channel.post(log('second'));
        await expect(channel.drain()).rejects.toThrow('first failed');
        expect(handled).toEqual(['ok', 'first', 'second']);
    });

    it('drains without error when all posted messages were handled', async () => {
        const channel = connect(() => {});
        channel.post(log('frame'));
        await expect(channel.drain()).resolves.toBeUndefined();
    });

    it('rejects pending requests when the channel is closed', async () => {
        const { port1 } = new MessageChannel();
        const channel = new PageChannel(port1);
        const pending = channel.sendAndWait(log('never answered'));
        channel.close();
        await expect(pending).rejects.toThrow('was closed');
    });
});
