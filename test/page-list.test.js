import { describe, expect, it } from 'vitest'
import { defaults, normalizeConfig } from '../src/config.js'
import { byListOrder, isInPath, listDate, pageList } from '../src/page-list.js'
import { doc, hrefs } from './helpers.js'

/** A post `/posts/<name>.html`. */
const post = (name, meta) => doc(name, `/posts/${name}.html`, meta)

/** The flat list of /posts for `pages`, with more config keys, plus the warnings. */
function list(pages, config = {}) {
    const warnings = []
    const result = pageList(pages, normalizeConfig({ page_path: '/posts', ...config }), {
        warn: (message) => warnings.push(message),
    })
    return { result, warnings }
}

/** The names of the posts in the list, in its order, for every order of `pages` given. */
function names(pages, config) {
    const orders = [pages, pages.toReversed(), [...pages.slice(1), pages[0]]]
        .map((order) => hrefs(list(order, config).result).map((href) => href.slice('/posts/'.length, -'.html'.length)))

    expect(orders[1]).toEqual(orders[0])
    expect(orders[2]).toEqual(orders[0])
    return orders[0]
}

/** Two lists of /posts for `pages`, plus the warnings: a page in both warns once. */
function pageListOf(pages) {
    const warnings = []
    const config = normalizeConfig({ page_paths: ['/posts', { path: '/posts', key: 'again' }] })
    const result = pageList(pages, config, { warn: (message) => warnings.push(message) })
    return { result, warnings }
}

const DATE_WARNING = 'expected a date like 2026-10-01 or 2026-10-01T09:30:00Z'

describe('isInPath', () => {
    it.each([
        ['/blog/post.html', '/blog', true],
        ['/blog/2024/nested.html', '/blog', true],
        ['/blog/post.html', '/blog/', true],
        ['/blog/post.html', 'blog', true],
        ['/blog/post.html', '//blog//', true],
        ['/blog/2024/nested.html', '/blog/2024', true],
        ['/blog.html', '/blog', false],
        ['/my/blog-archive/x.html', '/blog', false],
        ['/company-blog/x.html', '/blog', false],
        ['/blog-archive.html', '/blog', false],
        ['/blog/post.html', '/blog/2024', false],
        ['/index.html', '/', true],
        ['/blog/post.html', '/', true],
        [undefined, '/blog', false],
        [null, '/', false],
        [5, '/', false],
    ])('%s in %s: %s', (href, dir, expected) => {
        expect(isInPath(href, dir)).toBe(expected)
    })
})

