# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.0.0] - 2026-12-02

A major release because of how dates are read: 2.x documented the German form `15.01.2025` and "any JS-valid date string" for a page's `date`; both are no dates any more (see Changed and the migration notes below). For a site whose listed pages have dates written as `2026-10-01` or as a full timestamp with `Z` or an offset (or dates Nera parsed from unquoted YAML), whose config is one the 2.x README describes, whose lists hold no two pages with the same date (or the same value under another `sortBy` key), and whose lists sorted by another key have that key on every page, with values that are all numbers or all text that is no number, no action is needed on upgrade: `app.pageList` holds the same pages in the same order with the same `date` values as in 2.3.3. On every site the markup the template renders is the same, and a template published before keeps working unchanged. The plugin still runs on Node.js 20 (see Changed). These cases need a look, each described below:

-   a `date` in another form (`15.01.2025`, `January 15, 2025`, `2025/01/15`, a number), or a time without an offset on a build machine that does not run in UTC (under Changed),
-   a `createdAt` written in the frontmatter in a form other than those, or as a time without an offset, on a page without a `date` (under Changed),
-   pages with a `datePublished` or `published` and no `date` (under Changed),
-   pages with `date: true` or a `date` of blanks only (`date: "  "`), which Nera hands over as `createdAt` too (under Added),
-   pages of one list with the same date, or the same value under another `sortBy` key (under Changed),
-   a list sorted by another key whose pages lack that key, leave it empty, or mix numbers, text that is a number and other text under it (under Changed),
-   `exclude_pages` or `page_paths` written as a single value instead of a list, an entry of `page_paths` for `/` without a `key`, and a `more_link_text`, `sortBy` or `key` that is no text (under Changed),
-   a build whose config folder is not `config/` (under Added).

### Added

