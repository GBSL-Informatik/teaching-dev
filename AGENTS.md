# Repository Guidelines

## Project Structure & Module Organization

Teaching Dev is a Docusaurus teaching platform using React, TypeScript, MobX, and Yarn workspaces.

- `src/` contains shared components, hooks, models, stores, API clients, themes, and remark plugins.
- `packages/` contains workspace packages, scoped to either the platform `packages/tdev/` or individual devs, e.g. `packages/hfr/`.
- `docs/`, `blog/`, and `static/` hold content and assets; `website/` contains site customizations and should never be touched in the tdev repository.
- `tdev-website/` the teaching dev website, built with Docusaurus+Teaching-Dev itself, that serves as project documentation and a way to dogfood the framework.
    - `docs/` - The documentation for the "current" version of Teaching-Dev
    - `website` - framework-overrides for the Teaching-Dev website itself. 
- `updateSync/` contains synchronization tools. Tests live in nearby `tests/` directories.

Refer to ARCHITECTURE.md for detailed architecture documentation.

## Instructions

You're an expert in the following areas:

- TypeScript
- React
- MobX and MobX-React
- Docusaurus
- HTML, SCSS
- Axios
- Socket.io

## Build, Test, and Development Commands

Use Node.js 24.13 or newer (`.nvmrc` pins 24.13.0) and Yarn. Run commands from the repository root.

- `yarn install`: install workspace dependencies.
- `yarn run start`: start Docusaurus and the package-documentation watcher.
- `yarn build`: synchronize materials and package documentation, then build the static site.
- `yarn serve`: preview the production build.
- `yarn typecheck`: run TypeScript checks.
- `yarn test --run`: run Vitest once with V8 coverage; `yarn test` enables watch mode.
- `yarn format:check` / `yarn format`: check or apply Prettier formatting.

## General Guidelines

- Use early returns for readability.
- Emphasize type safety and static analysis.
- Humans review all the code: always write code that is easy to read and review, following the [`code-style` skill](.agents/skills/code-style/SKILL.md).

Follow existing TypeScript/TSX patterns and `.prettierrc`: four-space indentation, single quotes, semicolons, no trailing commas, and a 110-character print width. Markdown and MDX are excluded from repository-wide Prettier checks; format them consistently by hand.

Use PascalCase for components and classes, `useCamelCase` for hooks. Prefer configured `@tdev-*` import aliases and keep site-specific overrides in the appropriate `tdev-website/` directory.

### Components & Styling

- Put new components in `<ComponentName>/index.tsx` with a co-located `styles.module.scss`. Use `clsx` for conditional class names.
- Write SCSS modules as plain CSS plus nesting: no SCSS variables, mixins, functions, or loops.
- Prefer Infima `--ifm-*` variables. Add a `--tdev-*` variable only when no Infima variable fits; define global ones in `src/css/custom.scss` (`:root`, plus a `[data-theme='dark']` override for colors).
- Avoid inline styles and global CSS. Exception: runtime-computed values (e.g. a width or position). If the value only affects the element it is set on, an inline style (`style={{ width }}`) is fine. If children, pseudo-elements, or multiple rules need it, pass it as a CSS custom property (`style={{ '--tdev-x': value }}`) and consume it in the SCSS module. Static styles always belong in the SCSS module.
- Avoid `!important`; to override Infima, increase specificity via nesting instead.

Use mobx for state management and only use local React component state for component-specific state that does not need to be shared or persisted after unmounting. Use `useStore` to access stores.


## React Usage

- Use functional components with hooks.
- Event handlers should be prefixed with "handle", like "handleClick" for onClick.
- Avoid unnecessary re-renders by using React.memo, useMemo, and useCallback appropriately.
- Use descriptive prop types with TypeScript interfaces.
- Give stable props to memoized and `observer` components, especially list rows. Do not create new arrays, objects, or JSX on each render; use shared constants for empty arrays.
- Do not read `ref.current` during render to pass it to props or context. Keep the element in state with a callback ref.
- If the initial value of `useState` reads observables, use a lazy initializer. Otherwise the expression runs, and subscribes, on every render.

