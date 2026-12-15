import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from 'vite';
import { validateWedding, wedding } from './src/config/wedding.ts';

const GREEN_DEEP = '#024A33';
/** The two fonts painted first on the opening screen. */
const CRITICAL_FONTS = [/aref-ruqaa-arabic-700/, /el-messiri-arabic-600/];

/** Fills index.html and the web manifest from src/config/wedding.ts, so nothing is typed twice. */
function weddingHtml(options: { siteUrl: string; supabaseUrl: string }): Plugin {
  let base = '/';
  let isBuild = false;

  const manifest = () =>
    JSON.stringify({
      name: wedding.seo.title,
      short_name: wedding.texts.heroLabel,
      description: wedding.seo.description,
      lang: 'ar',
      dir: 'rtl',
      start_url: base,
      scope: base,
      display: 'standalone',
      background_color: GREEN_DEEP,
      theme_color: GREEN_DEEP,
      icons: [
        { src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
        { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
        { src: `${base}icons/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    });

  return {
    name: 'wedding-html',
    configResolved(config) {
      base = config.base;
      isBuild = config.command === 'build';
      const errors = validateWedding(wedding);
      if (errors.length) throw new Error(`src/config/wedding.ts:\n- ${errors.join('\n- ')}`);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== `${base}manifest.webmanifest`) return next();
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(manifest());
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest() });
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const { seo, images } = wedding;
        const image = `${options.siteUrl}${images.ogImage}`;
        const named = (name: string, content: string): HtmlTagDescriptor => ({
          tag: 'meta',
          attrs: { name, content },
          injectTo: 'head',
        });
        const property = (key: string, content: string): HtmlTagDescriptor => ({
          tag: 'meta',
          attrs: { property: key, content },
          injectTo: 'head',
        });
        const tags: HtmlTagDescriptor[] = [];

        if (isBuild) {
          // The API, and the live connection of the guestbook (Supabase Realtime)
          const supabase = options.supabaseUrl
            ? ` ${new URL(options.supabaseUrl).origin} wss://${new URL(options.supabaseUrl).host}`
            : '';
          tags.push({
            tag: 'meta',
            injectTo: 'head-prepend',
            attrs: {
              'http-equiv': 'Content-Security-Policy',
              content: [
                "default-src 'self'",
                "script-src 'self'",
                "style-src 'self'",
                "font-src 'self'",
                "img-src 'self' data: https:",
                `connect-src 'self'${supabase}`,
                'frame-src https://maps.google.com https://www.google.com',
                "manifest-src 'self'",
                "object-src 'none'",
                "base-uri 'self'",
                "form-action 'self'",
              ].join('; '),
            },
          });
        }

        tags.push(
          { tag: 'title', children: seo.title, injectTo: 'head' },
          named('description', seo.description),
          named('robots', seo.indexable ? 'index,follow' : 'noindex'),
          named('theme-color', GREEN_DEEP),
          named('color-scheme', 'light'),
          property('og:type', 'website'),
          property('og:locale', 'ar_DZ'),
          property('og:site_name', seo.title),
          property('og:title', seo.title),
          property('og:description', seo.description),
          property('og:url', options.siteUrl),
          property('og:image', image),
          property('og:image:type', 'image/jpeg'),
          property('og:image:width', '1200'),
          property('og:image:height', '630'),
          property('og:image:alt', `${wedding.texts.heroLabel} ${wedding.groomName}`),
          named('twitter:card', 'summary_large_image'),
          named('twitter:title', seo.title),
          named('twitter:description', seo.description),
          named('twitter:image', image),
          { tag: 'link', attrs: { rel: 'manifest', href: `${base}manifest.webmanifest` }, injectTo: 'head' },
          {
            tag: 'link',
            attrs: { rel: 'icon', type: 'image/png', sizes: '32x32', href: `${base}icons/favicon-32.png` },
            injectTo: 'head',
          },
          {
            tag: 'link',
            attrs: { rel: 'icon', type: 'image/png', sizes: '48x48', href: `${base}icons/favicon-48.png` },
            injectTo: 'head',
          },
          {
            tag: 'link',
            attrs: { rel: 'apple-touch-icon', href: `${base}icons/apple-touch-icon.png` },
            injectTo: 'head',
          },
        );

        for (const file of Object.keys(ctx.bundle ?? {})) {
          if (file.endsWith('.woff2') && CRITICAL_FONTS.some((font) => font.test(file))) {
            tags.push({
              tag: 'link',
              attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `${base}${file}`, crossorigin: '' },
              injectTo: 'head-prepend',
            });
          }
        }
        return { html, tags };
      },
    },
  };
}

const withSlashes = (value: string) => `/${value.replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const base = withSlashes(env.VITE_BASE_PATH || '/mca-wedding-invitation/');
  const siteUrl = `${(env.VITE_SITE_URL || `http://localhost:5173${base}`).replace(/\/+$/, '')}/`;

  return {
    base,
    plugins: [react(), weddingHtml({ siteUrl, supabaseUrl: env.VITE_SUPABASE_URL || '' })],
    server: { port: 5173, strictPort: true },
    preview: { port: 4173, strictPort: true },
    build: {
      target: ['es2022', 'safari16', 'chrome107'],
      assetsInlineLimit: 0,
      reportCompressedSize: true,
    },
  };
});
