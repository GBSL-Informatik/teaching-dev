import type { LiveSendResult } from '@tdev-api/IoEventTypes';
import { action, observable } from 'mobx';
import { v4 as uuidv4 } from 'uuid';
import type { TurtleCommand, TurtleFrame } from '../../protocol';
import Recording from '../models/Recording';
import { dropErased, erasesDrawings } from './dropErased';
import type LiveChannel from './LiveChannel';
import type { CommandMessage } from './messages';

/** Positions to a hundredth of a pixel make the messages much smaller. */
const PRECISION = 100;
/** Stays below the limits of the API: they also apply to the control messages, and to the envelope of a message. */
const LIMIT_MARGIN = 0.8;
/** Programs that draw much faster than the messages are sent, e.g. an endless loop with speed(0). */
const MAX_PENDING = 50_000;

/** Why showing ended without the person ending it. */
export type EndReason = 'removed' | 'rejected' | 'too-much';

/** The commands of a TurtleFrame, rounded, and their size in a message, in bytes. */
interface Frame {
    commands: TurtleCommand[];
    size: number;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const roundNumbers = <T>(value: T): T => {
    if (typeof value === 'number') {
        return (Math.round(value * PRECISION) / PRECISION) as T;
    }
    if (Array.isArray(value)) {
        return value.map(roundNumbers) as T;
    }
    if (typeof value === 'object' && value !== null) {
        return Object.fromEntries(
            Object.entries(value).map(([key, field]) => [key, roundNumbers(field)])
        ) as T;
    }
    return value;
};

const textEncoder = new TextEncoder();

const sizeOf = (commands: TurtleCommand[]): number => textEncoder.encode(JSON.stringify(commands)).length;

const toFrame = (commands: TurtleCommand[]): Frame => {
    const rounded = roundNumbers(commands);
    return { commands: rounded, size: sizeOf(rounded) };
};

/**
 * Shows what the own program draws on the open screens, one message at a time. Every stream starts with the
 * whole drawing. Without an open screen, showing pauses until `resync` starts the next stream.
 */
export default class StreamSender {
    private readonly channel: LiveChannel;
    /** Also kept while nothing is shown, so a drawing can be shown later. */
    readonly recording = new Recording();
    private pending: Frame[] = [];
    /** Whether the first pending frame is the rest of a split frame. */
    private isSplitting = false;
    /** The stream being sent, unset while paused. */
    private streamId?: string;
    private nextIndex = 0;
    private isSending = false;
    /** Whether the screens may still show the drawing, because the connection was lost when showing ended. */
    private hasMissedEnd = false;
    /** Whether the person wants to show their programs, until they or a problem end it. */
    @observable accessor isShowing = false;
    @observable accessor endReason: EndReason | undefined = undefined;

    constructor(channel: LiveChannel) {
        this.channel = channel;
    }

    @action
    show() {
        this.isShowing = true;
        this.endReason = undefined;
        this.hasMissedEnd = false;
        this.resync();
    }

    /** Also removes the drawing from the screens. */
    @action
    end(reason?: EndReason) {
        if (!this.isShowing) {
            return;
        }
        const isStreaming = !!this.streamId;
        this.pause();
        this.isShowing = false;
        this.endReason = reason;
        if (isStreaming || !this.channel.isJoined) {
            void this.sendEnd();
        }
    }

    /** Call after a reconnect. */
    sendMissedEnd() {
        if (this.hasMissedEnd && !this.isShowing) {
            void this.sendEnd();
        }
    }

    /** Sends nothing more until the next `resync`. */
    pause() {
        this.streamId = undefined;
        this.pending = [];
        this.isSplitting = false;
    }

    /** Sends the whole drawing again, in a new stream that replaces the previous one. */
    resync() {
        if (!this.isShowing || this.channel.otherScreens === 0) {
            return;
        }
        if (this.recording.isTooLarge) {
            this.end('too-much');
            return;
        }
        this.startStream();
        const { picture } = this.recording;
        if (picture.length > 0) {
            this.pending.push(toFrame(picture));
            void this.sendPending();
        }
    }

