import type { TurtleCommand } from '../../protocol';
import type { CommandMessage } from '../streaming/messages';
import Drawing from './Drawing';

/** What another person shows on an open screen, built from the messages of their stream. */
export default class RemoteDrawing extends Drawing {
    readonly userId: string;
    /** The stream being received. `runId` of the drawing follows once its first frame is complete. */
    private streamId?: string;
    private nextIndex = 0;
    /** The parts of a split frame received so far. */
    private partialFrame: TurtleCommand[] = [];
    /** Whether to remove the drawing as soon as the screen may change, unless a new stream starts. */
    hasEnded = false;

    constructor(userId: string) {
        super();
        this.userId = userId;
    }

    /** Returns false if a message is missing: then nothing is drawn until the next stream starts. */
    receive({ runId, index, commands, complete }: CommandMessage): boolean {
        if (index === 0) {
            this.startStream(runId);
        }
        // e.g. the rest of a stream that was removed
        if (runId !== this.streamId) {
            return true;
        }
        if (index !== this.nextIndex) {
            this.stopStream();
            return false;
        }
        this.nextIndex += 1;
        this.partialFrame = this.partialFrame.concat(commands);
        if (complete) {
            this.drawFrame(runId, this.partialFrame);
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
    private startStream(runId: string) {
        this.streamId = runId;
        this.nextIndex = 0;
        this.partialFrame = [];
        this.hasEnded = false;
    }

    private drawFrame(runId: string, commands: TurtleCommand[]) {
        if (!this.isFollowing(runId)) {
            this.start(runId);
        }
        this.draw(runId, commands);
    }
}
