import { beforeEach, describe, expect, it } from 'vitest'
import { captureConsole, useSiteCwd } from '@nera-static/test-utils'
import * as plugin from '../index.js'
import { doc, hrefs, renderTemplate } from './helpers.js'

const PAGES = [
    doc('Post 1', '/posts/one.html', { description: 'desc', date: '2025-01-01' }),
    doc('Post 2', '/posts/two.html', { date: '2025-02-01' }),
    doc('Story', '/news/story.html'),
    doc('About', '/about.html'),
]

/** The hook's result for a site whose config/simple-page-list.yaml is `yaml` (`null`: no such file). */
function build(yaml, pagesData = PAGES, app = { name: 'MyApp' }) {
    useSiteCwd(yaml === null ? {} : { 'config/simple-page-list.yaml': yaml })
    return plugin.getAppData({ app, pagesData })
}

let warnings

beforeEach(() => {
    warnings = captureConsole('warn')
})

describe('plugin hooks', () => {
    it('exports the hook and nothing else', () => {
        expect(Object.keys(plugin)).toEqual(['getAppData'])
    })

    it('exports a synchronous hook, as core expects', () => {
        expect(plugin.getAppData.constructor.name).toBe('Function')
    })

    it('returns an app, with empty lists, when called without pages', () => {
        useSiteCwd({ 'config/simple-page-list.yaml': 'page_path: /posts\n' })

        expect(plugin.getAppData()).toEqual({ pageList: [] })
        expect(plugin.getAppData({})).toEqual({ pageList: [] })
        expect(plugin.getAppData({ pagesData: null })).toEqual({ pageList: [] })
        expect(plugin.getAppData({ pagesData: 'pages' })).toEqual({ pageList: [] })
    })

    // The fleet's hook signature destructures its argument; core always
    // passes the object.
    it('throws a TypeError when called with null', () => {
        expect(() => plugin.getAppData(null)).toThrow(TypeError)
    })
})

