import type { RouteConfig } from '@docusaurus/types';

export const TURTLE_PATH = '/pyodide-turtle/';

/** Add it to the `dynamicRoutes` of the site config to provide the page `/pyodide-turtle/:id`. */
export const turtleRoute: RouteConfig = {
    path: TURTLE_PATH,
    component: '@tdev/pyodide-turtle/src/components/TurtlePage'
};