## MobX State Management

- Use MobX stores for global state management.
- Use `observable`, `action`, and `computed` decorators appropriately.
- Prefer computed values over manual calculations in render.
- Keep business logic in stores, not components.
- Do not read an observable during render only for an effect or a per-item check. Use `useComputed` to derive a narrow value (e.g. `isActive`) so only affected components re-render.
- Use `observable.map` rather than a set when observers check membership by key. `ObservableSet.has()` tracks the whole set, so any change re-renders every observer.
- Store lookups called for each row of a list must not scan a computed list such as `orderedData`, as this subscribes the component to every item in the store.
- A context value provided near the app root must not change on navigation. Expose frequently changing store values as getters read on access, not values read during render.
- All stores which are initialized in the root store and have the lifecycle of the app.

## Skills

Task-specific instructions live in skills, following the [Agent Skills](https://agentskills.io) format. Read the matching `SKILL.md` before starting one of these tasks. Claude Code looks for skills in `.claude/skills`, which is not committed: link it once with `mkdir -p .claude && ln -s ../.agents/skills .claude/skills`.

- [`code-style`](.agents/skills/code-style/SKILL.md) - Write or modify code that humans can easily review
- [`mdx-docs`](.agents/skills/mdx-docs/SKILL.md) - Write or edit Markdown and MDX documentation using Teaching Dev conventions
- [`design-reviewer`](.agents/skills/design-reviewer/SKILL.md) - Keep one model per concern and justify new complexity, for tasks that add a mechanism and before each pull request

### Design review

Review with [`design-reviewer`](.agents/skills/design-reviewer/SKILL.md) before reporting back to the user:

- After a task that adds a new mechanism (store, extension point, async flow, error reporting or dependency), review the task's full diff. When working on several tasks in parallel, run the review once all of them are complete.
- Before opening a pull request, always review the whole branch.

Run each review in a fresh context with the reviewer subagent; it reports findings and does not edit files.

1. Implement the resulting changes in the main agent, following [`code-style`](.agents/skills/code-style/SKILL.md).
2. Rerun the validation commands and commit the changes.
3. Do not implement findings that need an owner decision, such as larger migrations or changed requirements. Report them to the user with concrete options.

## Testing Guidelines

Use tests only for remark plugins, packages which are run from the cli, the offline api (`src/api/OfflineApi/`), dev-server middleware that touches the file system (`src/plugins/plugin-dev-server-fs/`), the worker protocol of `packages/tdev/pyodide-code` (message channel, events, worker extensions), whose ordering and error propagation are hard to check in the browser, and the streaming helpers without MobX of `packages/tdev/pyodide-turtle/src/streaming/` (message validation, `FrameQueue`, `dropErased`, `toSnapshot`), whose edge cases a class rarely hits. Not for `StreamSender` or `LiveChannel`, which are MobX models. No tests for components, hooks, or stores. For the offline api, test edge cases and error responses rather than every happy path, and add a regression test with every bug fix. Use Vitest with descriptive `describe` and `it` blocks. Name tests `*.test.ts` under the relevant module's `tests/` directory. Plugin tests commonly use inline snapshots; review snapshot changes for intended output differences. No coverage threshold is configured.

## Commit & Pull Request Guidelines

Recent commits use short, imperative subjects such as `fix rename error reporting`; occasional prefixes such as `refactor:` also appear. Follow that style and keep commits focused.

In pull requests, describe the behavior change, link relevant issues, report validation commands, and include screenshots for visual changes. Ensure the Prettier CI check passes; pushes to `main` build and deploy to GitHub Pages. Add a postfix `(AI-Assisted)` to the PR title if AI tools were used to generate code or content.

## Configuration & Secrets

Use `.env.example` and the README to configure local settings. Keep credentials and tokens out of commits.

## Agent delegation

For complex tasks, delegate independent work to subagents:

- Use explorer to investigate relevant code and existing patterns.
- Use reviewer to run the [design review](#design-review) on the completed changes.
- The main agent implements changes and runs validation.
- Avoid having multiple agents edit the same files.
- Keep simple tasks in the main agent