    /** Takes a frame of the running program, and sends it if it is shown. */
    handleFrame(frame: TurtleFrame) {
        this.recording.add(frame);
        if (!this.isShowing) {
            return;
        }
        if (this.recording.isTooLarge) {
            this.end('too-much');
            return;
        }
        if (this.streamId) {
            this.sendFrame(frame);
        }
    }

    private async sendEnd() {
        this.hasMissedEnd = false;
        const { ok } = await this.channel.send({ to: 'screens', data: { type: 'end' } });
        this.hasMissedEnd = !ok;
    }

    private sendFrame(frame: TurtleFrame) {
        if (frame.restart) {
            this.startStream();
        }
        this.enqueue(frame.commands);
        if (this.pendingCommands > MAX_PENDING) {
            this.end('too-much');
            return;
        }
        void this.sendPending();
    }

    private startStream() {
        this.pause();
        this.streamId = uuidv4();
        this.nextIndex = 0;
    }

    private get pendingCommands(): number {
        return this.pending.reduce((count, frame) => count + frame.commands.length, 0);
    }

    /** Frames that erase drawings are merged with the waiting ones, so the screens do not fall behind. */
    private enqueue(commands: TurtleCommand[]) {
        if (!erasesDrawings(commands)) {
            this.pending.push(toFrame(commands));
            return;
        }
        // The rest of a split frame is sent as it is, or new frames could keep it from being drawn.
        const firstMergeable = this.isSplitting ? 1 : 0;
        const waiting = this.pending.slice(firstMergeable).flatMap((frame) => frame.commands);
        const merged = toFrame(dropErased(waiting.concat(commands)));
        this.pending = [...this.pending.slice(0, firstMergeable), merged];
    }

    private async sendPending() {
        if (this.isSending) {
            return;
        }
        this.isSending = true;
        while (this.pending.length > 0 && this.channel.limits) {
            const { messagesPerSecond, maxMessageBytes } = this.channel.limits;
            const message = this.takeMessage(maxMessageBytes * LIMIT_MARGIN);
            if (!message) {
                this.end('too-much');
                break;
            }
            const interval = 1000 / (messagesPerSecond * LIMIT_MARGIN);
            const [result] = await Promise.all([
                this.channel.send({ to: 'screens', data: message }),
                delay(interval)
            ]);
            if (message.runId === this.streamId) {
                this.handleResult(result);
            }
        }
        this.isSending = false;
    }

    /** Returns undefined if the next command is too large to be sent. */
    private takeMessage(maxSize: number): CommandMessage | undefined {
        let commands: TurtleCommand[] = [];
        let size = 0;
        while (this.pending.length > 0) {
            const frame = this.pending[0];
            if (size + frame.size > maxSize) {
                // Only a frame that starts a message is split, so that the screens draw the others whole.
                return commands.length > 0
                    ? this.commandMessage(commands, true)
                    : this.takeFirstPart(frame, maxSize);
            }
            commands = commands.concat(frame.commands);
            size += frame.size;
            this.pending.shift();
            this.isSplitting = false;
        }
        return this.commandMessage(commands, true);
    }

    /** Takes as many commands of a frame as fit into a message; undefined if the first one does not. */
    private takeFirstPart(frame: Frame, maxSize: number): CommandMessage | undefined {
        let count = 0;
        let size = 0;
        for (const command of frame.commands) {
            // without one of the brackets: in the list, a command only adds a comma
            const commandSize = sizeOf([command]) - 1;
            if (size + commandSize > maxSize) {
                break;
            }
            count += 1;
            size += commandSize;
        }
        if (count === 0) {
            return;
        }
        this.pending[0] = { commands: frame.commands.slice(count), size: frame.size - size };
        this.isSplitting = true;
        return this.commandMessage(frame.commands.slice(0, count), false);
    }

    private commandMessage(commands: TurtleCommand[], complete: boolean): CommandMessage {
        return { type: 'commands', runId: this.streamId!, index: this.nextIndex++, commands, complete };
    }

    private handleResult({ ok, receivers }: LiveSendResult) {
        if (!ok) {
            // Sending again could be rejected again, endlessly.
            this.end('rejected');
            return;
        }
        if (receivers === 0) {
            this.pause();
        }
    }
}
