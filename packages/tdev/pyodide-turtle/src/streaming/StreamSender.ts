import type { LiveSendResult } from '@tdev-api/IoEventTypes';
import { action, observable } from 'mobx';
import { v4 as uuidv4 } from 'uuid';
import type { TurtleFrame } from '../../protocol';
import Recording from '../models/Recording';
import FrameQueue, { type MessagePart } from './FrameQueue';
import type LiveChannel from './LiveChannel';
import type { CommandMessage } from './messages';

/** Stays below the limits of the API: they also apply to the control messages, and to the envelope of a message. */
const LIMIT_MARGIN = 0.8;
/** Programs that draw much faster than the messages are sent, e.g. an endless loop with speed(0). */
const MAX_PENDING = 50_000;

/** Why showing ended without the person ending it. */
export type EndReason = 'removed' | 'rejected' | 'too-much';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Shows what the own program draws on the open screens, one message at a time. Every stream starts with the
 * whole drawing. Without an open screen, showing pauses until `resync` starts the next stream.
 */
export default class StreamSender {
    private readonly channel: LiveChannel;
    /** Also kept while nothing is shown, so a drawing can be shown later. */
    readonly recording = new Recording();
    private readonly queue = new FrameQueue();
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
        this.queue.clear();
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
            this.queue.push(picture);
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
        const { ok } = await this.channel.send({ to: 'hosts', data: { type: 'end' } });
        this.hasMissedEnd = !ok;
    }

    private sendFrame(frame: TurtleFrame) {
        if (frame.restart) {
            this.startStream();
        }
        this.queue.push(frame.commands);
        if (this.queue.commandCount > MAX_PENDING) {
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

    private async sendPending() {
        if (this.isSending) {
            return;
        }
        this.isSending = true;
        while (!this.queue.isEmpty && this.channel.limits) {
            const { messagesPerSecond, maxMessageBytes } = this.channel.limits;
            const part = this.queue.take(maxMessageBytes * LIMIT_MARGIN);
            if (!part) {
                this.end('too-much');
                break;
            }
            const message = this.commandMessage(part);
            const interval = 1000 / (messagesPerSecond * LIMIT_MARGIN);
            const [result] = await Promise.all([
                this.channel.send({ to: 'hosts', data: message }),
                delay(interval)
            ]);
            if (message.streamId === this.streamId) {
                this.handleResult(result);
            }
        }
        this.isSending = false;
    }

    private commandMessage({ commands, complete }: MessagePart): CommandMessage {
        return { type: 'commands', streamId: this.streamId!, index: this.nextIndex++, commands, complete };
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
