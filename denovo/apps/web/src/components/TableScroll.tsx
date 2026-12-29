import { useEffect, useRef, useState, type HTMLAttributes } from 'react';
import { usePanelTitle } from '@denovo/ui';
import table from '../screens/decision-table.module.css';

export const MORE_ACROSS = 'More columns across. Scroll sideways or focus the table and use the left and right arrow keys.';

/**
 * Make only genuinely wide ledgers a keyboard stop. Recheck when fonts or rows change. `plain`: a table that fits at the usual
 * size of text and keeps the look it has there, its first column free to scroll with the rest; it is no
 * landmark of its own beside its panel. One given no label is plain, and is named after its panel.
 */
export function TableScroll({ label, plain = label === undefined, children, ...props }: HTMLAttributes<HTMLDivElement> & { label?: string; plain?: boolean }) {
  const title = usePanelTitle(), name = label === undefined && title ? { 'aria-labelledby': title } : { 'aria-label': label ?? 'Table' };
  const ref = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const observer = new ResizeObserver(() => setWide(box.scrollWidth > box.clientWidth));
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      {wide ? <p className={table.note}>{MORE_ACROSS}</p> : null}
      <div {...props} {...(plain ? {} : { 'data-ledger': '' })} className={table.scroll} ref={ref} {...(wide ? { tabIndex: 0, role: plain ? 'group' : 'region', ...name } : {})}>
        {children}
      </div>
    </>
  );
}
