import { describe, expect, it } from 'vitest';
import type { TurtleCommand } from '../../../protocol';
import { parseControlMessage, parseStreamMessage } from '../parseMessage';

const commandsMessage = (commands: unknown[]) => ({
    type: 'commands',
    streamId: 'stream',
    index: 0,
    commands,
    complete: true
});

const MOVE: TurtleCommand = { type: 'move', turtle: 0, x: 10, y: 20, duration: 100 };

describe('parseStreamMessage', () => {
    it('accepts a message with valid commands', () => {
        const message = commandsMessage([MOVE, { type: 'clear', turtle: 0 }]);
        expect(parseStreamMessage(message)).toEqual(message);
    });

    it('accepts the end of a stream', () => {
        expect(parseStreamMessage({ type: 'end' })).toEqual({ type: 'end' });
    });

    it.each([
        ['not an object', 'commands'],
        ['null', null],
        ['an unknown type', { type: 'wipe' }],
        ['a type inherited from Object', { type: 'toString' }],
        ['a message without streamId', { ...commandsMessage([MOVE]), streamId: undefined }],
        ['commands that are not a list', { ...commandsMessage([]), commands: MOVE }]
    ])('rejects %s', (_, data) => {
        expect(parseStreamMessage(data)).toBeUndefined();
    });

    it.each([
        ['an unknown command', { type: 'eval', code: 'alert(1)' }],
        [
            'a dot with a negative size, which breaks the canvas',
            { ...MOVE, type: 'dot', size: -1, color: 'red' }
        ],
        ['a position that is not finite', { ...MOVE, x: Infinity }],
        ['a number given as text', { ...MOVE, x: '10' }],
        [
            'a text with an unknown alignment',
            { ...MOVE, type: 'text', text: 'a', align: 'top', font: 'f', color: 'c' }
        ],
        ['a point with three coordinates', { type: 'fill', fill: 0, points: [[0, 0, 0]], color: 'red' }]
    ])('rejects the whole message with %s', (_, command) => {
        expect(parseStreamMessage(commandsMessage([MOVE, command]))).toBeUndefined();
    });
});

describe('parseControlMessage', () => {
    it('accepts removing everyone and removing one person', () => {
        expect(parseControlMessage({ type: 'remove' })).toEqual({ type: 'remove' });
        expect(parseControlMessage({ type: 'remove', userId: 'u1' })).toEqual({
            type: 'remove',
            userId: 'u1'
        });
    });

    it('rejects a stream message, which is sent to the hosts only', () => {
        expect(parseControlMessage(commandsMessage([MOVE]))).toBeUndefined();
    });

    it('rejects removing a person given by something else than an id', () => {
        expect(parseControlMessage({ type: 'remove', userId: ['u1'] })).toBeUndefined();
    });
});
