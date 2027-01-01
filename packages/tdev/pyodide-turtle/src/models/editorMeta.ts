import type { MetaInit } from '@tdev-models/documents/iCode/iCodeMeta';
import { ModelMeta } from '@tdev/pyodide-code/models/ModelMeta';

/** The editor of a turtle activity, shared by the component and the activity's root. */
export const EDITOR_PROPS = {
    title: 'turtle.py',
    lang: 'py',
    code: 'from turtle import *\n\n'
} satisfies Partial<MetaInit>;

export const ROOT_META = new ModelMeta(EDITOR_PROPS);