describe('getAppData', () => {
    it.each([
        ['there is no config file', null],
        ['the file is empty', ''],
        ['the file names no directory', 'more_link_text: more\nsortBy: title\n'],
    ])('returns the app it was given, without pageList, when %s', (label, yaml) => {
        const app = { name: 'MyApp' }

        expect(build(yaml, PAGES, app)).toBe(app)
        expect(warnings()).toEqual([])
    })

    it('leaves a pageList of the app alone when the config names no directory', () => {
        expect(build(null, PAGES, { pageList: 'mine' })).toEqual({ pageList: 'mine' })
    })

    it('writes a flat list for page_path, newest first, with the link label', () => {
        const app = { name: 'MyApp' }
        const result = build('page_path: /posts\nmore_link_text: more\n', PAGES, app)

        expect(result.name).toBe('MyApp')
        expect(app).toEqual({ name: 'MyApp' })
        expect(hrefs(result.pageList)).toEqual(['/posts/two.html', '/posts/one.html'])
        expect(result.pageList[1]).toMatchObject({ title: 'Post 1', description: 'desc', moreLinkText: 'more' })
        expect(result.pageList[1].date).toBe(Date.UTC(2025, 0, 1))
        expect(warnings()).toEqual([])
    })

    it('writes one list per directory for page_paths', () => {
        const { pageList } = build('page_paths:\n    - /posts\n    - path: /news\n      key: latest\n')

        expect(Object.keys(pageList)).toEqual(['posts', 'latest'])
        expect(hrefs(pageList.posts)).toEqual(['/posts/two.html', '/posts/one.html'])
        expect(hrefs(pageList.latest)).toEqual(['/news/story.html'])
        expect(warnings()).toEqual([])
    })

    it('leaves out the pages of exclude_pages', () => {
        const { pageList } = build('page_paths:\n    - /posts\nexclude_pages:\n    - /posts/one.html\n')

        expect(hrefs(pageList.posts)).toEqual(['/posts/two.html'])
    })

    it('orders by sortBy and sortOrder', () => {
        const { pageList } = build('page_path: /posts\nsortBy: title\nsortOrder: ascending\n')

        expect(hrefs(pageList)).toEqual(['/posts/one.html', '/posts/two.html'])
    })

    it('does not let a section page list itself', () => {
        const pages = [doc('Section', '/blog.html'), doc('Post', '/blog/post.html')]

        expect(hrefs(build('page_path: /blog/\n', pages).pageList)).toEqual(['/blog/post.html'])
    })

    it('reads the config on every call, not once per process', () => {
        expect(hrefs(build('page_path: /posts\n').pageList)).toHaveLength(2)
        expect(hrefs(build('page_path: /news\n').pageList)).toEqual(['/news/story.html'])
    })

    it('reads the file from app.folders.config', () => {
        useSiteCwd({
            'settings/simple-page-list.yaml': 'page_path: /news\n',
            'config/simple-page-list.yaml': 'page_path: /posts\n',
        })

        const result = plugin.getAppData({ app: { folders: { config: 'settings' } }, pagesData: PAGES })

        expect(hrefs(result.pageList)).toEqual(['/news/story.html'])
    })

    // 2.3.3 read config/ whatever the config folder was. A file left behind
    // there is not found, and a site without the file is no warning.
    it('does not read config/simple-page-list.yaml when app.folders.config names another folder', () => {
        useSiteCwd({ 'config/simple-page-list.yaml': 'page_path: /posts\n' })

        expect(plugin.getAppData({ app: { folders: { config: 'settings' } }, pagesData: PAGES })).not.toHaveProperty('pageList')
        expect(warnings()).toEqual([])
    })

    // 2.3.3 wrote `pageList: []` for a page_path of blanks only.
    it('adds no pageList for a page_path that is blank text, with a warning', () => {
        const app = { name: 'MyApp' }

        expect(build('page_path: "  "\n', PAGES, app)).toBe(app)
        expect(warnings()).toEqual([
            '⚠️ plugin-simple-page-list: config/simple-page-list.yaml: invalid page_path "  ", ignoring it',
        ])
    })

    // 2.3.3 gave such an entry NaN. Core fills createdAt from the file when
    // the frontmatter has neither a createdAt nor a date that counts.
    it('lists a page whose date is quoted empty text with its createdAt, without a warning', () => {
        const created = new Date('2025-03-01T10:00:00Z')
        const pages = [doc('Empty', '/posts/empty.html', { date: '', createdAt: created }), ...PAGES]
        const { pageList } = build('page_path: /posts\n', pages)

        expect(hrefs(pageList)).toEqual(['/posts/empty.html', '/posts/two.html', '/posts/one.html'])
        expect(pageList[0].date).toBe(created.getTime())
        expect(warnings()).toEqual([])
    })

    it('warns through the plugin logger about a createdAt it cannot read and lists the page last', () => {
        const pages = [doc('Worded', '/posts/a-worded.html', { createdAt: 'January 15, 2025' }), ...PAGES]
        const { pageList } = build('page_path: /posts\n', pages)

        expect(hrefs(pageList)).toEqual(['/posts/two.html', '/posts/one.html', '/posts/a-worded.html'])
        expect(pageList[2].date).toBeNaN()
        expect(warnings()).toEqual([
            '⚠️ plugin-simple-page-list: /posts/a-worded.html: ignoring createdAt "January 15, 2025", ' +
                'expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    it('does not change the pages it was given', () => {
        const before = structuredClone(PAGES)

        build('page_path: /posts\n')

        expect(PAGES).toEqual(before)
    })

    it('warns through the plugin logger about the config and about a date it cannot read', () => {
        const pages = [doc('German', '/posts/german.html', { date: '15.01.2025' }), ...PAGES]
        const { pageList } = build('page_path: /posts\nsort_by: title\nsortOrder: asc\n', pages)

        expect(hrefs(pageList)).toEqual(['/posts/two.html', '/posts/one.html', '/posts/german.html'])
        expect(warnings()).toEqual([
            '⚠️ plugin-simple-page-list: config/simple-page-list.yaml: ignoring unknown key "sort_by"',
            '⚠️ plugin-simple-page-list: config/simple-page-list.yaml: invalid sortOrder "asc", using "descending"',
            '⚠️ plugin-simple-page-list: /posts/german.html: ignoring date "15.01.2025", ' +
                'expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    it('warns about a published flag that is no date and lists the page by createdAt', () => {
        const pages = [
            doc('Flagged', '/posts/flagged.html', { published: true, createdAt: '2025-03-01' }),
            doc('Dated', '/posts/dated.html', { published: true, date: '2025-01-01' }),
        ]

        expect(hrefs(build('page_path: /posts\n', pages).pageList)).toEqual(['/posts/flagged.html', '/posts/dated.html'])
        expect(warnings()).toEqual([
            '⚠️ plugin-simple-page-list: /posts/flagged.html: ignoring published true, ' +
                'expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    // The chain a build runs: frontmatter → getAppData → template.
    it('gives the template what it renders, flat and grouped', () => {
        const link = (name, href, text) => `<a class="page-list__${name}" href="${href}">${text}</a>`
        const item = (title, href, description = '') => (
            '<article class="page-list__item"><header class="page-list__header">' +
                `<h3 class="page-list__item-title">${link('link', href, title)}</h3></header>` +
                description +
                `<footer class="page-list__footer">${link('more-link', href, 'Read more')}</footer>` +
                '</article>'
        )
        const posts = item('Post 2', '/posts/two.html') +
            item('Post 1', '/posts/one.html', '<p class="page-list__description">desc</p>')

        expect(renderTemplate(build('page_path: /posts\n').pageList)).toBe(
            `<section class="page-list"><h2 class="page-list__title">Recent Pages</h2>${posts}</section>`,
        )
        expect(renderTemplate(build('page_paths:\n    - /posts\n').pageList)).toBe(
            '<section class="page-list"><h2 class="page-list__title">Recent Pages</h2>' +
                `<div class="page-list__group"><h3 class="page-list__group-title">posts</h3>${posts}</div></section>`,
        )
        expect(renderTemplate(build(null).pageList)).toBe('')
    })
})
