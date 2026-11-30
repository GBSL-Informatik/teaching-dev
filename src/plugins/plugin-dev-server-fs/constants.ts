/** the route of the dev server, independent of the site's `baseUrl` */
export const DEV_SERVER_FS_ROUTE = '/__tdev/fs';

/**
 * Required on every request: a custom header makes browsers send a CORS preflight for
 * cross-origin requests, which the dev server never allows.
 */
export const DEV_SERVER_FS_HEADER = 'x-tdev-dev-fs';
