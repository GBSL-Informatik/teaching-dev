import type { TurtleCommand } from '../../protocol';
import type { CommandMessage } from '../streaming/messages';
import Drawing from './Drawing';

/** What another person shows on an open screen, built from the messages of their stream. */
export default class RemoteDrawing extends Drawing {
    readonly userId: string;
    /** The stream being received. The drawing follows it as its run once its first frame is complete. */
    private streamId?: string;
    private nextIndex = 0;
    /** The parts of a split frame received so far. */
    private partialFrame: TurtleCommand[] = [];
    private ended = false;

    constructor(userId: string) {
        super();
        this.userId = userId;
    }

    /** Whether to remove the drawing as soon as the screen may change, unless a new stream starts. */
    get hasEnded(): boolean {
        return this.ended;
    }

    markEnded() {
        this.ended = true;
    }

    /** Returns false if a message is missing: then nothing is drawn until the next stream starts. */
    receive({ streamId, index, commands, complete }: CommandMessage): boolean {
        if (index === 0) {
            this.startStream(streamId);
        }
        // e.g. the rest of a stream that was removed
        if (streamId !== this.streamId) {
            return true;
        }
        if (index !== this.nextIndex) {
            this.stopStream();
            return false;
        }
        this.nextIndex += 1;
        this.partialFrame = this.partialFrame.concat(commands);
        if (complete) {
            this.drawFrame(streamId, this.partialFrame);
            this.partialFrame = [];
        }
        return true;
    }

    /** Keeps what is drawn so far. */
    stopStream() {
        this.interrupt();
        this.streamId = undefined;
        this.partialFrame = [];
    }

    /** The previous drawing stays until the new one is complete, or it would flicker. */
    private startStream(streamId: string) {
        this.streamId = streamId;
        this.nextIndex = 0;
        this.partialFrame = [];
        this.ended = false;
    }

    private drawFrame(streamId: string, commands: TurtleCommand[]) {
        if (!this.isFollowing(streamId)) {
            this.start(streamId);
        }
        this.draw(streamId, commands);
    }
}
