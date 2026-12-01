import fs from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { $, buildSite, makeSite, readPublic } from '@nera-static/test-utils'
import { ROOT, VIEWS } from './helpers.js'

// End to end through core's real pipeline: a throwaway site loads this
// repo's index.js as a local plugin, carries the shipped view under
// views/vendor/plugin-simple-page-list/ as `npx nera-simple-page-list` puts
// it there, includes it in its layout, and `run()` builds it.

const ENTRY = path.join(ROOT, 'index.js')

const VENDOR = {
    'views/vendor/plugin-simple-page-list/simple-page-list.pug': fs.readFileSync(path.join(VIEWS, 'simple-page-list.pug'), 'utf-8'),
}

const SHIPPED_CONFIG = fs.readFileSync(path.join(ROOT, 'config/simple-page-list.yaml'), 'utf-8')

const markdown = (frontmatter, layout = true) => (
    ['---', ...(layout ? ['layout: layout.pug'] : []), ...frontmatter, '---', 'Text', ''].join('\n')
)

const LAYOUT = [
    'doctype html',
    'html',
    '    body',
    '        main!= content',
    '        aside',
    '            include /vendor/plugin-simple-page-list/simple-page-list',
].join('\n')

const PAGES = {
    'pages/index.md': markdown(['title: Home']),
    'pages/posts.md': markdown(['title: All posts', 'date: 2030-01-01']),
    // Unquoted, quoted with a time, with an offset: all read as UTC.
    'pages/posts/first.md': markdown(['title: First', 'description: The first post', 'date: 2024-01-01']),
    'pages/posts/second.md': markdown(['title: Second', 'date: "2024-01-02 23:30"']),
    'pages/posts/third.md': markdown(['title: Third', 'date: 2024-01-03T01:00:00+02:00']),
    'pages/posts/same-day.md': markdown(['title: Same day', 'date: 2024-01-01']),
    'pages/news/story.md': markdown(['title: Story', 'weight: 2', 'date: 2024-02-01']),
    'pages/news/older.md': markdown(['title: Older', 'weight: 1', 'date: 2023-02-01']),
    'pages/news/index.md': markdown(['title: News', 'weight: 0']),
}

/** The links of the list on the page at `rel`, as `[href, text]`, per group title (`''` for a flat list). */
function lists(root, rel) {
    const page = $(readPublic(root, rel))
    const links = (scope) => page(scope).find('.page-list__link').map((_, el) => [[page(el).attr('href'), page(el).text()]]).get()
    const groups = page('.page-list__group')

    if (!groups.length) return { '': links('.page-list') }
    return Object.fromEntries(groups.map((_, el) => [[page(el).find('.page-list__group-title').text(), links(el)]]).get())
}

describe('a site with the shipped config/simple-page-list.yaml', () => {
    let root
    let warnings

    beforeAll(async () => {
        root = makeSite({
            plugins: { 'simple-page-list': ENTRY },
            files: { ...VENDOR, ...PAGES, 'config/simple-page-list.yaml': SHIPPED_CONFIG, 'views/layout.pug': LAYOUT },
        })
        warnings = (await buildSite(root)).warnings
    }, 60_000)

    it('builds without warnings', () => {
        expect(warnings).toEqual([])
    })

    it('renders the posts on every page, newest first, the posts of one day by href', () => {
        const expected = {
            posts: [
                ['/posts/second.html', 'Second'],
                ['/posts/third.html', 'Third'],
                ['/posts/first.html', 'First'],
                ['/posts/same-day.html', 'Same day'],
            ],
        }

        expect(lists(root, 'index.html')).toEqual(expected)
        expect(lists(root, 'posts/first.html')).toEqual(expected)
    })

    it('renders the markup the README documents', () => {
        const page = $(readPublic(root, 'index.html'))

        expect(page('.page-list__title').text()).toBe('Recent Pages')
        expect(page.html('.page-list__item:nth-of-type(3)').replace(/\s*\n\s*/g, '')).toBe(
            '<article class="page-list__item">' +
                '<header class="page-list__header">' +
                '<h3 class="page-list__item-title"><a class="page-list__link" href="/posts/first.html">First</a></h3>' +
                '</header>' +
                '<p class="page-list__description">The first post</p>' +
                '<footer class="page-list__footer"><a class="page-list__more-link" href="/posts/first.html">Read more</a></footer>' +
                '</article>',
        )
    })
})

