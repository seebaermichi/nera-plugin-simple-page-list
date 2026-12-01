import { beforeEach, describe, expect, it } from 'vitest'
import { createLogger } from '@nera-static/plugin-utils/log'
import { captureConsole, tempDir, writeFiles } from '@nera-static/test-utils'
import { defaults, keyOfPath, loadConfig, normalizeConfig } from '../src/config.js'

// The plugin's own logger, so the warnings read exactly as a build prints them.
const { warn } = createLogger('plugin-simple-page-list')
const normalize = (raw) => normalizeConfig(raw, { warn })

const PREFIX = '⚠️ plugin-simple-page-list: config/simple-page-list.yaml: '

/** One normalized entry of `page_paths`, with the default order. */
const entry = (path, key, order = {}) => ({ path, key, sortBy: 'date', sortOrder: 'descending', ...order })

let warnings

beforeEach(() => {
    warnings = captureConsole('warn')
})

describe('normalizeConfig', () => {
    it('returns the defaults for an empty or missing config', () => {
        expect(normalize({})).toEqual(defaults())
        expect(normalize(null)).toEqual(defaults())
        expect(normalize(undefined)).toEqual(defaults())
        expect(warnings()).toEqual([])
    })

    it('defaults to no directory, newest first, and the label the README documents', () => {
        expect(defaults()).toEqual({
            page_path: null,
            page_paths: null,
            more_link_text: 'Read more',
            sortBy: 'date',
            sortOrder: 'descending',
            exclude_pages: [],
        })
    })

    it('takes every key', () => {
        expect(normalize({
            page_path: '/posts',
            page_paths: ['/blog'],
            more_link_text: 'Weiterlesen',
            sortBy: 'title',
            sortOrder: 'ascending',
            exclude_pages: ['/blog/index.html'],
        })).toEqual({
            page_path: '/posts',
            page_paths: [entry('/blog', 'blog', { sortBy: 'title', sortOrder: 'ascending' })],
            more_link_text: 'Weiterlesen',
            sortBy: 'title',
            sortOrder: 'ascending',
            exclude_pages: ['/blog/index.html'],
        })
        expect(warnings()).toEqual([])
    })

    it('treats a key that is present but empty like an absent one', () => {
        expect(normalize({
            page_path: null,
            page_paths: null,
            more_link_text: null,
            sortBy: null,
            sortOrder: null,
            exclude_pages: null,
        })).toEqual(defaults())
        expect(warnings()).toEqual([])
    })

    it('trims page_path, sortBy and the hrefs of exclude_pages, and keeps more_link_text as written', () => {
        expect(normalize({
            page_path: ' /posts ',
            sortBy: ' title ',
            exclude_pages: [' /posts/index.html '],
            more_link_text: ' more ',
        })).toMatchObject({
            page_path: '/posts',
            sortBy: 'title',
            exclude_pages: ['/posts/index.html'],
            more_link_text: ' more ',
        })
        expect(warnings()).toEqual([])
    })

    it('warns about a page_path that is no text and lists nothing for it', () => {
        for (const value of [5, true, '', '  ', ['/posts'], { path: '/posts' }]) {
            expect(normalize({ page_path: value }).page_path).toBeNull()
        }
        expect(warnings()).toEqual(
            ['5', 'true', '""', '"  "', '["/posts"]', '{"path":"/posts"}'].map(
                (shown) => `${PREFIX}invalid page_path ${shown}, ignoring it`,
            ),
        )
    })

    it('warns about a more_link_text or sortBy that is no text and keeps the default', () => {
        expect(normalize({ more_link_text: 5, sortBy: ['title'] })).toEqual(defaults())
        expect(normalize({ more_link_text: '', sortBy: 0 })).toEqual(defaults())
        expect(warnings()).toEqual([
            `${PREFIX}invalid more_link_text 5, using "Read more"`,
            `${PREFIX}invalid sortBy ["title"], using "date"`,
            `${PREFIX}invalid more_link_text "", using "Read more"`,
            `${PREFIX}invalid sortBy 0, using "date"`,
        ])
    })

    // 2.3.3 read everything but `ascending` as descending, silently.
    it('warns about a sortOrder that is no direction and orders descending', () => {
        for (const value of ['asc', 'Ascending', 'desc', '', 1, true]) {
            expect(normalize({ sortOrder: value }).sortOrder).toBe('descending')
        }
        expect(warnings()).toEqual(
            ['"asc"', '"Ascending"', '"desc"', '""', '1', 'true'].map(
                (shown) => `${PREFIX}invalid sortOrder ${shown}, using "descending"`,
            ),
        )
    })

    it('warns about an exclude_pages that is no list, and about an entry that is no text', () => {
        expect(normalize({ exclude_pages: '/posts/index.html' }).exclude_pages).toEqual([])
        expect(normalize({ exclude_pages: ['/a.html', 5, null, '', '/b.html'] }).exclude_pages).toEqual(['/a.html', '/b.html'])
        expect(warnings()).toEqual([
            `${PREFIX}invalid exclude_pages "/posts/index.html", using []`,
            `${PREFIX}ignoring exclude_pages[1], expected the href of a page, such as /posts/index.html`,
            `${PREFIX}ignoring exclude_pages[2], expected the href of a page, such as /posts/index.html`,
            `${PREFIX}ignoring exclude_pages[3], expected the href of a page, such as /posts/index.html`,
        ])
    })

    it('warns about an unknown key and ignores it', () => {
        expect(normalize({ sort_by: 'title', constructor: 'y', sortBy: 'weight' })).toEqual({
            ...defaults(),
            sortBy: 'weight',
        })
        expect(warnings()).toEqual([
            `${PREFIX}ignoring unknown key "sort_by"`,
            `${PREFIX}ignoring unknown key "constructor"`,
        ])
    })

    it('warns about a file whose top level is no mapping and uses the defaults', () => {
        expect(normalize(['/posts'])).toEqual(defaults())
        expect(normalize('/posts')).toEqual(defaults())
        expect(warnings()).toEqual([
            `${PREFIX}expected a mapping at the top level, using defaults`,
            `${PREFIX}expected a mapping at the top level, using defaults`,
        ])
    })

    it('hands out a fresh copy of the defaults every time', () => {
        const first = defaults()
        first.exclude_pages.push('/x.html')
        first.sortBy = 'changed'

        expect(defaults()).toMatchObject({ exclude_pages: [], sortBy: 'date' })
        expect(normalize({})).toMatchObject({ exclude_pages: [], sortBy: 'date' })
    })
})

