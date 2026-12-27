import { useEffect, useRef, useState, type HTMLAttributes } from 'react';
import table from '../screens/decision-table.module.css';

export const MORE_ACROSS = 'More columns across. Scroll sideways or focus the table and use the left and right arrow keys.';

/** Make only genuinely wide ledgers a keyboard stop. Recheck when fonts or rows change. */
export function TableScroll({ label, children, ...props }: HTMLAttributes<HTMLDivElement> & { label: string }) {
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
      <div {...props} data-ledger="" className={table.scroll} ref={ref} {...(wide ? { tabIndex: 0, role: 'region', 'aria-label': label } : {})}>
        {children}
      </div>
    </>
  );
}
