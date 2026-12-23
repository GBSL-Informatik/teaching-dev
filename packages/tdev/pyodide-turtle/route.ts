import type { RouteConfig } from '@docusaurus/types';

export const TURTLE_PATH = '/pyodide-turtle/';

/** The document root shared by all turtle pages: every user saves here which pages they have opened. */
export const TURTLE_PAGES_ROOT_ID = 'b0317a1e-408b-4987-8939-9a7c031a029e';

/** Add it to the `dynamicRoutes` of the site config to provide the page `/pyodide-turtle/:id`. */
export const turtleRoute: RouteConfig = {
    path: TURTLE_PATH,
    component: '@tdev/pyodide-turtle/src/components/TurtlePage'
};
