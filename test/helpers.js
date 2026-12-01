import path from 'node:path'
import pug from 'pug'

export const ROOT = path.resolve(import.meta.dirname, '..')
export const VIEWS = path.join(ROOT, 'views')

/** Every file the plugin ships under views/, relative to it. */
export const TEMPLATES = ['simple-page-list.pug']

/**
 * The shipped template, rendered as it stands in the package.
 *
 * @param {unknown} pageList what the hook wrote to `app.pageList`
 * @returns {string}
 */
export function renderTemplate(pageList) {
    return pug.renderFile(path.join(VIEWS, 'simple-page-list.pug'), { app: { pageList } })
}

/**
 * One entry of `pagesData` as core hands it to the hook: a rendered page
 * at `href`.
 *
 * @param {string} title
 * @param {string} [href]
 * @param {object} [meta] more frontmatter, such as `date`; a key set to `undefined` is left out
 * @returns {{ content: string, meta: object }}
 */
export function doc(title, href, meta = {}) {
    const entry = {
        content: `<h1>${title}</h1>`,
        meta: { title, href, layout: 'layouts/default.pug', createdAt: '2024-01-01', ...meta },
    }
    for (const [key, value] of Object.entries(entry.meta)) {
        if (value === undefined) delete entry.meta[key]
    }
    return entry
}

/**
 * The hrefs of a list, in its order.
 *
 * @param {Array<{ href: string }>} list one list of `app.pageList`
 * @returns {string[]}
 */
export const hrefs = (list) => list.map((entry) => entry.href)