describe('listDate', () => {
    const iso = (meta) => listDate(meta)?.toISOString() ?? null

    it('reads date first, then datePublished, then published, then createdAt', () => {
        const all = { date: '2024-01-01', datePublished: '2024-01-02', published: '2024-01-03', createdAt: '2024-01-04' }

        expect(iso(all)).toBe('2024-01-01T00:00:00.000Z')
        expect(iso({ ...all, date: undefined })).toBe('2024-01-02T00:00:00.000Z')
        expect(iso({ published: '2024-01-03', createdAt: '2024-01-04' })).toBe('2024-01-03T00:00:00.000Z')
        expect(iso({ createdAt: '2024-01-04' })).toBe('2024-01-04T00:00:00.000Z')
        expect(iso({})).toBeNull()
    })

    it('reads a Date object, as core hands over an unquoted frontmatter date and a birth time', () => {
        expect(iso({ date: new Date('2025-01-15T00:00:00Z') })).toBe('2025-01-15T00:00:00.000Z')
        expect(iso({ createdAt: new Date('2025-01-15T10:20:30.400Z') })).toBe('2025-01-15T10:20:30.400Z')
    })

    it('reads a time without an offset as UTC, whatever the time zone of the machine', () => {
        expect(iso({ date: '2025-01-15 09:30' })).toBe('2025-01-15T09:30:00.000Z')
        expect(iso({ date: '2025-01-15T09:30:00' })).toBe('2025-01-15T09:30:00.000Z')
        expect(iso({ date: '2025-01-15T09:30:00+02:00' })).toBe('2025-01-15T07:30:00.000Z')
    })

    // 2.x read these: the German form on purpose, the others through `Date.parse`.
    it.each([
        ['15.01.2025'],
        ['1.10.2026'],
        ['January 15, 2025'],
        ['2025/01/15'],
        ['2025-1-5'],
        ['2025-02-30'],
        ['2025'],
        [1736899200000],
        [true],
    ])('takes %s for no date, warns, and goes on to createdAt', (value) => {
        const warnings = []
        const warn = (message) => warnings.push(message)

        expect(listDate({ href: '/posts/a.html', date: value }, { warn })).toBeNull()
        expect(listDate({ href: '/posts/a.html', date: value, createdAt: '2024-05-05' }, { warn }).toISOString())
            .toBe('2024-05-05T00:00:00.000Z')
        expect(warnings).toEqual(
            Array(2).fill(`/posts/a.html: ignoring date ${JSON.stringify(value)}, ${DATE_WARNING}`),
        )
    })

    // 2.x read these through `Date.parse`; core hands a frontmatter
    // `createdAt` over as it is written.
    it.each([
        ['January 15, 2025', '"January 15, 2025"'],
        ['2025/01/15', '"2025/01/15"'],
        ['15.01.2025', '"15.01.2025"'],
        ['', '""'],
        [1736899200000, '1736899200000'],
        [new Date('nope'), 'an invalid date'],
    ])('takes createdAt %s for no date and warns', (value, shown) => {
        const warnings = []

        expect(listDate({ href: '/a.html', createdAt: value }, { warn: (message) => warnings.push(message) })).toBeNull()
        expect(warnings).toEqual([`/a.html: ignoring createdAt ${shown}, ${DATE_WARNING}`])
    })

    it('warns about an unreadable date and an unreadable createdAt of its own, each once', () => {
        const warnings = []
        const meta = { href: '/a.html', date: 'soon', createdAt: 'later' }

        expect(listDate(meta, { warn: (message) => warnings.push(message) })).toBeNull()
        expect(warnings).toEqual([
            `/a.html: ignoring date "soon", ${DATE_WARNING}`,
            `/a.html: ignoring createdAt "later", ${DATE_WARNING}`,
        ])
    })

    it('does not warn a second time about the date core copied into createdAt', () => {
        const warnings = []
        const meta = { href: '/a.html', date: 'soon', createdAt: 'soon' }

        expect(listDate(meta, { warn: (message) => warnings.push(message) })).toBeNull()
        expect(warnings).toEqual([`/a.html: ignoring date "soon", ${DATE_WARNING}`])
    })

    it('does not warn about a missing createdAt, nor about one a published date makes unnecessary', () => {
        const warnings = []
        const warn = (message) => warnings.push(message)

        expect(listDate({ href: '/a.html' }, { warn })).toBeNull()
        expect(listDate({ href: '/a.html', createdAt: null }, { warn })).toBeNull()
        expect(listDate({ href: '/a.html', date: '2025-01-15', createdAt: 'soon' }, { warn }).toISOString())
            .toBe('2025-01-15T00:00:00.000Z')
        expect(warnings).toEqual([])
    })

    it('reads a createdAt time without an offset as UTC', () => {
        expect(iso({ createdAt: '2025-01-15 09:30' })).toBe('2025-01-15T09:30:00.000Z')
    })

    // 2.x gave NaN for a quoted empty `date`; core fills `createdAt` from the file then.
    it.each([[''], ['  '], [null]])('skips an empty date %j without a warning and goes on to createdAt', (value) => {
        const warnings = []
        const created = new Date('2024-05-05T10:00:00Z')

        expect(listDate({ href: '/a.html', date: value, createdAt: created }, { warn: (message) => warnings.push(message) }))
            .toEqual(created)
        expect(warnings).toEqual([])
    })
})

