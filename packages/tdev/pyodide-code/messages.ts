import type { EventSubscriptionMessage } from './events';
import type { ExtensionMessage } from './extensions';

export interface LogMessage {
    id: string;
    timeStamp: number;
    type: 'log';
    message: string;
}
export interface ErrorMessage {
    id: string;
    timeStamp: number;
    type: 'error';
    message: string;
}

export interface ClearMessage {
    id: string;
    timeStamp: number;
    type: 'clear';
}

export interface ExecutionStartedMessage {
    type: 'execution-started';
    id: string;
    executionId: number;
}

export type Message =
    | LogMessage
    | ErrorMessage
    | ClearMessage
    | ExtensionMessage
    | EventSubscriptionMessage
    | ExecutionStartedMessage;

/** How worker code reaches the page, see messageChannel.ts. */
export interface Context {
    /** Sends a message without waiting for the page, e.g. output while synchronous Python code runs. */
    postMessage: (message: Message) => void;
    /** Sends a message and resolves once the page has handled it and every message before it. */
    sendMessageAndWait: (message: Message) => Promise<void>;
    getTime: () => number;
}