describe('a site with several directories, its own order and a page left out', () => {
    let root
    let warnings

    beforeAll(async () => {
        root = makeSite({
            plugins: { 'simple-page-list': ENTRY },
            files: {
                ...VENDOR,
                ...PAGES,
                'pages/posts/german.md': markdown(['title: German', 'date: 15.01.2025']),
                'pages/posts/fragment.md': markdown(['title: Fragment', 'date: 2020-01-01'], false),
                'config/simple-page-list.yaml': [
                    'page_paths:',
                    '    - path: /news',
                    '      key: latest',
                    '      sortBy: weight',
                    '      sortOrder: ascending',
                    '    - /posts',
                    'more_link_text: Weiterlesen',
                    'exclude_pages:',
                    '    - /news/index.html',
                    '',
                ].join('\n'),
                'views/layout.pug': LAYOUT,
            },
        })
        warnings = (await buildSite(root)).warnings
    }, 60_000)

    it('warns about the one date it cannot read and builds on', () => {
        expect(warnings).toEqual([
            '⚠️ plugin-simple-page-list: /posts/german.html: ignoring date "15.01.2025", ' +
                'expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    it('renders one group per directory, in the order of the config, each in its own order', () => {
        expect(lists(root, 'index.html')).toEqual({
            latest: [
                ['/news/older.html', 'Older'],
                ['/news/story.html', 'Story'],
            ],
            posts: [
                ['/posts/second.html', 'Second'],
                ['/posts/third.html', 'Third'],
                ['/posts/first.html', 'First'],
                ['/posts/same-day.html', 'Same day'],
                // A page without a layout is listed, though Nera writes no file for it.
                ['/posts/fragment.html', 'Fragment'],
                // No date the plugin can read: last.
                ['/posts/german.html', 'German'],
            ],
        })
        expect(fs.existsSync(path.join(root, 'public/posts/fragment.html'))).toBe(false)
    })

    it('labels the links from the config', () => {
        const page = $(readPublic(root, 'index.html'))

        expect(page('.page-list__more-link').first().text()).toBe('Weiterlesen')
    })
})

describe('a site with page_path', () => {
    let root
    let warnings

    beforeAll(async () => {
        root = makeSite({
            plugins: { 'simple-page-list': ENTRY },
            files: {
                ...VENDOR,
                ...PAGES,
                'config/simple-page-list.yaml': 'page_path: /news\nsortOrder: ascending\n',
                'views/layout.pug': LAYOUT,
            },
        })
        warnings = (await buildSite(root)).warnings
    }, 60_000)

    it('builds without warnings and renders one flat list, oldest first, the undated page last', () => {
        expect(warnings).toEqual([])
        expect(lists(root, 'index.html')[''].map(([href]) => href)).toEqual([
            '/news/older.html',
            '/news/story.html',
            '/news/index.html',
        ])
    })
})

describe('a site without config/simple-page-list.yaml', () => {
    let root
    let warnings

    beforeAll(async () => {
        root = makeSite({
            plugins: { 'simple-page-list': ENTRY },
            files: { ...VENDOR, ...PAGES, 'views/layout.pug': LAYOUT },
        })
        warnings = (await buildSite(root)).warnings
    }, 60_000)

    it('builds without warnings and renders no list', () => {
        const page = $(readPublic(root, 'index.html'))

        expect(warnings).toEqual([])
        expect(page('.page-list')).toHaveLength(0)
        expect(page('main').text()).toContain('Text')
    })
})
