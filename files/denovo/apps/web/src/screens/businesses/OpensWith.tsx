import styles from './Businesses.module.css';
import { catalogLink, lineOfProduct } from './words';

/** What opens a product no other way opens, leading to its line in the catalog. */
export function OpensWith({ product, children }: { readonly product: string; readonly children: string }) {
  const line = lineOfProduct(product);
  return line ? (
    <a className={styles.link} href={catalogLink(line)}>
      {children}
    </a>
  ) : (
    <>{children}</>
  );
}