describe('page_paths', () => {
    const paths = (value, rest = {}) => normalize({ page_paths: value, ...rest }).page_paths

    it('names a text entry after the last folder of its path', () => {
        expect(paths(['/posts', '/recipes/lunch/', 'news', ' /a/b '])).toEqual([
            entry('/posts', 'posts'),
            entry('/recipes/lunch/', 'lunch'),
            entry('news', 'news'),
            entry('/a/b', 'b'),
        ])
        expect(warnings()).toEqual([])
    })

    it('takes key, sortBy and sortOrder from a mapping entry', () => {
        expect(paths([
            { path: '/blog', key: 'blogPosts', sortBy: 'title', sortOrder: 'ascending' },
            { path: '/news' },
            { path: '/', key: ' all ' },
            { path: '/blog/2024', key: 2024, sortBy: ' weight ' },
        ])).toEqual([
            entry('/blog', 'blogPosts', { sortBy: 'title', sortOrder: 'ascending' }),
            entry('/news', 'news'),
            entry('/', 'all'),
            entry('/blog/2024', '2024', { sortBy: 'weight' }),
        ])
        expect(warnings()).toEqual([])
    })

    it('gives an entry the top-level sortBy and sortOrder where it sets none, wherever they stand in the file', () => {
        expect(normalize({
            page_paths: ['/a', { path: '/b', sortBy: 'title' }, { path: '/c', sortOrder: 'descending' }],
            sortBy: 'weight',
            sortOrder: 'ascending',
        }).page_paths).toEqual([
            entry('/a', 'a', { sortBy: 'weight', sortOrder: 'ascending' }),
            entry('/b', 'b', { sortBy: 'title', sortOrder: 'ascending' }),
            entry('/c', 'c', { sortBy: 'weight', sortOrder: 'descending' }),
        ])
        expect(paths([{ path: '/a', sortBy: null, sortOrder: null }], { sortBy: 'weight' })).toEqual([
            entry('/a', 'a', { sortBy: 'weight' }),
        ])
        expect(warnings()).toEqual([])
    })

    it('is an empty list, not absent, when the file lists no entry', () => {
        expect(paths([])).toEqual([])
        expect(warnings()).toEqual([])
    })

    it('warns about a page_paths that is no list and counts it as absent', () => {
        expect(paths('/posts')).toBeNull()
        expect(paths({ path: '/posts' })).toBeNull()
        expect(warnings()).toEqual([
            `${PREFIX}invalid page_paths "/posts", ignoring it`,
            `${PREFIX}invalid page_paths {"path":"/posts"}, ignoring it`,
        ])
    })

    it('warns about an entry that is neither a path nor a mapping with path and leaves it out', () => {
        expect(paths([null, 5, '', ['/a'], {}, { path: 5 }, { key: 'x' }, '/ok'])).toEqual([entry('/ok', 'ok')])
        expect(warnings()).toEqual([0, 1, 2, 3, 4, 5, 6].map((index) => (
            `${PREFIX}ignoring page_paths[${index}], expected a path such as /posts, or a mapping with path`
        )))
    })

    // 2.3.3 listed such an entry as `app.pageList.undefined`.
    it('warns about an entry for / without a key and leaves it out', () => {
        expect(paths(['/', { path: '//' }])).toEqual([])
        expect(warnings()).toEqual([
            `${PREFIX}ignoring page_paths[0], expected a key, because the path "/" has no folder name to take it from`,
            `${PREFIX}ignoring page_paths[1], expected a key, because the path "//" has no folder name to take it from`,
        ])
    })

    it('warns about a key that is neither text nor a number and names the list after the path', () => {
        expect(paths([{ path: '/blog', key: ['x'] }, { path: '/news', key: '' }, { path: '/a', key: true }])).toEqual([
            entry('/blog', 'blog'),
            entry('/news', 'news'),
            entry('/a', 'a'),
        ])
        expect(warnings()).toEqual([
            `${PREFIX}invalid page_paths[0].key ["x"], using "blog"`,
            `${PREFIX}invalid page_paths[1].key "", using "news"`,
            `${PREFIX}invalid page_paths[2].key true, using "a"`,
        ])
    })

    it('warns about an entry sortBy that is no text and uses the top-level one', () => {
        expect(paths([{ path: '/a', sortBy: 5 }, { path: '/b', sortBy: '' }], { sortBy: 'title' })).toEqual([
            entry('/a', 'a', { sortBy: 'title' }),
            entry('/b', 'b', { sortBy: 'title' }),
        ])
        expect(warnings()).toEqual([
            `${PREFIX}invalid page_paths[0].sortBy 5, ignoring it`,
            `${PREFIX}invalid page_paths[1].sortBy "", ignoring it`,
        ])
    })

    // As 2.3.3: an entry's own sortOrder that is not `ascending` orders
    // descending, whatever the top-level sortOrder says.
    it('warns about an entry sortOrder that is no direction and orders that list descending', () => {
        const entries = [{ path: '/a', sortOrder: 'asc' }, { path: '/b', sortOrder: 5 }, { path: '/c', sortOrder: '' }]

        expect(paths(entries, { sortOrder: 'ascending' })).toEqual([
            entry('/a', 'a', { sortOrder: 'descending' }),
            entry('/b', 'b', { sortOrder: 'descending' }),
            entry('/c', 'c', { sortOrder: 'descending' }),
        ])
        expect(warnings()).toEqual([
            `${PREFIX}invalid page_paths[0].sortOrder "asc", using "descending"`,
            `${PREFIX}invalid page_paths[1].sortOrder 5, using "descending"`,
            `${PREFIX}invalid page_paths[2].sortOrder "", using "descending"`,
        ])
    })

    it('warns about an unknown key of an entry and ignores it', () => {
        expect(paths([{ path: '/a', sort_by: 'title', exclude: [] }])).toEqual([entry('/a', 'a')])
        expect(warnings()).toEqual([
            `${PREFIX}ignoring unknown key page_paths[0]."sort_by"`,
            `${PREFIX}ignoring unknown key page_paths[0]."exclude"`,
        ])
    })

    it('keeps one list for a key that two entries share: the later entry, at the place of the first', () => {
        expect(paths(['/blog', '/news', { path: '/archive', key: 'blog', sortBy: 'title' }])).toEqual([
            entry('/archive', 'blog', { sortBy: 'title' }),
            entry('/news', 'news'),
        ])
        expect(warnings()).toEqual([
            `${PREFIX}page_paths[2] replaces page_paths[0], both have the key "blog"`,
        ])
    })
})