describe('byListOrder', () => {
    const sorted = (entries, order) => entries.toSorted(byListOrder(order)).map((entry) => entry.href)
    const at = (href, iso) => ({ href, date: iso ? Date.parse(iso) : NaN })

    it('orders by date, newest first when descending and oldest first when ascending', () => {
        const entries = [at('/b.html', '2024-02-01T00:00:00Z'), at('/c.html', '2024-03-01T00:00:00Z'), at('/a.html', '2024-01-01T00:00:00Z')]

        expect(sorted(entries, { sortBy: 'date', sortOrder: 'descending' })).toEqual(['/c.html', '/b.html', '/a.html'])
        expect(sorted(entries, { sortBy: 'date', sortOrder: 'ascending' })).toEqual(['/a.html', '/b.html', '/c.html'])
    })

    it('puts entries without a date last in both directions', () => {
        const entries = [at('/none.html'), at('/b.html', '2024-02-01T00:00:00Z'), at('/a.html', '2024-01-01T00:00:00Z')]

        expect(sorted(entries, { sortBy: 'date', sortOrder: 'descending' })).toEqual(['/b.html', '/a.html', '/none.html'])
        expect(sorted(entries, { sortBy: 'date', sortOrder: 'ascending' })).toEqual(['/a.html', '/b.html', '/none.html'])
    })

    it('orders entries with the same date by href, in both directions', () => {
        const entries = ['/c.html', '/a.html', '/b.html'].map((href) => at(href, '2024-01-01T00:00:00Z'))

        expect(sorted(entries, { sortBy: 'date', sortOrder: 'descending' })).toEqual(['/a.html', '/b.html', '/c.html'])
        expect(sorted(entries, { sortBy: 'date', sortOrder: 'ascending' })).toEqual(['/a.html', '/b.html', '/c.html'])
    })

    it('orders equal entries by their own href, not by a frontmatter key meta', () => {
        const entries = [
            { ...at('/posts/a.html', '2024-01-01T00:00:00Z'), meta: { href: '/zzz' } },
            at('/posts/b.html', '2024-01-01T00:00:00Z'),
        ]

        for (const order of [entries, entries.toReversed()]) {
            expect(sorted(order, { sortBy: 'date', sortOrder: 'descending' })).toEqual(['/posts/a.html', '/posts/b.html'])
            expect(sorted(order, { sortBy: 'title', sortOrder: 'ascending' })).toEqual(['/posts/a.html', '/posts/b.html'])
        }
    })

    it('orders by another key: numbers by size, text by character code, a missing value first when ascending', () => {
        const weights = [{ href: '/ten.html', weight: 10 }, { href: '/two.html', weight: 2 }, { href: '/none.html' }]
        const titles = [{ href: '/1.html', title: 'beta' }, { href: '/2.html', title: 'Zeta' }, { href: '/3.html', title: 'alpha' }]

        expect(sorted(weights, { sortBy: 'weight', sortOrder: 'ascending' })).toEqual(['/none.html', '/two.html', '/ten.html'])
        expect(sorted(weights, { sortBy: 'weight', sortOrder: 'descending' })).toEqual(['/ten.html', '/two.html', '/none.html'])
        expect(sorted(titles, { sortBy: 'title', sortOrder: 'ascending' })).toEqual(['/2.html', '/3.html', '/1.html'])
        expect(sorted(titles, { sortBy: 'title', sortOrder: 'descending' })).toEqual(['/1.html', '/3.html', '/2.html'])
    })

    it('orders entries with the same value under another key by href, in both directions', () => {
        const entries = ['/c.html', '/a.html', '/b.html'].map((href) => ({ href, weight: 1 }))

        expect(sorted(entries, { sortBy: 'weight', sortOrder: 'descending' })).toEqual(['/a.html', '/b.html', '/c.html'])
        expect(sorted(entries, { sortBy: 'weight', sortOrder: 'ascending' })).toEqual(['/a.html', '/b.html', '/c.html'])
    })
})

