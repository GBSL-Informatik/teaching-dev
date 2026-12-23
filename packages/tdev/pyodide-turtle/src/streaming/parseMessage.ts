import type { TurtleCommand } from '../../protocol';
import type { StreamMessage } from './messages';

type Check = (value: unknown) => boolean;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;
const isNumber: Check = Number.isFinite;
// The canvas throws for a circle with a negative radius.
const isSize: Check = (value) => isNumber(value) && (value as number) >= 0;
const isString: Check = (value) => typeof value === 'string';
const isBoolean: Check = (value) => typeof value === 'boolean';
const isOneOf =
    (...options: string[]): Check =>
    (value) =>
        options.some((option) => option === value);
const isPoint: Check = (value) => Array.isArray(value) && value.length === 2 && value.every(isNumber);
const isPointList: Check = (value) => Array.isArray(value) && value.every(isPoint);
const optional =
    (check: Check): Check =>
    (value) =>
        value === undefined || check(value);
const hasFields =
    (checks: Record<string, Check>): Check =>
    (value) =>
        isRecord(value) && Object.entries(checks).every(([field, check]) => check(value[field]));

const pose = { x: isNumber, y: isNumber, heading: isNumber };
const position = { turtle: isNumber, x: isNumber, y: isNumber };
const shapeStyle = {
    shape: hasFields({
        path: isString,
        center: isPoint,
        fillRule: isOneOf('nonzero', 'evenodd'),
        rotate: isNumber,
        stretch: isPoint
    }),
    fill: isString,
    outline: isString,
    width: isNumber
};

const COMMAND_CHECKS: Record<TurtleCommand['type'], Check> = {
    reset: hasFields({}),
    screen: hasFields({ width: isNumber, height: isNumber, background: isString, title: isString }),
    focus: hasFields({}),
    sprite: hasFields({ turtle: isNumber, visible: isBoolean, ...shapeStyle }),
    move: hasFields({
        ...position,
        duration: isNumber,
        line: optional(hasFields({ color: isString, width: isNumber }))
    }),
    turn: hasFields({ turtle: isNumber, heading: isNumber, delta: isNumber, duration: isNumber }),
    beginFill: hasFields({ turtle: isNumber, fill: isNumber }),
    fill: hasFields({ fill: isNumber, points: isPointList, color: isString }),
    dot: hasFields({ ...position, size: isSize, color: isString }),
    text: hasFields({
        ...position,
        text: isString,
        align: isOneOf('left', 'center', 'right'),
        font: isString,
        color: isString
    }),
    stamp: hasFields({ turtle: isNumber, stamp: isNumber, ...pose, ...shapeStyle }),
    clearStamp: hasFields({ stamp: isNumber }),
    clear: hasFields({ turtle: isNumber })
};

const isCommand: Check = (value) => {
    if (!isRecord(value) || typeof value.type !== 'string' || !Object.hasOwn(COMMAND_CHECKS, value.type)) {
        return false;
    }
    return COMMAND_CHECKS[value.type as TurtleCommand['type']](value);
};

const isCommandMessage = hasFields({
    type: isOneOf('commands'),
    runId: isString,
    index: isNumber,
    commands: (value) => Array.isArray(value) && value.every(isCommand),
    complete: isBoolean
});

/**
 * Returns undefined for data that is not a stream message. The API relays anything, and a crafted command
 * must not break the shared screen or end up as markup in the exported SVG.
 */
export const parseMessage = (data: unknown): StreamMessage | undefined => {
    if (isRecord(data) && data.type === 'clear') {
        return { type: 'clear' };
    }
    return isCommandMessage(data) ? (data as StreamMessage) : undefined;
};
