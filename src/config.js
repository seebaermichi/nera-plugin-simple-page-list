// The plugin's config: config/simple-page-list.yaml in the site, the
// directories to list and how to order them. The readers of
// @nera-static/plugin-utils/config merge the file over defaults() and warn
// about an unknown key or a bad value rather than failing the build: a bad
// entry of a list is left out, any other bad value keeps its default.
import { createConfigReader, loadPluginConfig } from '@nera-static/plugin-utils/config'
import { isPlainObject, isText } from '@nera-static/plugin-utils/values'

/** The config file's name in the site's config folder, without `.yaml`. */
export const CONFIG_NAME = 'simple-page-list'

/** The config file as the site owner knows it, the prefix of every config warning. */
export const CONFIG_FILE = `config/${CONFIG_NAME}.yaml`

/** The directions a list can be ordered in, the default first. */
export const SORT_ORDERS = Object.freeze(['descending', 'ascending'])

// No directory at all: a site without the file gets no `app.pageList`.
const DEFAULTS = Object.freeze({
    page_path: null,
    page_paths: null,
    more_link_text: 'Read more',
    sortBy: 'date',
    sortOrder: SORT_ORDERS[0],
    exclude_pages: [],
})

const ENTRY_KEYS = ['path', 'key', 'sortBy', 'sortOrder']

/**
 * The name a directory's list gets when its entry names none: the last
 * segment of the path (`/recipes/lunch/` → `lunch`).
 *
 * @param {string} dir
 * @returns {string | undefined} `undefined` for `/`, which has no segment
 */
export function keyOfPath(dir) {
    return dir.split('/').filter(Boolean).pop()
}

// The key of an entry: its own `key` (text, or a number such as `2024`,
// as text), else the path's last segment.
function readEntryKey(key, path, where, reader) {
    const fromPath = keyOfPath(path)

    if (key === undefined || key === null) return fromPath
    if (isText(key)) return key.trim()
    if (typeof key === 'number' && Number.isFinite(key)) return String(key)
    return reader.bad(`${where}.key`, key, fromPath)
}

// An entry's own `sortBy`, `undefined` where it leaves it to the top level.
function readEntrySortBy(value, where, reader) {
    if (value === undefined || value === null) return undefined
    return isText(value) ? value.trim() : reader.bad(`${where}.sortBy`, value, undefined)
}

// An entry's own `sortOrder`, `undefined` where it leaves it to the top
// level. A value that is no direction counts as descending, as it always did.
function readEntrySortOrder(value, where, reader) {
    if (value === undefined || value === null) return undefined
    return SORT_ORDERS.includes(value) ? value : reader.bad(`${where}.sortOrder`, value, SORT_ORDERS[0])
}

// One entry of `page_paths` as `{ path, key, sortBy, sortOrder }`, or
// `null` for an entry that cannot be used. A text entry is its path.
function readEntry(raw, where, reader) {
    const entry = isText(raw) ? { path: raw } : raw
    if (!isPlainObject(entry) || !isText(entry.path)) {
        reader.ignore(where, 'a path such as /posts, or a mapping with path')
        return null
    }
    for (const name of Object.keys(entry)) {
        if (!ENTRY_KEYS.includes(name)) reader.unknown(`${where}.`, name)
    }

    const path = entry.path.trim()
    const key = readEntryKey(entry.key, path, where, reader)
    if (key === undefined) {
        reader.ignore(where, `a key, because the path ${reader.show(path)} has no folder name to take it from`)
        return null
    }
    return {
        path,
        key,
        sortBy: readEntrySortBy(entry.sortBy, where, reader),
        sortOrder: readEntrySortOrder(entry.sortOrder, where, reader),
    }
}

const READERS = {
    // The one directory of a flat list: trimmed text.
    page_path: (value, current, reader) => (
        isText(value) ? value.trim() : reader.bad('page_path', value, current)
    ),

    // The directories of a grouped list. Two entries with the same key give
    // one list, the later entry's, at the place of the first.
    page_paths(value, current, reader) {
        if (!Array.isArray(value)) return reader.bad('page_paths', value, current)

        const entries = new Map()
        value.forEach((raw, index) => {
            const where = `page_paths[${index}]`
            const entry = readEntry(raw, where, reader)
            if (!entry) return
            if (entries.has(entry.key)) {
                const earlier = entries.get(entry.key).where
                reader.warn(`${where} replaces ${earlier}, both have the key ${reader.show(entry.key)}`)
            }
            entries.set(entry.key, { where, entry })
        })
        return [...entries.values()].map(({ entry }) => entry)
    },

    // The link label, as written.
    more_link_text: (value, current, reader) => (
        isText(value) ? value : reader.bad('more_link_text', value, current)
    ),

    // The name of a frontmatter key: trimmed text.
    sortBy: (value, current, reader) => (
        isText(value) ? value.trim() : reader.bad('sortBy', value, current)
    ),

    sortOrder: (value, current, reader) => (
        SORT_ORDERS.includes(value) ? value : reader.bad('sortOrder', value, current)
    ),

    // The hrefs of pages to leave out of every list.
    exclude_pages(value, current, reader) {
        if (!Array.isArray(value)) return reader.bad('exclude_pages', value, current)

        return value.flatMap((href, index) => {
            if (isText(href)) return [href.trim()]
            reader.ignore(`exclude_pages[${index}]`, 'the href of a page, such as /posts/index.html')
            return []
        })
    },
}

/** The full default config, a fresh copy on every call. */
export function defaults() {
    return structuredClone(DEFAULTS)
}

/**
 * The config from a parsed config/simple-page-list.yaml: defaults() with
 * every valid key of `raw` over it, and every entry of `page_paths` with
 * the top-level `sortBy` and `sortOrder` where it sets none. Pure apart
 * from warnings; `normalizeConfig({})` is the full default config.
 *
 * @param {unknown} raw the parsed file (`{}` when it is missing)
 * @param {{ warn?: (message: string) => void }} [options] where warnings go
 * @returns {{
 *     page_path: string | null,
 *     page_paths: Array<{ path: string, key: string, sortBy: string, sortOrder: 'ascending' | 'descending' }> | null,
 *     more_link_text: string,
 *     sortBy: string,
 *     sortOrder: 'ascending' | 'descending',
 *     exclude_pages: string[],
 * }} `page_path` and `page_paths` are `null` when the file does not set them
 */
export function normalizeConfig(raw, { warn } = {}) {
    const config = createConfigReader({ file: CONFIG_FILE, defaults: DEFAULTS, readers: READERS, warn }).normalize(raw)

    if (config.page_paths) {
        config.page_paths = config.page_paths.map((entry) => ({
            ...entry,
            sortBy: entry.sortBy ?? config.sortBy,
            sortOrder: entry.sortOrder ?? config.sortOrder,
        }))
    }
    return config
}

/**
 * The site's config: config/simple-page-list.yaml below `cwd`, in
 * `app.folders.config` when the build uses another config folder. Called
 * inside the hook, not at module scope, so each build (and each test) sees
 * the current file.
 *
 * @param {{ cwd?: string, app?: object, warn?: (message: string) => void }} [options]
 * @returns {ReturnType<typeof normalizeConfig>}
 */
export function loadConfig({ cwd = process.cwd(), app, warn } = {}) {
    return normalizeConfig(loadPluginConfig(CONFIG_NAME, { cwd, app }), { warn })
}