describe('keyOfPath', () => {
    it.each([
        ['/posts', 'posts'],
        ['/recipes/lunch', 'lunch'],
        ['/recipes/lunch//', 'lunch'],
        ['posts', 'posts'],
        ['/', undefined],
        ['', undefined],
    ])('%s → %s', (dir, key) => {
        expect(keyOfPath(dir)).toBe(key)
    })
})

describe('loadConfig', () => {
    const site = (files) => writeFiles(tempDir('simple-page-list-config-'), files)

    it('reads config/simple-page-list.yaml below cwd', () => {
        const cwd = site({ 'config/simple-page-list.yaml': 'page_path: /posts\nsortBy: title\n' })

        expect(loadConfig({ cwd, warn })).toEqual({ ...defaults(), page_path: '/posts', sortBy: 'title' })
        expect(warnings()).toEqual([])
    })

    // The 2-space form the README showed up to 2.3.3.
    it('reads a nested list entry in either indentation', () => {
        const cwd = site({
            'config/simple-page-list.yaml': 'page_paths:\n  - /blog\n  - path: /news\n    key: latest\n    sortOrder: ascending\n',
        })

        expect(loadConfig({ cwd, warn }).page_paths).toEqual([
            entry('/blog', 'blog'),
            entry('/news', 'latest', { sortOrder: 'ascending' }),
        ])
        expect(warnings()).toEqual([])
    })

    it.each([
        ['is missing', {}],
        ['is empty', { 'config/simple-page-list.yaml': '' }],
        ['holds only comments', { 'config/simple-page-list.yaml': '# page_path: /posts\n' }],
    ])('returns the defaults, silently, when the file %s', (label, files) => {
        expect(loadConfig({ cwd: site(files), warn })).toEqual(defaults())
        expect(warnings()).toEqual([])
    })

    it('reads the file from app.folders.config, and only from there', () => {
        const cwd = site({
            'settings/simple-page-list.yaml': 'page_path: /moved\n',
            'config/simple-page-list.yaml': 'page_path: /left-behind\n',
        })

        expect(loadConfig({ cwd, app: { folders: { config: 'settings' } }, warn }).page_path).toBe('/moved')
        expect(loadConfig({ cwd, app: { folders: { config: 'other' } }, warn })).toEqual(defaults())
        expect(warnings()).toEqual([])
    })

    it('throws on YAML that does not parse, so the build stops', () => {
        const cwd = site({ 'config/simple-page-list.yaml': 'page_paths: [unclosed\n' })

        expect(() => loadConfig({ cwd, warn })).toThrow()
    })
})
