'use client';

import { useEffect, useId, useRef, useState } from 'react';
import s from '@/app/frame.module.css';

export type NavItem = {
  id: string;
  label: string;
  href: string;
  current?: boolean;
  download?: boolean;
};

export function MobileNav({ links }: { links: readonly NavItem[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={box} className={s.mobileWrap}>
      <button
        ref={trigger}
        type="button"
        className={s.menuBtn}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? 'Close' : 'Menu'}
      </button>
      {open && (
        <div id={panelId} role="group" aria-label="Site menu" className={s.menuPanel}>
          {links.map((item) => (
            <a
              key={item.id}
              href={item.href}
              download={item.download}
              className={item.current ? `${s.menuLink} ${s.menuLinkActive}` : s.menuLink}
              aria-current={item.current ? 'page' : undefined}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
