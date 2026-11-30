import type { LoadContext, Plugin } from '@docusaurus/types';
import type { Configuration as DevServerConfiguration } from 'webpack-dev-server';
import { DEV_SERVER_FS_ROUTE } from './constants';
import { createDevServerFsHandler } from './handler';

/**
 * Lets the browser read and write the files of the site through the dev server (`yarn start`),
 * e.g. to save annotated images. See `src/api/devServerFs.ts` for the client.
 */
const devServerFsPlugin = (context: LoadContext): Plugin => {
    return {
        name: 'dev-server-fs',
        configureWebpack(_config, isServer) {
            if (isServer || process.env.NODE_ENV !== 'development') {
                return;
            }
            const handler = createDevServerFsHandler(context.siteDir);
            const devServer: DevServerConfiguration = {
                setupMiddlewares: (middlewares) => {
                    middlewares.unshift({
                        name: 'tdev-dev-server-fs',
                        path: DEV_SERVER_FS_ROUTE,
                        middleware: handler
                    });
                    // webpack-merge calls the setupMiddlewares of docusaurus and this one with the same
                    // array and concatenates the results: returning it again would duplicate every middleware.
                    return [];
                }
            };
            return { devServer };
        }
    };
};

export default devServerFsPlugin;
