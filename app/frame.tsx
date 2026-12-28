import type { ReactNode } from 'react';
import { Download, GitPullRequest } from 'lucide-react';
import { MobileNav, type NavItem } from '@/components/mobile-nav';
import s from './frame.module.css';

const SITE_URL = 'https://zils.ai';
const REPO_URL = 'https://github.com/ooo-hq/structured-decision-index';
const SEALED_URL = `${REPO_URL}/blob/main/docs/sealed-v1.md`;
const HARNESS_URL = `${REPO_URL}/tree/main/harness`;
const CONTRIB_URL = `${REPO_URL}/blob/main/CONTRIBUTING.md`;

export type BenchmarkSection = 'leaderboard' | 'comparison' | 'stress' | 'supersession';

export function BenchmarkFrame({
  download,
  current = 'leaderboard',
  children,
}: {
  download: string;
  current?: BenchmarkSection;
  children: ReactNode;
}) {
  const navLinks: readonly NavItem[] = [
    { id: 'leaderboard', label: 'Leaderboard', href: '/', current: current === 'leaderboard' },
    { id: 'comparison', label: 'Comparisons', href: '/comparison', current: current === 'comparison' },
    { id: 'stress', label: 'Stress test', href: '/stress', current: current === 'stress' },
    { id: 'supersession', label: 'Supersession', href: '/supersession', current: current === 'supersession' },
    { id: 'methods', label: 'Methodology', href: current === 'leaderboard' ? '#methods' : '/#methods' },
  ];

  const mobileLinks: readonly NavItem[] = [
    ...navLinks,
    { id: 'sealed', label: 'Sealed Holdout v1', href: SEALED_URL },
    { id: 'harness', label: 'Eval harness (sdi-harness)', href: HARNESS_URL },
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
            <a href="/" className={s.brand}>
              <span className={s.brandBadge} aria-hidden="true">SDI</span>
              <span className={s.brandTitle}>Structured Decision Index</span>
            </a>
            <nav aria-label="Main navigation" className={s.nav}>
              {navLinks.map((item) => (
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
            <a href="/" className={s.footerLogoLink}>
              <span className={s.brandBadge} aria-hidden="true">SDI</span>
              <span className={s.footerBrandTitle}>Structured Decision Index</span>
            </a>
            <p>Open, reproducible benchmarks for structured AI decisions and agent control gates.</p>
          </div>
          <nav aria-label="Footer" className={s.footerCols}>
            <div>
              <h2>Benchmark</h2>
              <ul>
                <li><a href="/">Leaderboard</a></li>
                <li><a href="/comparison">Paired comparisons</a></li>
                <li><a href="/stress">Stress test</a></li>
                <li><a href="/supersession">Supersession playground</a></li>
                <li><a href="/#methods">Methodology</a></li>
              </ul>
            </div>
            <div>
              <h2>Reproducibility</h2>
              <ul>
                <li><a href={REPO_URL}>GitHub repository</a></li>
                <li><a href={HARNESS_URL}>Eval harness (sdi-harness)</a></li>
                <li><a href={SEALED_URL}>Sealed Holdout v1</a></li>
                <li><a href={CONTRIB_URL}>Submit results</a></li>
                <li><a href={download} download>Download JSON</a></li>
              </ul>
            </div>
          </nav>
        </div>
        <div className={s.footerBottom}>
          <span>
            Structured Decision Index · Maintained by{' '}
            <a href={SITE_URL} className={s.footerInlineLink}>Zils</a>
          </span>
          <div className={s.footerBottomRight}>
            <a href={REPO_URL} className={s.footerInlineLink}>ooo-hq/structured-decision-index</a>
            <a href="#top" className={s.footerInlineLink}>Back to top ↑</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
