import { Activity as ActivityProps } from '@tdev-api/activity';
import { Access, DocumentType } from '@tdev-api/document';
import type Activity from '@tdev-models/Activity';
import type { TypeMeta } from '@tdev-models/DocumentRoot';
import type { ActivityStore } from '@tdev-stores/ActivityStore';
import React from 'react';

export interface ActivityContentProps<M extends Activity = Activity> {
    activity: M;
}

/** Registered by a package with `activityStore.registerActivityType` in its `register.ts`. */
export interface ActivityTypeConfig<M extends Activity> {
    /** Stored on the activity, e.g. 'simple_chat'. */
    type: string;
    name: string;
    /** What members may do with the content of others. */
    sharedAccess: Access.None_DocumentRoot | Access.RO_DocumentRoot | Access.RW_DocumentRoot;
    /**
     * The meta of the content's root, for content with a main document, e.g. an editor:
     * without it, `useDocumentRoot` and `useFirstMainDocument` find no main document in the activity.
     */
    rootMeta?: TypeMeta<DocumentType>;
    /** `Activity`, or a subclass for activity types with a model of their own. */
    model: new (props: ActivityProps, store: ActivityStore) => M;
    component: React.ComponentType<ActivityContentProps<M>>;
}

export interface ActivityType extends Omit<ActivityTypeConfig<Activity>, 'model' | 'component'> {
    createModel: (props: ActivityProps, store: ActivityStore) => Activity;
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
