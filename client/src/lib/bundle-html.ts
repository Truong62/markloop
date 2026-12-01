// Dart Sass is ~5 MB — never import it statically. It is loaded on demand (dynamic
// import below) only when a caller actually compiles SCSS, so it lands in its own
// lazy chunk instead of the main bundle. Type-only imports are erased at build time.
import type * as sass from 'sass'
import i18n from '../i18n'

type SassModule = typeof import('sass')

export interface PickedFile {
  name: string
  text: string
}

const isHtml = (n: string) => /\.html?$/i.test(n)
const isScss = (n: string) => /\.(scss|sass)$/i.test(n)
const isCss = (n: string) => /\.css$/i.test(n)
export const isStyleFile = (n: string) => isCss(n) || isScss(n)
export const isBundleFile = (n: string) => isHtml(n) || isStyleFile(n)

export type StyleLang = 'css' | 'scss'

const isPartial = (n: string) => /^_/.test(n.split('/').pop() ?? n)

function makeBundleImporter(files: PickedFile[]): sass.Importer<'sync'> {
  const byName = new Map<string, PickedFile>()
  for (const f of files) {
    if (isStyleFile(f.name)) byName.set(f.name.toLowerCase(), f)
  }
  const resolve = (specifier: string): PickedFile | null => {
    const stem = (specifier.split('/').pop() ?? specifier).toLowerCase()
    const candidates = /\.(scss|sass|css)$/.test(stem)
      ? [stem, `_${stem}`]
      : [
          `${stem}.scss`,
          `_${stem}.scss`,
          `${stem}.sass`,
          `_${stem}.sass`,
          `${stem}.css`,
          `_${stem}.css`,
        ]
    for (const c of candidates) {
      const f = byName.get(c)
      if (f) return f
    }
    return null
  }
  return {
    canonicalize(url) {
      const specifier = url.startsWith('bundle:')
        ? decodeURIComponent(url.slice('bundle:'.length))
        : url
      const found = resolve(specifier)
      return found ? new URL(`bundle:${encodeURIComponent(found.name)}`) : null
    },
    load(canonicalUrl) {
      const name = decodeURIComponent(canonicalUrl.href.slice('bundle:'.length))
      const f = byName.get(name.toLowerCase())
      if (!f) return null
      const syntax = /\.sass$/i.test(f.name)
        ? ('indented' as const)
        : /\.css$/i.test(f.name)
          ? ('css' as const)
          : ('scss' as const)
      return { contents: f.text, syntax }
    },
  }
}

function compileScssWith(
  sassMod: SassModule,
  source: string,
  syntax: 'scss' | 'indented' = 'scss',
  bundleFiles?: PickedFile[],
): string {
  return sassMod.compileString(source, {
    syntax,
    style: 'expanded',
    ...(bundleFiles ? { importers: [makeBundleImporter(bundleFiles)] } : {}),
  }).css
}

export async function compileScss(
  source: string,
  syntax: 'scss' | 'indented' = 'scss',
  bundleFiles?: PickedFile[],
): Promise<string> {
  const sassMod = await import('sass')
  return compileScssWith(sassMod, source, syntax, bundleFiles)
}

function compileStyleWith(
  sassMod: SassModule | null,
  file: PickedFile,
  bundleFiles?: PickedFile[],
): string {
  if (!isScss(file.name)) return file.text
  if (!sassMod) throw new Error('sass module not loaded')
  const syntax = /\.sass$/i.test(file.name) ? 'indented' : 'scss'
  return compileScssWith(sassMod, file.text, syntax, bundleFiles)
}

function stripStylesheetLinks(html: string, names: Set<string>): string {
  if (names.size === 0) return html
  return html.replace(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi, (tag) => {
    const href =
      /href=["']([^"']+)["']/i.exec(tag)?.[1] ??
      /href=([^\s"'>]+)/i.exec(tag)?.[1]
    if (!href) return tag
    const rawBase = href.split(/[?#]/)[0].split('/').pop() ?? ''
    let base = rawBase.toLowerCase()
    try {
      base = decodeURIComponent(rawBase).toLowerCase()
    } catch {
      // Malformed %xx escape → keep the raw form.
    }
    return names.has(base) ? '' : tag
  })
}

export interface SplitBundle {
  html: string
  css: string
  scss: string | null
  cssLang: StyleLang
}

export async function splitBundle(files: PickedFile[]): Promise<SplitBundle> {
  const htmlFiles = files.filter((f) => isHtml(f.name))
  if (htmlFiles.length === 0)
    throw new Error(i18n.t('projects.toast.needHtmlFile'))
  if (htmlFiles.length > 1)
    throw new Error(i18n.t('projects.toast.multipleHtmlFiles'))
  const htmlFile = htmlFiles[0]

  const styleFiles = files.filter((f) => isStyleFile(f.name))
  const names = new Set(styleFiles.map((f) => f.name.toLowerCase()))
  const html = stripStylesheetLinks(htmlFile.text, names)

  if (styleFiles.length === 0) {
    return { html, css: '', scss: null, cssLang: 'css' }
  }

  const hasScss = styleFiles.some((f) => isScss(f.name))
  // Load the (heavy) sass compiler only when the bundle actually contains SCSS.
  const sassMod = hasScss ? await import('sass') : null
  const css = styleFiles
    .filter((f) => !(isScss(f.name) && isPartial(f.name)))
    .map((f) => {
      try {
        return `/* ${f.name} */\n${compileStyleWith(sassMod, f, files)}`
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        throw new Error(
          i18n.t('projects.toast.compileFail', { name: f.name, msg }),
          { cause: err },
        )
      }
    })
    .join('\n\n')

  const scss = hasScss
    ? styleFiles.map((f) => `/* ${f.name} */\n${f.text}`).join('\n\n')
    : null

  return { html, css, scss, cssLang: hasScss ? 'scss' : 'css' }
}
