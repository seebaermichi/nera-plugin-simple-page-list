import { describe, expect, it } from 'vitest'
import { useSiteCwd } from '@nera-static/test-utils'
import { doc } from './helpers.js'

// The hook reads config/simple-page-list.yaml below process.cwd(), which
// useSiteCwd points at a temp directory for the one test.
function writeConfig(yaml) {
    useSiteCwd({ 'config/simple-page-list.yaml': yaml })
}

async function getAppData(args) {
    const mod = await import('../index.js')

    return mod.getAppData(args)
}

describe('Simple Page List Plugin', () => {
    it('handles single legacy page_path config', async () => {
        writeConfig('page_path: /posts\nmore_link_text: more\n')

        const result = await getAppData({
            app: { name: 'MyApp' },
            pagesData: [
                doc('Post 1', '/posts/one.html', { description: 'desc' }),
                doc('Ignore', '/about.html'),
            ],
        })

        expect(result.pageList).toHaveLength(1)
        expect(result.pageList[0].title).toBe('Post 1')
        expect(result.pageList[0].moreLinkText).toBe('more')
    })

    it('handles multiple page_paths (array of strings)', async () => {
        writeConfig('page_paths:\n  - /blog\n  - /news\n')

        const result = await getAppData({
            app: {},
            pagesData: [
                doc('Blog Entry', '/blog/entry.html'),
                doc('News Entry', '/news/story.html'),
            ],
        })

        expect(result.pageList.blog).toHaveLength(1)
        expect(result.pageList.news).toHaveLength(1)
    })

    it('exclude pages from exclude pages in config', async () => {
        writeConfig(
            'page_paths:\n  - /blog\n  - /news\nexclude_pages:\n  - /news/index.html\n',
        )

        const result = await getAppData({
            app: {},
            pagesData: [
                doc('Blog Entry', '/blog/entry.html'),
                doc('News Entry', '/news/story.html'),
                doc('News Overview', '/news/index.html'),
            ],
        })

        expect(result.pageList.blog).toHaveLength(1)
        expect(result.pageList.news).toHaveLength(1)
    })

    it('handles object-based page_paths with custom key and sort', async () => {
        writeConfig(
            'page_paths:\n  - path: /rezepte/mittagessen\n    key: lunch\n    sortBy: sorting_key\n    sortOrder: ascending\n',
        )

        const result = await getAppData({
            app: {},
            pagesData: [
                doc('Zucchini Pasta', '/rezepte/mittagessen/zucchini.html', {
                    sorting_key: 2,
                }),
                doc('Aubergine Curry', '/rezepte/mittagessen/aubergine.html', {
                    sorting_key: 1,
                }),
            ],
        })

        expect(result.pageList.lunch).toHaveLength(2)
        expect(result.pageList.lunch[0].title).toBe('Aubergine Curry')
        expect(result.pageList.lunch[1].title).toBe('Zucchini Pasta')
    })

    it('falls back to createdAt if no date is given', async () => {
        writeConfig('page_path: /posts\n')

        const result = await getAppData({
            app: {},
            pagesData: [doc('Undated Post', '/posts/undated.html')],
        })

        expect(result.pageList).toHaveLength(1)
        expect(result.pageList[0].title).toBe('Undated Post')
    })

    it('handles empty pagesData gracefully', async () => {
        writeConfig('page_path: /empty\n')

        const result = await getAppData({ app: {}, pagesData: [] })

        expect(result.pageList).toHaveLength(0)
    })
})

describe('path matching', () => {
    it('matches only pages inside the configured directory', async () => {
        writeConfig('page_paths:\n  - /blog\n')

        const result = await getAppData({
            app: {},
            pagesData: [
                doc('Post', '/blog/post.html'),
                doc('Nested', '/blog/2024/nested.html'),
                doc('Section index', '/blog.html'),
                doc('Unrelated', '/my/blog-archive/x.html'),
                doc('Elsewhere', '/company-blog/x.html'),
            ],
        })

        expect(result.pageList.blog.map((p) => p.href).sort()).toEqual([
            '/blog/2024/nested.html',
            '/blog/post.html',
        ])
    })

    it('does not let a section index page list itself', async () => {
        writeConfig('page_path: /blog\n')

        const result = await getAppData({
            app: {},
            pagesData: [
                doc('Section index', '/blog.html'),
                doc('Post', '/blog/post.html'),
            ],
        })

        expect(result.pageList.map((p) => p.href)).toEqual(['/blog/post.html'])
    })

    it('tolerates a trailing slash in the configured path', async () => {
        writeConfig('page_paths:\n  - /blog/\n')

        const result = await getAppData({
            app: {},
            pagesData: [
                doc('Post', '/blog/post.html'),
                doc('Section index', '/blog.html'),
            ],
        })

        expect(result.pageList.blog).toHaveLength(1)
    })

    it('skips pages that have no href', async () => {
        writeConfig('page_path: /blog\n')

        const result = await getAppData({
            app: {},
            pagesData: [doc('No href', undefined), doc('Post', '/blog/p.html')],
        })

        expect(result.pageList).toHaveLength(1)
    })
})
