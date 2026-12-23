import { useDocumentRoot } from '@tdev-hooks/useDocumentRoot';
import { TURTLE_PAGES_ROOT_ID } from '../../route';
import { ModelMeta } from '../models/TurtlePage/ModelMeta';

const META = new ModelMeta();

/** Loads the turtle pages the user has opened. Use it in observers. */
export const useTurtlePagesRoot = () => useDocumentRoot(TURTLE_PAGES_ROOT_ID, META);
