import type { ReactNode } from 'react';
import { Download, GitPullRequest } from 'lucide-react';
import { ZilsWordmark } from '@/components/zils-wordmark';
import { MobileNav, type NavItem } from '@/components/mobile-nav';
import s from './frame.module.css';

const SITE_URL = 'https://zils.ai';
const DOCS_URL = 'https://docs.zils.ai';
const REPO_URL = 'https://github.com/ooo-hq/structured-decision-index';
const DISCORD_URL = 'https://discord.gg/zils';

const NAV_LINKS: readonly NavItem[] = [
  { id: 'product', label: 'Product', href: `${SITE_URL}/product` },
  { id: 'examples', label: 'Examples', href: `${SITE_URL}/examples` },
  { id: 'benchmarks', label: 'Benchmarks', href: '/', current: true },
  { id: 'pricing', label: 'Pricing', href: `${SITE_URL}/pricing` },
  { id: 'docs', label: 'Docs', href: DOCS_URL },
];

export function BenchmarkFrame({ download, children }: { download: string; children: ReactNode }) {
  const mobileLinks: readonly NavItem[] = [
    ...NAV_LINKS,
    { id: 'compare', label: 'Paired comparisons', href: '/comparison' },
    { id: 'stress', label: 'Stress test', href: '/stress' },
    { id: 'supersession', label: 'Supersession playground', href: '/supersession' },
    { id: 'methods', label: 'Methodology', href: '#methods' },
    { id: 'data', label: 'Download JSON data', href: download, download: true },
  ];

  return (
    <div className={s.shell} id="top">
      <a className={s.skip} href="#main-content">
        Skip to content
      </a>

      <header className={s.header}>
        <div className={s.headerInner}>
          <div className={s.headerLeft}>
            <a href={SITE_URL} aria-label="Zils home" className={s.brand}>
              <ZilsWordmark className={s.brandMark} />
            </a>
            <nav aria-label="Main navigation" className={s.nav}>
              {NAV_LINKS.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  className={item.current ? `${s.navLink} ${s.navLinkActive}` : s.navLink}
                  aria-current={item.current ? 'page' : undefined}
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>
          <div className={s.headerRight}>
            <MobileNav links={mobileLinks} />
            <a href={download} download className={s.dataLink}>
              <Download size={14} aria-hidden="true" />
              <span>Data</span>
              <span className={s.dataTag}>JSON</span>
            </a>
            <a href={REPO_URL} className={s.headerCta}>
              <GitPullRequest size={14} aria-hidden="true" />
              <span>Submit PR</span>
            </a>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className={s.main}>
        {children}
      </main>

      <footer className={s.footer}>
        <div className={s.footerTop}>
          <div className={s.footerBrand}>
            <a href={SITE_URL} aria-label="Zils home" className={s.footerLogoLink}>
              <ZilsWordmark className={s.footerMark} />
            </a>
            <p>Custom decision models trained on your examples.</p>
          </div>
          <nav aria-label="Footer" className={s.footerCols}>
            <div>
              <h2>Product</h2>
              <ul>
                <li><a href={`${SITE_URL}/product`}>Overview</a></li>
                <li><a href={`${SITE_URL}/product#fit`}>Zils Fit</a></li>
                <li><a href={`${SITE_URL}/product#gateway`}>Learning Gateway</a></li>
                <li><a href={`${SITE_URL}/pricing`}>Pricing</a></li>
                <li><a href={DOCS_URL}>Documentation</a></li>
              </ul>
            </div>
            <div>
              <h2>Evidence</h2>
              <ul>
                <li><a href="/">Structured Decision Index</a></li>
                <li><a href="/comparison">Paired comparisons</a></li>
                <li><a href="/stress">Stress test</a></li>
                <li><a href="/supersession">Supersession playground</a></li>
                <li><a href={`${SITE_URL}/model`}>Research</a></li>
              </ul>
            </div>
            <div>
              <h2>Network &amp; Open Source</h2>
              <ul>
                <li><a href={`${SITE_URL}/z3`}>z3 Models</a></li>
                <li><a href={`${SITE_URL}/miners`}>Miners</a></li>
                <li><a href={`${SITE_URL}/soup`}>Soup</a></li>
                <li><a href={`${SITE_URL}/merge`}>Merge</a></li>
                <li><a href="https://github.com/ooo-hq/zils">GitHub</a></li>
                <li><a href={REPO_URL}>Benchmark Repo</a></li>
              </ul>
            </div>
            <div>
              <h2>Company</h2>
              <ul>
                <li><a href={`${SITE_URL}/privacy`}>Privacy &amp; Data</a></li>
                <li><a href={`${SITE_URL}/terms`}>Terms</a></li>
                <li><a href={DISCORD_URL}>Discord</a></li>
                <li><a href="https://x.com/zils_ai">X</a></li>
                <li><a href={`${SITE_URL}/contact`}>Contact</a></li>
              </ul>
            </div>
          </nav>
        </div>
        <div className={s.footerBottom}>
          <span>
            Structured Decision Index ·{' '}
            <a href={REPO_URL} className={s.footerInlineLink}>ooo-hq/structured-decision-index</a>
          </span>
          <div className={s.footerBottomRight}>
            <a href="#top" className={s.footerInlineLink}>Back to top ↑</a>
            <span>© 2026 Zils</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
