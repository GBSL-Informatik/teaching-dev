import type { TurtleCommand } from '../../protocol';

/** A part of what a person draws. A stream starts with the whole drawing and replaces their previous stream. */
export interface CommandMessage {
    type: 'commands';
    streamId: string;
    /** Counts the messages of a stream from 0, so receivers notice a gap. */
    index: number;
    commands: TurtleCommand[];
    /** False for the first parts of a split frame: screens draw it once its last part arrives. */
    complete: boolean;
}

/** From a person to the open screens. */
export type StreamMessage =
    | CommandMessage
    /** The person no longer shows their drawing. */
    | { type: 'end' };

/** From an open screen to the members of the activity. */
export type ControlMessage =
    /** The screen missed something: send the whole drawing again. */
    | { type: 'resend' }
    /** Removes the drawing of a person, or of everyone, from all screens; they stop showing it. */
    | { type: 'remove'; userId?: string };
