// @nera-static/plugin-simple-page-list — lists of the pages of one or more
// directories, for blog indexes, news sections and overviews.
//
// `getAppData` reads config/simple-page-list.yaml from the site (the
// directories, the order, the link label, the pages to leave out) and writes
// `app.pageList`: one ordered list for `page_path`, one list per directory
// for `page_paths`. The shipped template renders either. The hook is
// synchronous; the work lives in src/.
import { createLogger } from '@nera-static/plugin-utils/log'
import { loadConfig } from './src/config.js'
import { pageList } from './src/page-list.js'

const log = createLogger('plugin-simple-page-list')

/**
 * Adds `pageList` to `app`, keeping everything else of it. Without a
 * `page_path` or `page_paths` in the config, `app` is returned as it came.
 *
 * @param {{ app?: object, pagesData?: Array<{ content: string, meta: object }> }} [data]
 * @returns {object} the new `app`
 */
export function getAppData({ app = {}, pagesData = [] } = {}) {
    const config = loadConfig({ app, warn: log.warn })
    const list = pageList(Array.isArray(pagesData) ? pagesData : [], config, { warn: log.warn })

    return list === null ? app : { ...app, pageList: list }
}
