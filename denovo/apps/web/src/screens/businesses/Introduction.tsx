/** What a business is and the five questions of each (21_new_game_and_onboarding.md §9): shown the first time the section is opened, above its page and never over it, and again by the button beside its tabs. */
import { lineProductsUi } from '@denovo/config';
import { Button, Panel } from '@denovo/ui';
import { useEffect, useRef } from 'react';
import { useIntroduction } from '../../state/introduction';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';

const { introduction: words } = lineProductsUi;
const ASK = 'businesses-introduction-ask';
/** Set as the player asks for it, so that the focus goes to what was asked and not to what is shown unasked. */
let asked = false;

export function IntroductionButton() {
  const { open, show, close } = useIntroduction();
  return (
    <Button
      id={ASK}
      variant="quiet"
      className={styles.ask}
      aria-expanded={open}
      onClick={() => {
        asked = !open;
        if (open) close();
        else show();
      }}
    >
      {words.ask}
      {' '}
      <span className="sr-only">{words.about}</span>
    </Button>
  );
}

/** Pure, so that its words are tested. */
export function IntroductionPanel({ onClose }: { readonly onClose: () => void }) {
  return (
    <Panel title={words.title} actions={<Button onClick={onClose}>{words.close}</Button>}>
      <div className={table.stack}>
        {words.says.map((text) => (
          <p key={text}>{text}</p>
        ))}
        <dl className={styles.questions}>
          {words.questions.map(({ asks, means }) => (
            <div key={asks}>
              <dt>{asks}</dt>
              <dd>{means}</dd>
            </div>
          ))}
        </dl>
        <p>{words.ends}</p>
      </div>
    </Panel>
  );
}

export function Introduction() {
  const { open, close } = useIntroduction();
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open && asked) place.current?.focus();
    asked = false;
  }, [open]);
  if (!open) return null;
  return (
    <div ref={place} tabIndex={-1} className={styles.introduction}>
      <IntroductionPanel
        onClose={() => {
          close();
          document.getElementById(ASK)?.focus();
        }}
      />
    </div>
  );
}
