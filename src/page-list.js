// What the plugin writes to `app.pageList`: the pages of each configured
// directory, each as its `meta` with its date in milliseconds and the link
// label, ordered by date or by a frontmatter key and then by href. The
// order depends neither on the build machine's time zone nor on the order
// core hands the pages over in, which is the file system's.
//
// Runs on Node 20 too: no API newer than that in here.
import { byDate, orderDate } from '@nera-static/plugin-utils/dates'
import { byString, byValue } from '@nera-static/plugin-utils/sort'
import { isPlainObject } from '@nera-static/plugin-utils/values'

// A path with one leading slash, no doubled and no trailing one; `/` is ''.
const tidyPath = (value) => `/${value}`.replace(/\/+/g, '/').replace(/\/$/, '')

/**
 * Whether the page at `href` lies in the directory `dir`, at any depth.
 * Anchored at a path segment: `/blog` holds `/blog/post.html`, but neither
 * `/blog.html`, the section's own page, nor `/my/blog-archive/post.html`.
 * `/` holds every page.
 *
 * @param {unknown} href the page's `meta.href`
 * @param {string} dir a configured path, with or without a trailing slash
 * @returns {boolean} `false` for a page without a text `href`
 */
export function isInPath(href, dir) {
    return typeof href === 'string' && tidyPath(href).startsWith(`${tidyPath(dir)}/`)
}

/**
 * The comparator of one list. With `sortBy: date` the entries compare by
 * their date, those without one last in both directions; with any other
 * key by the value they hold under it (`byValue`: numbers and numeric text
 * by size, then text, a missing value last in both directions). Entries
 * that are still equal are
 * ordered by their own `href`, in both directions. An entry is a page's
 * flattened `meta`, so `byHref` would be wrong here: it reads a frontmatter
 * key `meta` before the entry's `href`.
 *
 * @param {{ sortBy: string, sortOrder: 'ascending' | 'descending' }} order
 * @returns {(a: object, b: object) => number} for `Array.prototype.sort`
 */
export function byListOrder({ sortBy, sortOrder }) {
    const descending = sortOrder === 'descending'
    const primary = sortBy === 'date'
        ? byDate((entry) => new Date(entry.date), { descending })
        : byValue((entry) => entry[sortBy], { descending })

    return (a, b) => primary(a, b) || byString(a.href, b.href)
}

/**
 * `app.pageList` for a normalized config: with `page_paths` an object with
 * one list per entry, under its key; else with `page_path` one flat list;
 * `null` when the config names no directory, so the hook adds nothing.
 *
 * Each list holds the pages below its path that `exclude_pages` does not
 * name, each as a copy of its `meta` with `date` (milliseconds since 1970,
 * `NaN` without a usable date; see `orderDate`) and `moreLinkText`. A page's date is read
 * once per build, so a page warns once however many lists it is in, and a
 * page in no list never warns.
 *
 * @param {Array<{ meta: object }>} pagesData every page of the build
 * @param {ReturnType<typeof import('./config.js').normalizeConfig>} config
 * @param {{ warn?: (message: string) => void }} [options] where warnings go
 * @returns {object[] | Record<string, object[]> | null}
 */
export function pageList(pagesData, config, { warn = () => {} } = {}) {
    const metas = pagesData.map((page) => page?.meta).filter(isPlainObject)
    const dates = new Map()
    const dateOf = (meta) => {
        if (!dates.has(meta)) dates.set(meta, orderDate(meta, { warn }))
        return dates.get(meta)
    }

    const listOf = ({ path, sortBy, sortOrder }) => metas
        .filter((meta) => isInPath(meta.href, path) && !config.exclude_pages.includes(meta.href))
        .map((meta) => ({
            ...meta,
            date: dateOf(meta)?.getTime() ?? NaN,
            moreLinkText: config.more_link_text,
        }))
        .sort(byListOrder({ sortBy, sortOrder }))

    if (config.page_paths) {
        return Object.fromEntries(config.page_paths.map((entry) => [entry.key, listOf(entry)]))
    }
    if (config.page_path !== null) {
        return listOf({ path: config.page_path, sortBy: config.sortBy, sortOrder: config.sortOrder })
    }
    return null
}
