import { Activity as ActivityProps } from '@tdev-api/activity';
import { Access } from '@tdev-api/document';
import type Activity from '@tdev-models/Activity';
import type { ActivityStore } from '@tdev-stores/ActivityStore';
import React from 'react';

export interface ActivityContentProps<M extends Activity = Activity> {
    activity: M;
}

/**
 * Registered by a package with `activityStore.registerActivityType` in its `register.ts`.
 */
export interface ActivityTypeConfig<M extends Activity> {
    /** Stored on the activity, e.g. 'simple_chat'. */
    type: string;
    name: string;
    description: string;
    /** What members may do with the content of others, see https://github.com/GBSL-Informatik/teaching-dev/issues/419 R8 */
    sharedAccess: Access.None_DocumentRoot | Access.RO_DocumentRoot | Access.RW_DocumentRoot;
    /** `Activity`, or a subclass for activity types with a model of their own. */
    model: new (props: ActivityProps, store: ActivityStore) => M;
    component: React.ComponentType<ActivityContentProps<M>>;
}

export interface ActivityType extends Omit<ActivityTypeConfig<Activity>, 'model' | 'component'> {
    createModel: (props: ActivityProps, store: ActivityStore) => Activity;
    /** Renders the content of an activity of this type. */
    Content: React.ComponentType<ActivityContentProps>;
}

/** Keeps the model and the component of one activity type together, so the component gets its own model type. */
export const createActivityType = <M extends Activity>(config: ActivityTypeConfig<M>): ActivityType => {
    const { model: Model, component: Component, ...meta } = config;
    const Content = ({ activity }: ActivityContentProps) => {
        if (!(activity instanceof Model)) {
            // e.g. created before the type was registered again with `override` and another model
            console.warn(`Activity ${activity.id} is no instance of the model of its type ${activity.type}`);
            return null;
        }
        return <Component activity={activity} />;
    };
    return {
        ...meta,
        createModel: (props, store) => new Model(props, store),
        Content
    };
};
