import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadYaml } from '@nera-static/test-utils'
import { defaults, normalizeConfig } from '../src/config.js'
import { ROOT } from './helpers.js'

// `nera add simple-page-list` copies this file into a site that has none.
// It carries one sample directory, /posts, so a blog's posts show up at
// once; the plugin's own default is no directory.
const shipped = path.join(ROOT, 'config/simple-page-list.yaml')

/** The shipped file read as a build reads it, plus the warnings it gave. */
function read() {
    const warnings = []
    return { config: normalizeConfig(loadYaml(shipped), { warn: (message) => warnings.push(message) }), warnings }
}

describe('config/simple-page-list.yaml', () => {
    it('reads without a warning', () => {
        expect(read().warnings).toEqual([])
    })

    it('sets every key but the sample directory to its default', () => {
        expect({ ...read().config, page_paths: null }).toEqual(defaults())
    })

    it('lists every key that has a default, with that default', () => {
        const { page_path, page_paths, exclude_pages, ...listed } = defaults()

        expect(loadYaml(shipped)).toEqual({ page_paths: ['/posts'], ...listed })
        expect([page_path, page_paths, exclude_pages]).toEqual([null, null, []])
    })

    it('ships the one list the tutorials build on: /posts as app.pageList.posts, newest first', () => {
        expect(read().config.page_paths).toEqual([
            { path: '/posts', key: 'posts', sortBy: 'date', sortOrder: 'descending' },
        ])
    })

    it('names the two keys it leaves commented out', () => {
        const text = fs.readFileSync(shipped, 'utf-8')

        expect(text).toContain('\n# page_path: /posts\n')
        expect(text).toContain('\n# exclude_pages:\n#     - /posts/index.html\n')
    })
})

describe('README.md', () => {
    it('shows the shipped config file as it is', () => {
        const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf-8')

        expect(readme).toContain(`\`\`\`yaml\n${fs.readFileSync(shipped, 'utf-8')}\`\`\``)
    })
})

describe('package.json files', () => {
    // index.js imports src/, so a tarball without it fails on import.
    it('ships the config, the entry point, src/ and the view with its bin', () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'))

        expect(pkg.files).toEqual(expect.arrayContaining(['bin', 'config', 'index.js', 'src', 'views']))
    })
})
