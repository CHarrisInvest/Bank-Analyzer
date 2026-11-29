/**
 * Regulatory identifiers for BankSift's filers, from the crosswalk built by
 * scripts/build-bank-ids.mjs (public/data/bank-ids.json), keyed by SEC CIK:
 * each company's own RSSD ID (Federal Reserve), its insured banks' FDIC
 * certificate numbers and LEI, and, for a company merged into another, who
 * acquired it and when (with the acquirer's CIK when it is a BankSift filer).
 * Fetched once, when a bank page asks.
 */
import { useEffect, useState } from 'react';

let pending = null;
function load() {
  if (!pending) {
    pending = fetch(`${import.meta.env.BASE_URL || '/'}data/bank-ids.json`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => { pending = null; return null; });
  }
  return pending;
}

/** { rssd, certs, lei, acquired: { date, name, cik } | null } for a CIK, or null. */
export function useBankIds(cik) {
  const [ids, setIds] = useState(null);
  useEffect(() => {
    let live = true;
    setIds(null);
    if (!cik) return undefined;
    load().then((d) => {
      const row = d?.ciks?.[cik];
      if (!live || !row) return;
      const o = Object.fromEntries(d.cols.map((c, i) => [c, row[i]]));
      setIds({
        rssd: o.rssd,
        certs: o.certs || [],
        lei: o.lei,
        acquired: o.acquiredDate ? { date: o.acquiredDate, name: o.acquiredBy, cik: o.acquiredByCik } : null,
      });
    });
    return () => { live = false; };
  }, [cik]);
  return ids;
}
