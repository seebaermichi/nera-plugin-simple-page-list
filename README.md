# @nera-static/plugin-simple-page-list

[![Test](https://github.com/seebaermichi/nera-plugin-simple-page-list/actions/workflows/test.yml/badge.svg)](https://github.com/seebaermichi/nera-plugin-simple-page-list/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/@nera-static/plugin-simple-page-list)](https://www.npmjs.com/package/@nera-static/plugin-simple-page-list)

A plugin for the [Nera](https://github.com/seebaermichi/nera) static site generator that lists the pages of one or more directories, sorted by date or by any frontmatter key. It ships a Pug template for the list. Made for blog indexes, news sections and overviews of a category.

📖 **Documentation:** [nera.js.org](https://nera.js.org)

## ✨ Features

-   The pages of a directory as a list in every template: `app.pageList`
-   Several directories at once, each with its own list: `app.pageList.<key>`
-   Newest first by default; any direction, and any frontmatter key such as `title`, per directory
-   Single pages left out by their `href`
-   The same order on every machine: it depends neither on the time zone of the machine that builds nor on the order files are read from disk
-   A ready-made Pug template with BEM class names, for both forms of the list
-   A config value or a date that cannot be read prints a warning; the build goes on
-   Static output, no script in the browser

## 🚀 Installation

```bash
nera add simple-page-list
```

`nera add` installs the package, copies `config/simple-page-list.yaml` into your site when it has none, and publishes the template (see [Template Publishing](#️-template-publishing)). By hand:

```bash
npm install @nera-static/plugin-simple-page-list
npx nera-simple-page-list
```

Nera detects the plugin and applies it during `nera build`. Without a `config/simple-page-list.yaml` the plugin lists nothing: copy the file from [Configuration](#️-configuration) when you install by hand.

## 🧩 Usage

Put the pages into a directory and give them what a list shows:

```yaml
---
layout: pages/default.pug
title: Delicious Pasta
description: A quick and easy pasta recipe.
date: 2025-01-15
---
```

Name the directory in `config/simple-page-list.yaml`:

```yaml
page_paths:
    - /posts
```

Include the published template where the list should appear:

```pug
include /vendor/plugin-simple-page-list/simple-page-list
```

It renders every page below `pages/posts/`, the newest first (see [Generated Output](#-generated-output)).

The path with a leading `/` works from every template (Nera v4.3.0 or later). A relative path is relative to the **including file**: from `theme/views/layouts/layout.pug` it is `include ../vendor/plugin-simple-page-list/simple-page-list`.

Or write the markup yourself from `app.pageList`:

```pug
- var posts = (app.pageList && app.pageList.posts) || []

if posts.length
    ul
        each post in posts
            li
                a(href=post.href) #{ post.title }
```

`app.pageList` exists only when the config names a directory, and a list only for a configured key, so guard it as above instead of assuming it.

## ⚙️ Configuration

`config/simple-page-list.yaml` in your site. The file is optional; without it, or without `page_path` and `page_paths`, the plugin adds nothing.

| Key | Default | Meaning |
|---|---|---|
| `page_path` | (none) | One directory, such as `/posts`. `app.pageList` is one list of its pages. |
| `page_paths` | (none) | Several directories. `app.pageList` is an object with one list per entry. |
| `page_paths[]` as text | | The path of the directory. Its list is named after the last folder: `/recipes/lunch` gives `app.pageList.lunch`. |
| `page_paths[].path` | (required) | The path, when the entry is a mapping. |
| `page_paths[].key` | last folder of `path` | The name of the list: `app.pageList.<key>`. |
| `page_paths[].sortBy` | the top-level `sortBy` | What orders this list. |
| `page_paths[].sortOrder` | the top-level `sortOrder` | The direction of this list. |
| `more_link_text` | `Read more` | The text of the "read more" link, in every entry as `moreLinkText`. |
| `sortBy` | `date` | What orders a list: `date`, or any other frontmatter key, such as `title`. |
| `sortOrder` | `descending` | `descending`: newest or highest first. `ascending`: oldest or lowest first. |
| `exclude_pages` | `[]` | Pages to leave out of every list, each by its `href`, such as `/posts/index.html`. |

With both `page_path` and `page_paths` set, `page_paths` counts and `page_path` is not used. A `page_paths` without entries (`page_paths: []`) gives an empty object.

```yaml
page_paths:
    - /recipes/lunch
    - /recipes/breakfast
    - path: /blog
      key: blogPosts
      sortBy: title
      sortOrder: ascending
sortBy: date
sortOrder: descending
more_link_text: Read more
exclude_pages:
    - /recipes/lunch/index.html
```

gives `app.pageList.lunch`, `app.pageList.breakfast` and `app.pageList.blogPosts`.

A value the plugin cannot use prints a [warning](#️-warnings) and the build goes on: an entry of `page_paths` or `exclude_pages` that cannot be read is left out, any other key keeps its default, a key the plugin does not know is ignored. A `sortOrder` that is neither `ascending` nor `descending` (also `asc` or `Ascending`) counts as `descending`. Two entries of `page_paths` with the same key give one list, the later entry's. An entry for `/` needs a `key`, because that path has no folder to name the list after.

The file is looked up in the config folder as Nera passes it to the plugin (`app.folders.config`), `config/` by default, and only there: when a build uses another config folder, a `simple-page-list.yaml` in `config/` is not read.

The file the package ships, and `nera add` copies:

```yaml
# Default configuration for @nera-static/plugin-simple-page-list.
#
# This file is documentation and a starting point. The plugin reads
# config/simple-page-list.yaml from YOUR project root, not from this package:
# copy this file there and edit it. Without the file, or without page_path
# and page_paths, the plugin lists nothing.

# Option 1: one directory. app.pageList is one list of its pages.
#
# page_path: /posts

# Option 2: several directories. app.pageList holds one list per entry,
# named after the last folder of its path (app.pageList.posts) or after its
# `key`. An entry is a path, or a mapping with `path` and optionally `key`,
# `sortBy` and `sortOrder`. With both options set, this one counts.
page_paths:
    - /posts

# Text of the "read more" link of every listed page.
more_link_text: Read more

# What orders a list: `date`, or any other frontmatter key, such as `title`.
sortBy: date

# `descending` (newest or highest first) or `ascending`.
sortOrder: descending

# Pages to leave out of every list, by their href.
#
# exclude_pages:
#     - /posts/index.html
```

It lists `/posts`, so the posts of a blog show up as `app.pageList.posts` at once.

## Which pages are in a list

Every page **below** the path, at any depth: `/blog` lists `/blog/post.html` and `/blog/2024/post.html`. The path is matched at a folder boundary, so `/blog` lists neither the section's own page `/blog.html` nor anything in `/my/blog-archive/`. An index page inside the directory (`/blog/index.html`) is listed; name it in `exclude_pages` to leave it out. A trailing slash in the path does not matter, and `/` lists every page of the site.

`exclude_pages` compares the whole `href` as Nera writes it: `/blog/index.html`, with the leading slash and `.html`.

A page without a `layout` is listed as well, although Nera writes no file for it, so its link leads nowhere. Keep such pages (content fragments, drafts) out of a listed directory, or name them in `exclude_pages`.

A page can be in several lists: `/blog` and `/blog/2024` both hold `/blog/2024/post.html`.

## Order of a list

1.  With `sortBy: date`, by the page's date (see [Dates](#dates)): newest first with `sortOrder: descending`, oldest first with `ascending`. Pages without a date the plugin can read come last in both directions.
2.  With any other `sortBy`, by the value the pages give that frontmatter key: lowest first with `ascending`, highest first with `descending`. Numbers, and whatever reads as a number (text such as `"10"`, `true` as 1 and `false` as 0, an empty text as 0), compare by size and come before all other text. Text compares character by character by its code: capitals before lowercase letters (`Zeta` before `alpha`), and letters such as `ü` after `z`. A page without the key, or with an empty value (`weight:`), comes last in both directions.
3.  What is still equal is ordered by `href`, so by file name, in both directions.

This is the order every Nera plugin that sorts by a frontmatter key uses (`byValue` of `@nera-static/plugin-utils`).

The order does not depend on the time zone of the machine that builds, and it is the same for every order in which the files are read from disk.

## Dates

A page's date is the first of these frontmatter keys that holds a date: `date`, `datePublished`, `published`. A page with none of them gets `createdAt`, which Nera sets itself: from `createdAt` in the frontmatter, else from the time the file was created. That time is the same for every file in a fresh checkout, such as a CI build, so give every listed page a `date`. A `createdAt` you write in the frontmatter follows the same rules as the other three keys: the forms below, UTC without an offset, a warning when it is no date.

Write a date as `2026-10-01`, or with a time as `2026-10-01 09:30` or `2026-10-01T09:30:00+02:00`. A time without an offset is read as UTC. Any other form (`1.10.2026`, `October 1, 2026`, `2026/10/01`), a number and a day that does not exist (`2026-02-30` in quotes) are no date: the build prints a [warning](#️-warnings), and the page is listed with the next key that holds a date, or as a page without one. The same goes for an offset without a colon (`+0200`, write `+02:00`), a lowercase `t` or `z`, and a year alone.

Every entry of a list carries that date as `date`, in milliseconds (see [Generated Output](#-generated-output)).

`true` and `false` under `date`, `datePublished` or `published` are flags, not dates: they are skipped without a warning, and the page is listed with the next key that holds a date, or with `createdAt`. A site that uses `published: true` as a flag is therefore not affected. The one exception is `date: true`: Nera copies it into `createdAt`, so such a page with no other date warns `ignoring createdAt true` and counts as one without a date.

## 🛠️ Template Publishing

```bash
npx nera-simple-page-list
```

copies one file:

```
theme/views/vendor/plugin-simple-page-list/
└── simple-page-list.pug
```

The destination is **theme-aware**: with a `theme/` folder (what `nera new` scaffolds) it is under `theme/views/`, and on an older site without one it is the root `views/vendor/plugin-simple-page-list/`.

Publishing **skips** when `…/vendor/plugin-simple-page-list/` already exists, so your edits are never overwritten, and so **upgrading the plugin never updates your published template**. The check is on the folder, not on the file: a template you deleted is not restored, and the command still exits 0. To pull in the current one, discarding your changes to it:

```bash
npx nera-simple-page-list --force
```

The template handles **both forms** of `app.pageList`: a flat list for `page_path`, and one labelled group per key for `page_paths`.

## 🎨 Styling

The class names follow BEM:

```css
.page-list { }
.page-list__title { }
/* with page_paths only */
.page-list__group { }
.page-list__group-title { }
.page-list__item { }
.page-list__header { }
.page-list__item-title { }
.page-list__link { }
.page-list__description { }
.page-list__footer { }
.page-list__more-link { }
```

These class names are a **public contract**. You style them from your own stylesheet, so renaming one is a breaking change and ships as a major version.

## 📊 Generated Output

With `page_path` the plugin adds one list to `app`:

```js
app.pageList = [
    {
        title: 'Delicious Pasta',
        description: 'A quick and easy pasta recipe.',
        href: '/posts/pasta.html',
        // …every other key of the page's meta, then:
        date: 1736899200000,
        moreLinkText: 'Read more',
    },
]
```

With `page_paths` it adds an object with one list per entry, in the order of the config file:

```js
app.pageList = {
    lunch: [{ title, href, date, moreLinkText /* … */ }],
    blogPosts: [],
}
```

Every configured key has a list, empty when its directory holds no page. Each entry is a copy of the page's `meta` (not its `content`) with two keys set by the plugin: `date`, the page's date in milliseconds since 1970-01-01 UTC as JavaScript's `new Date(entry.date)` takes it (`NaN` for a page without a date the plugin can read), and `moreLinkText`. `date` replaces the frontmatter's `date` in the entry. Without a `page_path` or `page_paths` there is no `app.pageList`.

For a flat list the template renders (line breaks added for reading):

```html
<section class="page-list">
    <h2 class="page-list__title">Recent Pages</h2>
    <article class="page-list__item">
        <header class="page-list__header">
            <h3 class="page-list__item-title"><a class="page-list__link" href="/posts/pasta.html">Delicious Pasta</a></h3>
        </header>
        <p class="page-list__description">A quick and easy pasta recipe.</p>
        <footer class="page-list__footer"><a class="page-list__more-link" href="/posts/pasta.html">Read more</a></footer>
    </article>
</section>
```

and for `page_paths` each list in a group, titled with its key:

```html
<section class="page-list">
    <h2 class="page-list__title">Recent Pages</h2>
    <div class="page-list__group">
        <h3 class="page-list__group-title">blogPosts</h3>
        <article class="page-list__item">
            <header class="page-list__header">
                <h3 class="page-list__item-title"><a class="page-list__link" href="/blog/hello.html">Hello World</a></h3>
            </header>
            <p class="page-list__description">Intro.</p>
            <footer class="page-list__footer"><a class="page-list__more-link" href="/blog/hello.html">Read more</a></footer>
        </article>
    </div>
</section>
```

The description appears only for a page that has one. A group without pages is left out, and when no list has a page the template renders nothing at all, no `<section>`.

## ⚠️ Warnings

Each problem prints one line and the build goes on:

```text
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: invalid page_path 5, ignoring it
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: invalid page_paths "/posts", ignoring it
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: ignoring page_paths[0], expected a path such as /posts, or a mapping with path
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: ignoring page_paths[0], expected a key, because the path "/" has no folder name to take it from
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: invalid page_paths[0].key true, using "posts"
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: invalid page_paths[0].sortBy 5, ignoring it
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: invalid page_paths[0].sortOrder "asc", using "descending"
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: page_paths[2] replaces page_paths[0], both have the key "posts"
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: invalid sortOrder "asc", using "descending"
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: invalid more_link_text 5, using "Read more"
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: invalid exclude_pages "/posts/index.html", using []
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: ignoring exclude_pages[0], expected the href of a page, such as /posts/index.html
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: ignoring unknown key "sort_by"
⚠️ plugin-simple-page-list: config/simple-page-list.yaml: expected a mapping at the top level, using defaults
⚠️ plugin-simple-page-list: /posts/pasta.html: ignoring date "15.01.2025", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z
⚠️ plugin-simple-page-list: /posts/soup.html: ignoring createdAt "January 15, 2025", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z
```

`page_paths[0]` is the first entry of the list, `page_paths[1]` the second. `page_paths` and `exclude_pages` are lists: write a single entry as a list with one item. The last two lines name the page whose frontmatter holds the date, and the key. Each appears once per page and build, and only for a page that is in a list. The `createdAt` line appears for a page that has no other date and whose frontmatter sets a `createdAt` that is no date; the page then counts as one without a date. A `createdAt` that only repeats an unreadable `date` (Nera copies it when the frontmatter sets none) is not named a second time; `date: true` and a `date` of blanks only (`date: "  "`) are named as `createdAt` (`ignoring createdAt true`, `ignoring createdAt "  "`), since the `date` itself is skipped silently and Nera copies it into `createdAt`. A `true` or `false` under `date`, `datePublished` or `published` prints nothing.

A `config/simple-page-list.yaml` that is no valid YAML stops the build with the parser's message.

## 🧩 Compatibility

-   **Nera**: v4.1.0 or later (the engine is `@nera-static/core` since 4.9; before that it was the cloned generator). The plugin uses nothing above the 4.x line. The root-absolute `include /vendor/…` needs v4.3.0 or later; the `theme/` folder layout of the examples, what `nera new` scaffolds, needs v4.6.0 or later.
-   **Node.js**: 22.12.0 or later is what the package declares (`engines`) and is tested on, the same floor as `@nera-static/core` since 4.17.0. The code still runs on Node 20 (20.19 and 20.20 were run; the publish command needs 20.11 or later), so a site on an older core and Node 20 keeps building; `npm install` prints an `EBADENGINE` warning there. Node 20 is past its end of life and not tested any more, so do not count on it for later releases.
-   **`@nera-static/plugin-utils`**: `^1.11.0`, which brings the shared config reader, logger, dates and the page-order rule (`orderDate`, `byValue`).
-   **Plugin API**: `getAppData()` writes `app.pageList`.

## 🧪 Development

```bash
npm install
npm test
npm run lint
```

`npm test` runs the suite once, `npm run test:watch` in watch mode. `npm run lint` runs [`nera-stan`](https://www.npmjs.com/package/@nera-static/stan), the Nera style check. The tests cover the config, which pages a path holds, the order of the lists for different orders of the input, the dates, the hook, the template (rendered with Pug), the publish command and throwaway sites built with the real `@nera-static/core` in a temp directory.

## 🤝 Contributing

See the [Nera contributing guide](https://github.com/seebaermichi/nera/blob/main/CONTRIBUTING.md) and the [style guide](https://nera.js.org/docs/style-guide/). For this repo: bump the version and update `CHANGELOG.md` in the same commit as the change, and treat the config keys, `app.pageList`, the template markup and its BEM class names as public contract, so changing any of them is a major release. Releases publish from CI on a pushed `v*` tag.

## 📦 License

MIT, see [LICENSE](LICENSE).
