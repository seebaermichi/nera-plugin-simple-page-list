// What the plugin writes to `app.pageList`: the pages of each configured
// directory, each as its `meta` with its date in milliseconds and the link
// label, ordered by date or by a frontmatter key and then by href. The
// order depends neither on the build machine's time zone nor on the order
// core hands the pages over in, which is the file system's.
//
// Runs on Node 20 too: no API newer than that in here.
import { byDate, pageDate, toDate } from '@nera-static/plugin-utils/dates'
import { byString } from '@nera-static/plugin-utils/sort'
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
 * The date a page is listed with: its published date (`date`,
 * `datePublished`, `published`; see `pageDate`), else `createdAt`, which
 * core fills from the frontmatter or from the file's birth time. Read as
 * UTC when it names no offset. A value that is no date warns and is not
 * used, `createdAt` included.
 *
 * @param {object} meta the page's `meta`
 * @param {{ warn?: (message: string) => void }} [options] where warnings go
 * @returns {Date | null} `null` for a page without a usable date
 */
export function listDate(meta, { warn = () => {} } = {}) {
    const published = pageDate(meta, 'published', { warn })
    if (published) return published

    const { createdAt } = meta
    const created = toDate(createdAt)
    if (created) return created

    // Without a `createdAt` in the frontmatter core copies `date` into it,
    // and `pageDate` has named that value already: one warning per value.
    const given = createdAt !== undefined && createdAt !== null
    if (given && createdAt !== meta.date) {
        const shown = createdAt instanceof Date ? 'an invalid date' : JSON.stringify(createdAt)
        warn(`${meta.href}: ignoring createdAt ${shown}, expected a date like 2026-10-01 or 2026-10-01T09:30:00Z`)
    }
    return null
}

// Two values of a frontmatter key as `<` orders them: numbers by size, text
// by character code, a missing value like ''.
function compareField(a, b) {
    const left = a ?? ''
    const right = b ?? ''

    if (left < right) return -1
    return left > right ? 1 : 0
}

/**
 * The comparator of one list. With `sortBy: date` the entries compare by
 * their date, those without one last in both directions; with any other
 * key by the value they hold under it. Entries that are still equal are
 * ordered by their own `href`, in both directions. An entry is a page's
 * flattened `meta`, so `byHref` would be wrong here: it reads a frontmatter
 * key `meta` before the entry's `href`.
 *
 * @param {{ sortBy: string, sortOrder: 'ascending' | 'descending' }} order
 * @returns {(a: object, b: object) => number} for `Array.prototype.sort`
 */
export function byListOrder({ sortBy, sortOrder }) {
    const descending = sortOrder === 'descending'
    const direction = descending ? -1 : 1
    const primary = sortBy === 'date'
        ? byDate((entry) => new Date(entry.date), { descending })
        : (a, b) => direction * compareField(a[sortBy], b[sortBy])

    return (a, b) => primary(a, b) || byString(a.href, b.href)
}

/**
 * `app.pageList` for a normalized config: with `page_paths` an object with
 * one list per entry, under its key; else with `page_path` one flat list;
 * `null` when the config names no directory, so the hook adds nothing.
 *
 * Each list holds the pages below its path that `exclude_pages` does not
 * name, each as a copy of its `meta` with `date` (milliseconds since 1970,
 * `NaN` without a usable date) and `moreLinkText`. A page's date is read
 * once per build, so a page warns once however many lists it is in, and a
 * page in no list never warns.
 *
 * @param {Array<{ meta: object }>} pagesData every page of the build
 * @param {ReturnType<typeof import('./config.js').normalizeConfig>} config
 * @param {{ warn?: (message: string) => void }} [options] where warnings go
 * @returns {object[] | Record<string, object[]> | null}
 */
export function pageList(pagesData, config, { warn } = {}) {
    const metas = pagesData.map((page) => page?.meta).filter(isPlainObject)
    const dates = new Map()
    const dateOf = (meta) => {
        if (!dates.has(meta)) dates.set(meta, listDate(meta, { warn }))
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
