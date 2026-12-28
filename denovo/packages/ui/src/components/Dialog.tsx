import * as RadixDialog from '@radix-ui/react-dialog';
import { useRef, type ReactNode, type RefObject } from 'react';
import { Button } from './Button';
import styles from './Dialog.module.css';
import { InWindow } from './HeadingLevel';
import { CloseIcon } from './icons';

export interface DialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  /** One or two sentences under the title, read out with it. */
  readonly description?: string;
  /** The actions, primary last. */
  readonly footer?: ReactNode;
  readonly width?: 'narrow' | 'medium' | 'wide';
  /** What takes the focus on closing where what opened the dialog goes with what was done in it. */
  readonly returnTo?: RefObject<HTMLElement | null> | undefined;
  readonly children?: ReactNode;
}

/** A modal dialog: focus is held inside it, Escape closes it, and focus returns to what opened it, unless it has been moved on already. */
export function Dialog({ open, onOpenChange, title, description, footer, width = 'medium', returnTo, children }: DialogProps) {
  // The dialog is opened from state, not from a trigger element, so it notes what had focus when
  // it opened and hands focus back there on closing.
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  const instead = useRef(returnTo);
  instead.current = returnTo;
  if (open && !wasOpen.current && typeof document !== 'undefined') opener.current = document.activeElement as HTMLElement | null;
  wasOpen.current = open;
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={styles.scrim} />
        <RadixDialog.Content
          className={styles.dialog}
          data-width={width}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            // This comes a moment after the dialog is gone. A focus moved on by then stays where it is, or the next key would go to the button
            // left behind. A dialog under this one that took it for want of anything else, as what had it went, has not been moved to.
            const at = document.activeElement;
            if (at && at !== document.body && at.getAttribute('role') !== 'dialog') return;
            if (instead.current?.current) instead.current.current.focus();
            else if (opener.current?.isConnected) opener.current.focus();
          }}
          {...(description ? {} : { 'aria-describedby': undefined })}>
          <header className={styles.header}>
            <RadixDialog.Title className={styles.title}>{title}</RadixDialog.Title>
            <RadixDialog.Close asChild>
              <Button variant="quiet" icon={<CloseIcon />} aria-label="Close" />
            </RadixDialog.Close>
          </header>
          {description ? <RadixDialog.Description className={styles.description}>{description}</RadixDialog.Description> : null}
          {children ? <div className={styles.body}><InWindow>{children}</InWindow></div> : null}
          {footer ? <footer className={styles.footer}>{footer}</footer> : null}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