-   `config/simple-page-list.yaml` is read from the config folder as Nera passes it to the plugin (`app.folders.config`), `config/` by default. The plugin used to read `config/` only. In a build whose config folder is another one, a `simple-page-list.yaml` left in `config/` is no longer found: the plugin then adds no `app.pageList`, without a warning, as for a site that has no such file. Move the file into the config folder the build uses.
-   A page's date is read from `date`, `datePublished` or `published`, the first of them that holds a date, before `createdAt`. These are the keys the feed, sitemap and structured-data plugins read. See Changed for what that moves.
-   Config checks. Each of these prints a warning that names `config/simple-page-list.yaml`, and the build goes on: an unknown key, at the top level or in an entry of `page_paths` (`sort_by:`, also a name every JavaScript object inherits such as `constructor:`); a file whose top level is no mapping; a value of the wrong kind (see Changed for what each one does now); two entries of `page_paths` with the same key (the later entry's list is used, as before); a `sortOrder` that is neither `ascending` nor `descending`, such as `asc` or `Ascending` (it counts as `descending`, as before). 2.3.3 printed nothing for any of them. To leave a key unset without a warning, remove it or leave its value empty (`sortBy:`).
-   A date the plugin cannot read prints a warning that names the page, the key and the value, for every page that is in a list. This goes for `date`, `datePublished`, `published` and `createdAt`, each named once per page and build (a `createdAt` that only repeats the page's `date` is not named a second time). A `true` or `false` under `date`, `datePublished` or `published` is a flag, not a date, and is skipped without a warning; but Nera copies `date: true` into `createdAt`, so such a page, with no other date, warns `ignoring createdAt true` and has no date (`NaN`, last; 2.3.3 gave it `NaN` too, silently). The same goes for a `date` of blanks only (`date: "  "`): the `date` is skipped silently, Nera copies it into `createdAt`, and the page warns `ignoring createdAt "  "` once per build and has no date (`NaN`, last; 2.3.3 gave it `NaN` too, silently):

    ```text
    ⚠️ plugin-simple-page-list: /posts/pasta.html: ignoring date "15.01.2025", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z
    ⚠️ plugin-simple-page-list: /posts/soup.html: ignoring createdAt "January 15, 2025", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z
    ```

### Changed

-   **BREAKING**: **Only one date form is read.** A date is `YYYY-MM-DD`, optionally with a time (`2026-10-01 09:30`, `2026-10-01T09:30:00+02:00`), or a date Nera has already parsed from unquoted YAML: the form every Nera plugin reads. 2.x also read the German form (`15.01.2025`, `1.10.2026`) and whatever JavaScript's `Date.parse` takes: `January 15, 2025`, `2025/01/15`, `2025-1-5`, a number of milliseconds, a day that does not exist (`"2025-02-30"` became March 2), an offset without a colon (`2026-10-01T09:30:00+0200`), a lowercase `t` or `z`, and a bare year or year and month (`"2025"`, `"2025-10"`). Such a `date` is now skipped with the warning above. The page then gets the date of its `datePublished` or `published`, else of `createdAt`; Nera copies an unreadable `date` into `createdAt` when the frontmatter sets no `createdAt` of its own, so normally the page ends up without a date: its entry has `date: NaN`, and in a list sorted by date it comes after all dated pages. Before, it stood at the place its date gave it. The same goes for a `createdAt` written in the frontmatter, which is what a page without a `date` is listed with: 2.x read it with `Date.parse` (`createdAt: January 15, 2025`, `createdAt: 2025/01/15`), and it is now skipped with the warning `ignoring createdAt …`. Such a page has no date either: `date: NaN`, after all dated pages. See the migration notes.
-   **BREAKING**: **A time without an offset is UTC.** A `date` that reaches the plugin as text without an offset, such as `date: 2026-10-01 09:30`, was read in the local time of the build machine, so two machines gave the same page two different `date` values and could order the same pages differently. It is now 09:30 UTC everywhere. On a machine that runs in UTC nothing moves; elsewhere the `date` of such an entry shifts by the machine's offset, and the page can change places with a page whose date names an offset, is a plain day or comes from the file's creation time. A date with spaces around it in quotes (`" 2026-10-01 "`) was read as local midnight and is now the UTC day. All of this holds for a `createdAt` written in the frontmatter too, on a page that is listed with it: `createdAt: 2026-10-01 09:30` was 09:30 in the build machine's time and is 09:30 UTC.
-   **BREAKING**: **`datePublished` and `published` come before `createdAt`.** 2.x read `date`, else `createdAt`, which Nera fills from `createdAt` in the frontmatter, else from `date`, else from the file's creation time. A page with a `date` keeps its date. A page with `datePublished` or `published` and no `date` got `createdAt` (the file's creation time unless the frontmatter sets it) and now gets that key's date: its `date` value changes, and with it its place in a list sorted by date.
-   **BREAKING**: **`exclude_pages` and `page_paths` must be lists.** `exclude_pages: /posts/index.html` (one value, no list) used to leave that page out; it now warns and leaves out nothing, so the page appears in its list until the value is written as a list. `page_paths: /posts` (no list) gave an empty flat list, or the list of `page_path` when that was set too; it now warns and counts as absent, so without a `page_path` there is no `app.pageList`.
-   **BREAKING**: **An entry of `page_paths` for `/` needs a `key`.** `- /` (or `- path: /` without `key`) gave `app.pageList.undefined`; the entry is now left out with a warning. With a `key` it lists every page, as before.
-   **BREAKING**: **Values that are no text are not used.** A `more_link_text` that is a number (`more_link_text: 5`) was rendered as it stood and now warns and gives `Read more`; quote it (`"5"`) to keep it. A `sortBy` that is no text, at the top level or in an entry, was used as the frontmatter key as it stood and now warns: the top-level one falls back to `date`, an entry's to the top-level `sortBy`. A `key` of an entry that is neither text nor a number (`true`, a list, an empty text) was turned into a name (`app.pageList.true`) and now warns, and the list is named after the path. A number as `key` (`key: 2024`) names the list as before. A `page_path` that is no text gave an empty list and now warns and counts as absent, so without `page_paths` there is no `app.pageList`. The same goes for a `page_path` of blanks only (`page_path: "  "`): 2.3.3 wrote `pageList: []`, it now warns and there is no `app.pageList`. An empty one (`page_path: ""`) added no `app.pageList` before either and now says so with the warning. An entry of `exclude_pages` that is no text is left out with a warning (it never matched a page).
-   **A `published` that is no date is skipped.** `published` is one of the keys read as a date. A site that uses it as a flag (`published: true`, `published: false`) is not affected: the flag is skipped without a warning, and the page is listed with its `date`, else with `createdAt`, as in 2.3.3. The same holds for `true` and `false` under `date` and `datePublished`, except `date: true` (see the warnings under Added).
-   **An empty `date` counts as none.** A `date` that is empty text in quotes (`date: ""`) gave the entry `date: NaN` in 2.3.3. It is now skipped without a warning, like a key that is not there, and the page gets the date of `datePublished` or `published`, else of `createdAt`, which Nera fills from the file's creation time for such a page. Its entry has that `date`, and in a list sorted by date the page stands where that date puts it instead of wherever the sort left it. A `date` of blanks only (`date: "  "`) is skipped the same way, but Nera copies it into `createdAt`, so without another date key the page warns `ignoring createdAt "  "` (see the warnings under Added) and stays one without a date, as before.
-   **Pages without a date come last** in a list sorted by date, in both directions. 2.3.3 left such a page (with a `date` nothing could read) wherever the sort happened to put it, which depended on where it stood among the files.
-   **BREAKING**: **A list sorted by another key orders its values one way, in both directions.** For a `sortBy` other than `date`, numbers and whatever reads as a number (text such as `"10"`, `true` as 1 and `false` as 0, a date as its time) come first, by size, then all other text, by character code; with `descending` the other way round. A page without the key, or with an empty value (`weight:`), comes **last in both directions**. 2.3.3 compared the raw values with `<`, which changes these lists:
    -   a page without the key, or with an empty value, was **first** in an ascending list (last in a descending one); it is now last in both;
    -   text that is a number compares by size: `"10"` after `"9"`, a title `"300"` before `"1984"`; 2.3.3 compared such text character by character (`"10"` before `"9"`);
    -   a number next to text that is no number (`9` and `"later"`), or `true` / `false` next to such text, had no order in 2.3.3, so the pages stayed where the files put them and three or more values could come out in any order; the number now comes first (last with `descending`);
    -   an empty text (`weight: ""`) counts as 0, where 2.3.3 treated it like a missing value.
    Lists whose values under the key are all numbers, or all text that is no number, and present on every page, keep their order. The README's section on the order says the same.
-   **Pages that are still equal are ordered by `href`**, in both directions: two posts with the same date, or with the same value under another `sortBy` key. 2.3.3 left them in the order in which Nera read the files. Where the files are read in alphabetical order, one thing still moves: a page whose file name is the name of a folder next to it, or that name continued with a hyphen, a dot or a space, now comes before the pages of that folder (`/posts/trip.html` and `/posts/trip-notes.html` before `/posts/trip/day-1.html`; 2.3.3 listed the folder's pages first). A name continued with a letter, a digit or an underscore (`trips.html`) keeps its place. This only concerns pages of one list that the date or the `sortBy` value does not tell apart.
-   The `date` of an entry that comes from `createdAt` as Nera sets it from the file's creation time is exact to the millisecond; 2.3.3 cut it to the full second. A `createdAt` that 2.3.3 could not read either (`createdAt: soon`) gives `NaN` as before, now with the warning `ignoring createdAt …`; for the forms 2.3.3 did read, see the first two entries of this list.
-   An entry of `page_paths` whose own `sortOrder` is empty text, `0` or `false` counts as `descending` with a warning, like every other value that is no direction; 2.3.3 used the top-level `sortOrder` for these three.
-   `page_path`, an entry's `path` and `key`, `sortBy` and the entries of `exclude_pages` are trimmed: a quoted value with spaces around it now means the value without them. `more_link_text` is kept as written.
-   Warnings are new in this release (2.3.3 printed none); they go through the shared Nera logger and start with `⚠️ plugin-simple-page-list:`.
-   `engines` declares Node.js 22.12.0 or later (was `>=20.0.0`), like every Nera package: `@nera-static/core`, which the plugin runs in, requires it since 4.17.0, and it is what the plugin is tested on (Node 22 and 24). The code itself still runs on Node 20 (run on 20.19.6 and 20.20.0; the publish command needs 20.11). `npm install` prints an `EBADENGINE` warning there, and refuses only with `engine-strict` set. Node 20 is past its end of life and no longer tested here, so a later release may stop running on it. `@nera-static/plugin-utils` is `^1.11.0` (was `^1.2.0`): the page-order rule (`orderDate`, `byValue`) is the one every Nera plugin shares.
-   The shipped `config/simple-page-list.yaml` has the comment header and comments of every Nera plugin's config file. Its keys and values are the same: `page_paths` with `/posts`, `more_link_text: Read more`, `sortBy: date`, `sortOrder: descending`, and `page_path` and `exclude_pages` commented out.
-   The package entry exports only the hook `getAppData`, as before; the logic lives in `src/`, which the package now ships. The hook takes its argument as `{ app, pagesData }` with defaults like every Nera plugin: without a configured directory it returns the `app` it was given (an empty object when it was given none), and called with `null` it throws a `TypeError`, as before. Nera always passes the object.
-   `npx nera-simple-page-list` publishes the same one file as before, with the same messages.
-   README follows the outline every Nera plugin README uses: installation with `nera add simple-page-list`, a key table under Configuration, sections on which pages are listed, on the order and on dates, a Warnings section, no Author and Links sections.
-   `package.json`: the generic keywords `plugin` and `static-site` are gone, `static-site-generator` is new; the description is reworded.
-   This file: the entries of 1.0.0 to 2.2.0 use the Keep a Changelog groups only (their wording is kept; `Migration Guide` sections are named `Migration from v…`), and 1.0.0 carries the date of its commit.
-   Internal: the tests use `@nera-static/test-utils` and build sites through `@nera-static/core`, the publish command is tested in a temporary Nera project instead of a folder inside the repo, and `npm run lint` runs `nera-stan`. `npm test` now runs the suite once; `npm run test:watch` watches.

### Fixed

-   The order of a list and the `date` of its entries no longer depend on the time zone of the machine that builds, nor on the order in which the files are read (see Changed).
-   An empty entry of `page_paths` (a `-` without a value) and a mapping entry whose `path` is no text ended the build with a `TypeError`. They are left out with a warning.
-   An entry of `page_paths` with the key `__proto__` gets a list of its own under that name, like every other key.
-   A page object without `meta`, or whose `meta` is no plain object, is skipped instead of ending the build with a `TypeError`, and a `pagesData` that is no list gives empty lists. Nera gives every page it reads a `meta`; a page object built by another plugin may lack one.

### Migration from v2.x

1.  **Dates.** Write every `date` of a listed page as `YYYY-MM-DD`, with a time and an offset where the time matters:

    ```yaml
    # before
    date: 15.01.2025
    date: January 15, 2025
    date: 2025-01-15 09:30          # read in the build machine's time zone
    createdAt: January 15, 2025

    # after
    date: 2025-01-15
    date: 2025-01-15
    date: 2025-01-15T09:30:00+01:00 # or 2025-01-15 09:30 for 09:30 UTC
    createdAt: 2025-01-15
    ```

    The same forms go for a `createdAt` you write in the frontmatter. Build once and look for `ignoring date` and `ignoring createdAt` in the output (and `ignoring datePublished`, `ignoring published`): each line names a page and a key whose date is still in another form. A time without an offset prints nothing, because it is a date: search your pages for it if the build machine does not run in UTC.

2.  **Lists in the config.** Write `exclude_pages` and `page_paths` as lists, also for one entry:

    ```yaml
    # before
    exclude_pages: /posts/index.html

    # after
    exclude_pages:
        - /posts/index.html
    ```

3.  **A list of every page.** Give the entry for `/` a `key`, and read the list under it:

    ```yaml
    # before: app.pageList.undefined
    page_paths:
        - /

    # after: app.pageList.all
    page_paths:
        - path: /
          key: all
    ```

4.  **Templates that use `page.date`.** For a date written as a plain day (`2025-01-15`), with `Z` or with an offset (`2025-01-15T09:30:00+01:00`), the value is the same number as before, so nothing changes. For a time without an offset (`2025-01-15 09:30`) the number is that time in UTC: the same as before on a build machine that runs in UTC, and off by the machine's offset on any other (one hour earlier in 2.x for a build in Berlin in winter). Give such a date its offset if the template prints the time. If a template of yours prints it for a page without a date (`NaN`), guard it: `if !isNaN(page.date)`.

5.  **Lists sorted by another key.** Give every page of such a list the key, with one kind of value: all numbers, or all text that is no number. A page without it now comes last in an ascending list too; to keep it first, give it the lowest value.

6.  **The published template** needs no update: its markup is unchanged, so there is nothing for `npx nera-simple-page-list --force` to bring.

Every other warning the first build prints names the config key or the page it is about; the README's Warnings section lists them.

## [2.3.3] - 2026-10-08

### Fixed

-   README: template paths now describe the `theme/` site layout that
    `nera new` scaffolds — templates publish to
    `theme/views/vendor/plugin-simple-page-list/`, and the include examples are explained
    from `theme/views/layouts/layout.pug` and `theme/views/pages/`. A short note
    covers older sites that render from root `views/`, and Compatibility notes
    the `theme/` layout's Nera v4.6.0+ floor.

## [2.3.2] - 2026-10-08

### Fixed

-   README: documents the location-independent `include /vendor/plugin-simple-
    page-list/simple-page-list` form alongside the relative one, with its Nera
    v4.3.0+ floor; the Node line now states `>= 20.0.0`, matching
    `engines.node`, and the Nera line says why v4.1.0 is a baseline.

## [2.3.1] - 2026-07-23

### Changed

-   README audit (docs only, no behaviour change): corrected the Compatibility
    Node line from `>= 18` to `>= 20` (matching `engines.node`) and added the
    `@nera-static/plugin-utils: ^1.2.0` range; renamed `Output Structure` to the
    canonical `Generated Output` and moved it below Styling, adding the rendered
    HTML the shipped template produces; renamed `Testing & Development` to
    `Development` and replaced the watch-mode `npm test` with `npx vitest run`
    plus a note; normalised list bullets to a single space; documented that the
    legacy `page_path` form also honours the top-level `sortBy`/`sortOrder`/
    `exclude_pages` keys, and that the plugin injects nothing without config
-   clarified that template publishing skips when the vendor **directory**
    already exists (not per file), and that `--force` is what delivers a
    template update to a site that has already published — upgrading the package
    alone does not
-   added a note that the BEM class names are a **public contract** and a
    `## 🤝 Contributing` section linking the Nera contributing guide
-   guarded the grouped-usage template examples with `if app.pageList && …`

## [2.3.0] - 2026-07-21

### Changed

-   raised minimum Node from 18 to 20; Node 18 reached end-of-life on
    2025-04-30 and the dev toolchain requires Node 20+


## [2.2.0] - 2026-07-20

### Added

-   the shipped template now renders the grouped `page_paths` output as well as
    the flat `page_path` output. Previously it read `app.pageList.length`, which
    is `undefined` for the keyed object, so the documented grouped configuration
    rendered nothing at all — silently, with no error
-   `--force` flag on `nera-simple-page-list`, to re-publish templates over an
    existing `views/vendor/plugin-simple-page-list/` and discard local edits.
    Without it, publishing still skips existing files
-   a default `config/simple-page-list.yaml`, which `files` has always
    advertised but which was never shipped
-   `sideEffects: false`

### Fixed

-   `page_path` / `page_paths` are matched against a page's directory instead of
    by substring, so `/blog` no longer matches the section's own `/blog.html`
    (a `/blog` index page used to list itself) or an unrelated
    `/my/blog-archive/`
-   the README's template include used `include /views/vendor/...`, which does
    not resolve — with the generator's pug `basedir` set to `views/`, the
    leading `/views/` is doubled into `views/views/vendor/...`. Corrected to the
    relative `include ../vendor/plugin-simple-page-list/simple-page-list`
-   the README's template publishing command was not a valid `npx` invocation

### Changed

-   the config path is resolved per call rather than frozen at import time
-   `@nera-static/plugin-utils` raised to `^1.2.0`, which is where `--force` and
    the project-shape validation landed
-   `eslint.config.js` no longer imports the undeclared `@eslint/js`

### Migration from v2.1.x

Backward-compatible with v2.1.x. Two things are worth checking:

-   **Template.** Sites that have already published the template keep their
    vendored copy and render exactly as before; publishing skips existing files.
    To pick up grouped-output support, re-publish with
    `npx nera-simple-page-list --force`. Flat-list markup is byte-for-byte
    unchanged; grouped output adds `.page-list__group` and
    `.page-list__group-title`, which you may want to style.
-   **Path matching.** If you relied on the old substring behaviour — a
    `page_path` matching a section index page or a similarly-named sibling
    directory — those pages will now drop out of the list. This was the bug.

## [2.1.2] - 2025-07-21

### Added

-   All meta data of the page in the page list

### Changed

-   Each page in the page list will now include all its meta data

### Fixed

-   Sorting by custom keys

### Migration from v2.1.1

This update is fully backward-compatible with v2.1.1.

## [2.1.1] - 2025-07-21

### Added

-   Support for `exclude_pages` as an array pages which should be excluded form list

### Changed

-   A page list will now not include pages from `exclude_pages`

### Migration from v2.1.0

This update is fully backward-compatible with v2.1.0.

-   Provide pages which should be excluded:

    ```yaml
    exclude_pages:
        - /recipes/lunch/index.html
    ```

## [2.1.0] - 2025-07-21

### Added

-   Support for `page_paths` as an array to define multiple directories
-   Grouped output via `app.pageList.<key>` for each configured path
-   Support for individual `key`, `sortBy`, and `sortOrder` per path
-   Automatic fallback key generation based on folder name if no `key` is specified
-   Custom sorting by `title`, `date`, or any other frontmatter field
-   New tests covering all new features and edge cases

### Changed

-   Improved internal sorting logic using reusable sort functions
-   `getAppData()` now loads configuration directly within the function for testability
-   Clean fallback handling for legacy `page_path` configuration
-   Adjusted default template logic to handle both flat and grouped data

### Migration from v2.0.0

This update is fully backward-compatible with v2.0.0.

However, you can now:

-   Use multiple directories by replacing:

    ```yaml
    page_path: /posts
    ```

    with:

    ```yaml
    page_paths:
        - /posts
        - /news
    ```

-   Provide custom sorting or keys per path:

    ```yaml
    page_paths:
        - path: /recipes/lunch
          key: lunch
          sortBy: title
          sortOrder: ascending
    ```

## [2.0.0] - 2025-07-19

### Added

-   **BREAKING**: Complete rewrite for Nera v4.1.0 compatibility
-   Professional CHANGELOG.md for release tracking
-   Enhanced template publishing system via `@nera-static/plugin-utils@^1.1.0`
-   BEM CSS methodology for page list templates
-   Comprehensive test suite with 7 tests covering all functionality
-   ESLint configuration with modern JavaScript standards
-   Husky git hooks for code quality

### Changed

-   **BREAKING**: Migrated from CommonJS to ES modules
-   **BREAKING**: Updated from `meta.htmlPathName` to `meta.href` property
-   **BREAKING**: Now uses `@nera-static/plugin-utils` instead of legacy plugin-helper
-   **BREAKING**: Package name changed to `@nera-static/plugin-simple-page-list`
-   Enhanced package.json with modern configuration and proper dependencies
-   Improved BEM CSS classes for better styling consistency:
    -   `.page-list` - Main container
    -   `.page-list__title` - Section title
    -   `.page-list__grid` - Grid container
    -   `.page-list__item` - Individual page item
    -   `.page-list__header` - Item header
    -   `.page-list__item-title` - Item title
    -   `.page-list__link` - Page link
    -   `.page-list__content` - Item content area
    -   `.page-list__description` - Page description
    -   `.page-list__footer` - Item footer
    -   `.page-list__more-link` - Read more link
-   Uses `getAppData()` function to provide global app-level page list data
-   Page lists are available in `app.pageList` for global template access
-   Full compatibility with Nera v4.1.0 plugin system
-   Template publishing to `views/vendor/plugin-simple-page-list/`
-   Automatic sorting by creation date (newest first)
-   Directory-based page filtering via `page_path` configuration

### Fixed

-   Improved error handling for missing configuration
-   Better fallback for missing `more_link_text` configuration
-   Enhanced date parsing to support both `createdAt` and `date` meta properties

### Migration from v1.x

**Breaking Changes from v1.x:**

1. **Package Installation:**

    ```bash
    # Old
    cd src/plugins
    git clone git@github.com:seebaermichi/nera-plugin-simple-page-list.git simple-page-list

    # New
    npm install @nera-static/plugin-simple-page-list
    ```

2. **Template Includes:**

    ```pug
    // Old
    include /relative/path/to/src/plugins/simple-page-list/views/simple-page-list

    // New - publish templates first
    npx @nera-static/plugin-simple-page-list run publish-template
    include /views/vendor/plugin-simple-page-list/simple-page-list
    ```

3. **Configuration:** No changes required to `config/simple-page-list.yaml`

## [1.0.0] - 2019-11-30

### Added

-   Initial release with basic page listing functionality