describe('pageList', () => {
    it('is null when the config names no directory', () => {
        expect(pageList([post('a')], defaults())).toBeNull()
        expect(pageList([post('a')], normalizeConfig({ sortBy: 'title', exclude_pages: ['/x.html'] }))).toBeNull()
    })

    it('is one flat list for page_path', () => {
        const { result, warnings } = list([post('a'), doc('About', '/about.html')])

        expect(hrefs(result)).toEqual(['/posts/a.html'])
        expect(warnings).toEqual([])
    })

    it('is one list per entry of page_paths, under its key and in the order of the file', () => {
        const pages = [doc('Entry', '/blog/entry.html'), doc('Story', '/news/story.html'), doc('About', '/about.html')]
        const result = pageList(pages, normalizeConfig({ page_paths: ['/news', { path: '/blog', key: 'blogPosts' }, '/empty'] }))

        expect(Object.keys(result)).toEqual(['news', 'blogPosts', 'empty'])
        expect(hrefs(result.news)).toEqual(['/news/story.html'])
        expect(hrefs(result.blogPosts)).toEqual(['/blog/entry.html'])
        expect(result.empty).toEqual([])
    })

    it('prefers page_paths when both are set, and is {} for an empty page_paths', () => {
        const pages = [post('a'), doc('Entry', '/blog/entry.html')]

        expect(Object.keys(pageList(pages, normalizeConfig({ page_path: '/posts', page_paths: ['/blog'] })))).toEqual(['blog'])
        expect(pageList(pages, normalizeConfig({ page_path: '/posts', page_paths: [] }))).toEqual({})
    })

    it('makes a key such as __proto__ an own key of the result', () => {
        const result = pageList([post('a')], normalizeConfig({ page_paths: [{ path: '/posts', key: '__proto__' }] }))

        expect(Object.keys(result)).toEqual(['__proto__'])
        expect(Object.getPrototypeOf(result)).toBe(Object.prototype)
    })

    it('lists a page in every list whose path holds it', () => {
        const pages = [doc('Old', '/blog/2023/old.html'), doc('New', '/blog/2024/new.html')]
        const result = pageList(pages, normalizeConfig({ page_paths: ['/blog', '/blog/2024', { path: '/', key: 'all' }] }))

        expect(hrefs(result.blog)).toEqual(['/blog/2023/old.html', '/blog/2024/new.html'])
        expect(hrefs(result['2024'])).toEqual(['/blog/2024/new.html'])
        expect(hrefs(result.all)).toEqual(['/blog/2023/old.html', '/blog/2024/new.html'])
    })

    it('leaves out the pages exclude_pages names, by their exact href, from every list', () => {
        const pages = [doc('Overview', '/news/index.html'), doc('Story', '/news/story.html'), doc('Index', '/blog/index.html')]
        const config = normalizeConfig({ page_paths: ['/news', '/blog'], exclude_pages: ['/news/index.html', '/blog/index'] })
        const result = pageList(pages, config)

        expect(hrefs(result.news)).toEqual(['/news/story.html'])
        expect(hrefs(result.blog)).toEqual(['/blog/index.html'])
    })

    it('gives each entry the page\'s meta, its date in milliseconds and the link label', () => {
        const page = post('a', { description: 'desc', tags: ['x'], date: '2025-01-15' })
        const { result } = list([page], { more_link_text: 'more' })

        expect(result).toEqual([{ ...page.meta, date: Date.UTC(2025, 0, 15), moreLinkText: 'more' }])
        expect(result[0]).not.toHaveProperty('content')
        expect(page.meta.date).toBe('2025-01-15')
        expect(page.meta).not.toHaveProperty('moreLinkText')
    })

    it('labels the link Read more by default', () => {
        expect(list([post('a')]).result[0].moreLinkText).toBe('Read more')
    })

    it('falls back to createdAt for a page without a date', () => {
        const { result } = list([post('a', { createdAt: '2024-03-01' })])

        expect(result[0].date).toBe(Date.UTC(2024, 2, 1))
    })

    it('gives a page without a usable date NaN, lists it last, and warns once about its date', () => {
        const pages = [
            post('undated', { date: '15.01.2025', createdAt: '15.01.2025' }),
            post('new', { date: '2025-02-01' }),
            post('old', { date: '2025-01-01' }),
        ]

        expect(names(pages)).toEqual(['new', 'old', 'undated'])
        expect(names(pages, { sortOrder: 'ascending' })).toEqual(['old', 'new', 'undated'])

        const { result, warnings } = list(pages)
        expect(result[2].date).toBeNaN()
        expect(warnings).toEqual([`/posts/undated.html: ignoring date "15.01.2025", ${DATE_WARNING}`])
    })

    it('gives a page whose createdAt is no date NaN, lists it last, and warns once about its createdAt', () => {
        const pages = [
            post('undated', { createdAt: 'January 15, 2025' }),
            post('new', { date: '2025-02-01' }),
            post('old', { date: '2025-01-01' }),
        ]

        expect(names(pages)).toEqual(['new', 'old', 'undated'])

        const { result, warnings } = pageListOf(pages)
        expect(result.posts[2].date).toBeNaN()
        expect(warnings).toEqual([`/posts/undated.html: ignoring createdAt "January 15, 2025", ${DATE_WARNING}`])
    })

    it('orders the pages of one day by href when a page has a frontmatter key meta', () => {
        const pages = [post('a', { date: '2025-01-15', meta: { href: '/zzz' } }), post('b', { date: '2025-01-15' })]

        expect(names(pages)).toEqual(['a', 'b'])
    })

    it('warns once per page and build, however many lists the page is in, and never for a page in no list', () => {
        const warnings = []
        const pages = [
            doc('Bad', '/blog/2024/bad.html', { date: 'soon' }),
            doc('Elsewhere', '/about.html', { date: 'soon' }),
            doc('Excluded', '/blog/index.html', { date: 'soon' }),
        ]
        const config = normalizeConfig({ page_paths: ['/blog', '/blog/2024'], exclude_pages: ['/blog/index.html'] })

        pageList(pages, config, { warn: (message) => warnings.push(message) })

        expect(warnings).toEqual([`/blog/2024/bad.html: ignoring date "soon", ${DATE_WARNING}`])
    })

    it('orders by date, newest first, for every order the pages come in', () => {
        const pages = [
            post('january', { date: '2025-01-15' }),
            post('march', { date: new Date('2025-03-01T00:00:00Z') }),
            post('february', { date: '2025-02-01 08:00' }),
            post('by-created', { createdAt: '2025-02-01T09:00:00Z' }),
        ]

        expect(names(pages)).toEqual(['march', 'by-created', 'february', 'january'])
        expect(names(pages, { sortOrder: 'ascending' })).toEqual(['january', 'february', 'by-created', 'march'])
    })

    it('orders posts of the same day by href, for every order the pages come in', () => {
        const pages = ['c', 'a', 'b'].map((name) => post(name, { date: '2025-01-15' }))

        expect(names(pages)).toEqual(['a', 'b', 'c'])
        expect(names(pages, { sortOrder: 'ascending' })).toEqual(['a', 'b', 'c'])
    })

    // The file order puts a folder's pages where the folder's name sorts;
    // the href order compares the whole path, where `-` and `.` come before `/`.
    it('puts a page before the pages of the folder that has its name or starts it, when nothing else decides', () => {
        const pages = [
            doc('In folder', '/posts/trip/day-1.html'),
            doc('Named like the folder', '/posts/trip.html'),
            doc('Folder name continued', '/posts/trip-notes.html'),
            doc('Another word', '/posts/trips.html'),
        ]

        for (const order of [pages, pages.toReversed()]) {
            expect(hrefs(list(order).result)).toEqual([
                '/posts/trip-notes.html',
                '/posts/trip.html',
                '/posts/trip/day-1.html',
                '/posts/trips.html',
            ])
        }
    })

    it('orders by the key sortBy names, and each entry of page_paths by its own', () => {
        const pages = [
            doc('Zucchini Pasta', '/lunch/zucchini.html', { sorting_key: 2 }),
            doc('Aubergine Curry', '/lunch/aubergine.html', { sorting_key: 1 }),
            doc('Bread', '/lunch/bread.html', { sorting_key: 3 }),
        ]
        const result = pageList(pages, normalizeConfig({
            page_paths: [
                { path: '/lunch', sortBy: 'sorting_key', sortOrder: 'ascending' },
                { path: '/lunch', key: 'byTitle', sortBy: 'title' },
                { path: '/lunch', key: 'top' },
            ],
            sortBy: 'sorting_key',
        }))

        expect(result.lunch.map((entry) => entry.title)).toEqual(['Aubergine Curry', 'Zucchini Pasta', 'Bread'])
        expect(result.byTitle.map((entry) => entry.title)).toEqual(['Zucchini Pasta', 'Bread', 'Aubergine Curry'])
        expect(result.top.map((entry) => entry.title)).toEqual(['Bread', 'Zucchini Pasta', 'Aubergine Curry'])
    })

    it('sorts by date through the date it read, not through the text in the frontmatter', () => {
        const pages = [
            post('quoted', { date: '2025-01-15T12:00:00+02:00' }),
            post('object', { date: new Date('2025-01-15T11:00:00Z') }),
        ]

        expect(names(pages)).toEqual(['object', 'quoted'])
    })

    // Unchanged from 2.x: Nera writes no file for such a page, see the README.
    it('lists a page without a layout', () => {
        expect(hrefs(list([post('fragment', { layout: undefined })]).result)).toEqual(['/posts/fragment.html'])
    })

    it('skips a page without an href and a page object without meta', () => {
        const pages = [post('a'), { content: '' }, null, { meta: null }, doc('No href', undefined), { meta: { href: 5 } }]

        expect(hrefs(pageList(pages, normalizeConfig({ page_paths: [{ path: '/', key: 'all' }] })).all)).toEqual(['/posts/a.html'])
    })

    it('is an empty list for a site without pages', () => {
        expect(list([]).result).toEqual([])
    })
})
