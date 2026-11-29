import React, { useEffect, useId, useRef, useState } from 'react';

const ICONS = {
  link: <path d="M6.5 9.5l3-3M7 4.5l1.2-1.2a2.5 2.5 0 013.5 3.5L10.5 8M9 11.5l-1.2 1.2a2.5 2.5 0 01-3.5-3.5L5.5 8" />,
  check: <path d="M3.5 8.5l3 3 6-7" />,
  image: (
    <>
      <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
      <path d="M2.5 11l3.5-3.5 3 3 1.5-1.5 3 3" />
      <circle cx="10.5" cy="6" r="1" />
    </>
  ),
  print: (
    <>
      <path d="M4.5 6V2.5h7V6M4.5 11.5h-2v-5h11v5h-2" />
      <rect x="4.5" y="9.5" width="7" height="4" />
    </>
  ),
  share: <path d="M8 10V2.5M5 5.5l3-3 3 3M3.5 8.5v4.5h9V8.5" />,
};

const Icon = ({ name }) => <svg viewBox="0 0 16 16" aria-hidden="true">{ICONS[name]}</svg>;

/**
 * Share and export: copy the link (every setting is in it), download the map
 * as a picture, or print the view (which the browser can save as a PDF).
 * Buttons in a row on wide screens; one "Share & export" menu on narrow ones.
 */
export default function ShareMenu({ onCopy, onDownload, onPrint, copied, busy }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const btn = useRef(null);
  const listId = useId();

  // Close on Escape or a click elsewhere; arrow keys move between items
  useEffect(() => {
    if (!open) return undefined;
    const items = () => [...(wrap.current?.querySelectorAll('[role="menuitem"]') || [])];
    items()[0]?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        btn.current?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const list = items();
        const at = list.indexOf(document.activeElement);
        const next = (at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
        list[next]?.focus();
      } else if (e.key === 'Tab') setOpen(false);
    };
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const run = (fn) => () => {
    setOpen(false);
    fn();
  };
  const actions = [
    { key: 'copy', icon: copied ? 'check' : 'link', label: copied ? 'Link copied' : 'Copy link', onClick: onCopy },
    { key: 'png', icon: 'image', label: busy === 'png' ? 'Preparing…' : 'Download map (PNG)', short: busy === 'png' ? 'Preparing…' : 'Download PNG', onClick: onDownload, disabled: !!busy },
    { key: 'print', icon: 'print', label: busy === 'print' ? 'Preparing…' : 'Print / Save as PDF', onClick: onPrint, disabled: !!busy },
  ];

  return (
    <div className="dm-share" ref={wrap}>
      <div className="dm-share-row" role="group" aria-label="Share and export">
        {actions.map((a) => (
          <button key={a.key} type="button" className="dm-action" onClick={a.onClick} disabled={a.disabled} aria-live={a.key === 'copy' ? 'polite' : undefined}>
            <Icon name={a.icon} />
            {a.short || a.label}
          </button>
        ))}
      </div>
      <div className="dm-share-menu">
        <button
          type="button"
          ref={btn}
          className="dm-action"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={listId}
          aria-label="Share and export"
          onClick={() => setOpen((o) => !o)}
        >
          <Icon name="share" />
          <span className="dm-share-label">Share &amp; export</span>
        </button>
        {open && (
          <div className="dm-share-list" role="menu" id={listId} aria-label="Share and export">
            {actions.map((a) => (
              <button key={a.key} type="button" role="menuitem" onClick={run(a.onClick)} disabled={a.disabled}>
                <Icon name={a.icon} />
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
