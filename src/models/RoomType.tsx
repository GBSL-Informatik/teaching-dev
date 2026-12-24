import { Access } from '@tdev-api/document';
import { Room as RoomProps } from '@tdev-api/room';
import type Room from '@tdev-models/Room';
import type { RoomStore } from '@tdev-stores/RoomStore';
import React from 'react';

export interface RoomContentProps<M extends Room = Room> {
    room: M;
}

/**
 * Registered by a package with `roomStore.registerRoomType` in its `register.ts`.
 */
export interface RoomTypeConfig<M extends Room> {
    /** Stored on the room, e.g. 'simple_chat'. */
    type: string;
    name: string;
    description: string;
    /** What members may do with the content of others, see https://github.com/GBSL-Informatik/teaching-dev/issues/419 R8 */
    sharedAccess: Access.None_DocumentRoot | Access.RO_DocumentRoot | Access.RW_DocumentRoot;
    /** `Room`, or a subclass for room types with a model of their own. */
    model: new (props: RoomProps, store: RoomStore) => M;
    component: React.ComponentType<RoomContentProps<M>>;
}

export interface RoomType extends Omit<RoomTypeConfig<Room>, 'model' | 'component'> {
    createModel: (props: RoomProps, store: RoomStore) => Room;
    /** Renders the content of a room of this type. */
    Content: React.ComponentType<RoomContentProps>;
}

/** Keeps the model and the component of one room type together, so the component gets its own model type. */
export const createRoomType = <M extends Room>(config: RoomTypeConfig<M>): RoomType => {
    const { model: Model, component: Component, ...meta } = config;
    const Content = ({ room }: RoomContentProps) => {
        if (!(room instanceof Model)) {
            // e.g. created before the type was registered again with `override` and another model
            console.warn(`Room ${room.id} is no instance of the model of its type ${room.type}`);
            return null;
        }
        return <Component room={room} />;
    };
    return {
        ...meta,
        createModel: (props, store) => new Model(props, store),
        Content
    };
};
