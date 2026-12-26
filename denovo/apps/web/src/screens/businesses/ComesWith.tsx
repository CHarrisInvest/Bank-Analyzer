import { lineProductsUi } from '@denovo/config';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { lineBehind } from './line-product-words';
import { catalogLink, lineName, lineOfProduct, type BusinessesView } from './words';

/** The line of business a product comes with, by its one name and leading to it in the catalog, with whether the bank has it and what it adds. */
export function ComesWith({ product, balance, view }: { readonly product: string; readonly balance: number; /** Null until the engine has answered. */ readonly view: Pick<BusinessesView, 'cases' | 'profiles'> | null }) {
  const behind = view && lineBehind(view, product, balance), line = behind?.line ?? lineOfProduct(product);
  if (line === null) return null;
  return (
    <>
      <div>
        {`${lineProductsUi.comes} `}
        <a className={styles.link} href={catalogLink(line)}>
          {lineName(line)}
        </a>
        .{behind ? ` ${behind.stands}` : ''}
      </div>
      {behind ? <div className={table.under}>{behind.adds}</div> : null}
    </>
  );
}
