import { PluginConfig, RouteConfig } from '@docusaurus/types';
import { SiteConfig } from '@tdev/siteConfig/siteConfig';
import type { Pluggable } from 'unified';

export interface GithubCmsOptions {
    pages: SiteConfig['pages'];
    remarkPlugins: Pluggable[];
    rehypePlugins: Pluggable[];
    beforeDefaultRemarkPlugins: Pluggable[];
}

export interface GithubCmsConfigOptions extends GithubCmsOptions {
    /**
     * Builds the cms only for `yarn start`, e.g. to edit the files of the site locally:
     * the production build stays without the cms, its links are hidden.
     */
    devOnly?: boolean;
}

/** the entries of the site config the cms adds, see `githubCmsConfig` */
export interface GithubCmsSiteConfig {
    plugins: PluginConfig[];
    dynamicRoutes: RouteConfig[];
    apiDocumentProviders: string[];
}

const githubCmsPlugin = (options: GithubCmsOptions): PluginConfig => {
    return [
        '@docusaurus/plugin-content-pages',
        {
            id: 'tdev-github-cms-pages',
            path: './packages/hfr/github-cms/pages',
            remarkPlugins: options.remarkPlugins,
            rehypePlugins: options.rehypePlugins,
            beforeDefaultRemarkPlugins: options.beforeDefaultRemarkPlugins,
            editUrl: `/`,
            ...options.pages
        }
    ];
};

/** the plugin, route and stores of the cms, to spread into the entries of the site config */
export const githubCmsConfig = ({ devOnly, ...options }: GithubCmsConfigOptions): GithubCmsSiteConfig => {
    if (devOnly && process.env.NODE_ENV !== 'development') {
        return { plugins: [], dynamicRoutes: [], apiDocumentProviders: [] };
    }
    return {
        plugins: [githubCmsPlugin(options)],
        dynamicRoutes: [{ path: '/cms/', component: '@hfr/github-cms/components' }],
        apiDocumentProviders: [require.resolve('@hfr/github-cms/register')]
    };
};

export default githubCmsPlugin;
