// This file is used to configure the teaching-dev page.

import type { PluginOptions as PyodidePluginOptions } from '@tdev/pyodide-code/plugin';
import { SiteConfigProvider } from '@tdev/siteConfig/siteConfig';
import path from 'node:path';
import { themes as prismThemes } from 'prism-react-renderer';
import type { Pluggable } from 'unified';
import { githubCmsConfig } from '../packages/hfr/github-cms/plugin';
import { turtleRoute } from '../packages/tdev/pyodide-turtle/route';
import enumerateAnswersPlugin from '../src/plugins/remark-enumerate-components/plugin';
import {
    enumerateAnswersPluginConfig,
    enumerateAnswersPluginOptions,
    recommendedBeforeDefaultRemarkPlugins,
    recommendedRehypePlugins,
    recommendedRemarkPlugins
} from '../src/siteConfig/markdownPluginConfigs';
import {
    accountSwitcher,
    blog,
    gallery,
    gitHub,
    loginProfileButton,
    personalSpaceOverlay,
    requestTarget,
    taskStateOverview
} from '../src/siteConfig/navbarItems';
import { brythonCodePluginConfig, yamlLoaderPluginConfig } from '../src/siteConfig/pluginConfigs';

const enumerateAnswersWithSelfCheckPluginConfig = [
    enumerateAnswersPlugin,
    {
        componentsToEnumerate: [...enumerateAnswersPluginOptions.componentsToEnumerate, 'SelfCheckTaskState']
    }
] satisfies Pluggable;

const remarkPlugins = recommendedRemarkPlugins.map((plugin) =>
    plugin === enumerateAnswersPluginConfig ? enumerateAnswersWithSelfCheckPluginConfig : plugin
);

const getSiteConfig: SiteConfigProvider = () => {
    // this site hosts the cms of other sites too, so it is also built for production
    const cmsConfig = githubCmsConfig({
        pages: {},
        remarkPlugins: remarkPlugins,
        rehypePlugins: recommendedRehypePlugins,
        beforeDefaultRemarkPlugins: recommendedBeforeDefaultRemarkPlugins
    });
    return {
        title: 'Teaching Dev',
        gitHub: {
            orgName: 'gbsl-informatik',
            projectName: 'teaching-dev'
        },
        tagline: 'Eine Plattform zur Gestaltung interaktiver Lernerlebnisse',
        favicon: 'img/favicon.ico',
        url: 'https://teaching-dev.gbsl.website',
        baseUrl: '/',
        websiteDir: 'tdev-website/website',
        docs: {
            path: 'tdev-website/docs'
        },
        blog: {
            path: 'tdev-website/blog'
        },
        pages: {
            path: 'tdev-website/pages'
        },
        themeConfig: {
            prism: {
                theme: prismThemes.github,
                darkTheme: prismThemes.dracula,
                additionalLanguages: ['bash', 'typescript', 'json', 'python', 'ruby']
            }
        },
        showEditThisPageOptions: ['github', 'github-dev', 'cms'],
        navbarItems: [
            gallery,
            blog,
            ...cmsConfig.navbarItems,
            gitHub,
            taskStateOverview,
            accountSwitcher,
            requestTarget,
            personalSpaceOverlay,
            loginProfileButton
        ],
        footer: {
            links: [
                {
                    title: 'Dokumentation',
                    items: [
                        {
                            label: 'Galerie',
                            to: '/docs/gallery'
                        }
                    ]
                },
                {
                    title: 'Mehr',
                    items: [
                        {
                            label: 'Blog',
                            to: '/blog'
                        }
                    ]
                },
                {
                    title: 'Tools',
                    items: [
                        {
                            label: 'Icon Selector',
                            to: '/mdi'
                        },
                        {
                            label: 'Excalidraw',
                            to: '/excalidraw'
                        }
                    ]
                }
            ]
        },
        onBrokenLinks: 'throw',
        remarkPlugins: remarkPlugins,
        tdevConfig: {
            excalidraw: {
                excalidoc: true
            },
            loggedOutOverlay: {
                persistChoiceTo: 'localStorage',
                // disable for netlify previews and for local development.
                disable: process.env.NODE_ENV !== 'production' || !!process.env.NETLIFY
            }
        },
        plugins: [
            brythonCodePluginConfig(),
            [
                require.resolve('@tdev/pyodide-code/plugin'),
                {
                    extensions: [
                        path.join(__dirname, 'website/pyodide/clock'),
                        path.join(__dirname, 'website/pyodide/cookie-klicker'),
                        path.join(__dirname, 'website/pyodide/snowfall-game'),
                        path.join(__dirname, 'website/pyodide/grid')
                    ]
                } satisfies PyodidePluginOptions
            ],
            yamlLoaderPluginConfig,
            ...cmsConfig.plugins
        ],
        dynamicRoutes: [...cmsConfig.dynamicRoutes, turtleRoute],
        apiDocumentProviders: [
            require.resolve('@tdev/netpbm-graphic/register'),
            require.resolve('@tdev/text-message/register'),
            require.resolve('@tdev/pyodide-code/register'),
            require.resolve('@tdev/pyodide-turtle/register'),
            require.resolve('@tdev/brython-code/register'),
            require.resolve('@tdev/page-read-check/register'),
            require.resolve('@tdev/webserial/register'),
            ...cmsConfig.apiDocumentProviders
        ]
    };
};

export default getSiteConfig;
