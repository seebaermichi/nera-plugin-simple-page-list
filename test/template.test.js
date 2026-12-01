import { describe, expect, it } from 'vitest'
import { renderTemplate } from './helpers.js'

// The shipped view, rendered from an `app.pageList` as the hook writes it.
// Markup and class names are the public contract a site styles against, so
// every expectation is the whole string: these are the bytes 2.3.3 rendered.

const item = (title, href, description = '', more = 'Read more') => (
    '<article class="page-list__item"><header class="page-list__header">' +
        `<h3 class="page-list__item-title"><a class="page-list__link" href="${href}">${title}</a></h3></header>` +
        description +
        `<footer class="page-list__footer"><a class="page-list__more-link" href="${href}">${more}</a></footer>` +
        '</article>'
)
const section = (inner) => `<section class="page-list"><h2 class="page-list__title">Recent Pages</h2>${inner}</section>`
const group = (key, inner) => (
    `<div class="page-list__group"><h3 class="page-list__group-title">${key}</h3>${inner}</div>`
)

const FIRST = { title: 'Post 1', href: '/blog/p1.html', description: 'A & <b>', moreLinkText: 'Read more' }
const SECOND = { title: 'Post <2>', href: '/blog/p2.html', moreLinkText: 'Weiterlesen' }

const FIRST_ITEM = item('Post 1', '/blog/p1.html', '<p class="page-list__description">A &amp; &lt;b&gt;</p>')
const SECOND_ITEM = item('Post &lt;2&gt;', '/blog/p2.html', '', 'Weiterlesen')

describe('simple-page-list.pug', () => {
    it('renders a flat list as one section, in the order given', () => {
        expect(renderTemplate([FIRST, SECOND])).toBe(section(FIRST_ITEM + SECOND_ITEM))
    })

    it('leaves out the description of a page that has none', () => {
        expect(renderTemplate([SECOND])).toBe(section(SECOND_ITEM))
    })

    it('renders a grouped list with one labelled group per key', () => {
        expect(renderTemplate({ blog: [FIRST], news: [SECOND, FIRST] })).toBe(
            section(group('blog', FIRST_ITEM) + group('news', SECOND_ITEM + FIRST_ITEM)),
        )
    })

    it('leaves out a group without pages and a key that holds no list', () => {
        expect(renderTemplate({ blog: [], news: [FIRST], other: 'text' })).toBe(section(group('news', FIRST_ITEM)))
    })

    it.each([
        ['an empty array', []],
        ['an empty object', {}],
        ['groups that are all empty', { blog: [] }],
        ['undefined', undefined],
        ['null', null],
    ])('renders nothing for %s', (label, pageList) => {
        expect(renderTemplate(pageList)).toBe('')
    })
})
