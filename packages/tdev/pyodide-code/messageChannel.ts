import type { Message } from './messages';

/**
 * The messages of an execution from the worker to the page travel through one MessagePort, so they
 * arrive in order. Comlink is used only for calls from the page to the worker: each Comlink call
 * waits for a reply, which synchronous Python code never receives, so frequent output piled up.
 */

/** A message from the worker; with a `requestId`, the page replies once it has handled it. */
interface ChannelMessage {
    message?: Message;
    requestId?: number;
}

interface ChannelReply {
    requestId: number;
    error?: string;
}

interface PendingRequest {
    resolve: () => void;
    reject: (error: Error) => void;
}

/** The worker's end of the channel. */
export class PageChannel {
    private readonly port: MessagePort;
    private readonly requests = new Map<number, PendingRequest>();
    private nextRequestId = 0;

    constructor(port: MessagePort) {
        this.port = port;
        // Assigning onmessage also starts the port.
        this.port.onmessage = ({ data }: MessageEvent<ChannelReply>) => this.handleReply(data);
    }

    /** Sends a message without waiting for the page. */
    post(message: Message) {
        this.postToPage({ message });
    }

    /** Sends a message and resolves once the page has handled it; rejects if its handler failed. */
    sendAndWait(message: Message): Promise<void> {
        return this.request(message);
    }

    /**
     * Resolves once the page has handled all earlier messages.
     * Rejects with the first failure of a message sent by post().
     */
    drain(): Promise<void> {
        return this.request();
    }

    close() {
        this.port.close();
        for (const { reject } of this.requests.values()) {
            reject(new Error('The message channel to the page was closed.'));
        }
        this.requests.clear();
    }

    private request(message?: Message): Promise<void> {
        const requestId = this.nextRequestId++;
        return new Promise((resolve, reject) => {
            this.requests.set(requestId, { resolve, reject });
            this.postToPage({ message, requestId });
        });
    }

    private postToPage(message: ChannelMessage) {
        this.port.postMessage(message);
    }

    private handleReply({ requestId, error }: ChannelReply) {
        const request = this.requests.get(requestId);
        if (!request) {
            return;
        }
        this.requests.delete(requestId);
        if (error === undefined) {
            request.resolve();
        } else {
            request.reject(new Error(error));
        }
    }
}

/**
 * The page's end of the channel: passes each message to `handle` and replies to requests.
 * Returns a function that closes the port.
 */
export const receiveWorkerMessages = (port: MessagePort, handle: (message: Message) => void) => {
    let postFailure: string | undefined;

    port.onmessage = ({ data: { message, requestId } }: MessageEvent<ChannelMessage>) => {
        if (requestId === undefined) {
            const error = message && handleSafely(handle, message);
            postFailure ??= error;
            return;
        }
        // A request without a message is drain(): it reports the failures of posted messages.
        const error = message ? handleSafely(handle, message) : postFailure;
        const reply: ChannelReply = { requestId, error };
        port.postMessage(reply);
    };

    return () => port.close();
};

const handleSafely = (handle: (message: Message) => void, message: Message): string | undefined => {
    try {
        handle(message);
        return undefined;
    } catch (error: unknown) {
        return error instanceof Error ? error.message : String(error);
    }
};
