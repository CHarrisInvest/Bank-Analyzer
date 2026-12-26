import styles from './Businesses.module.css';
import { catalogLink, lineOfProduct } from './words';

/** The name of the business that opens a product no other way opens, leading to its line in the catalog. */
export function OpensWith({ product, name }: { readonly product: string; readonly name: string }) {
  const line = lineOfProduct(product);
  return line ? (
    <a className={styles.link} href={catalogLink(line)}>
      {name}
    </a>
  ) : (
    <>{name}</>
  );
}
