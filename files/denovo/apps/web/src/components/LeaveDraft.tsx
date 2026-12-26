import { Button, Dialog } from '@denovo/ui';
import { useRouter } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';

const pathOf = (hash: string) => hash.replace(/^#/, '').split('?')[0];

/**
 * Asks before a screen is left that would lose what the player has drawn up on it: by the browser's Back and Forward, a link,
 * or a key. The router's own way of asking undoes a move of the browser by counting its entries, and a plain link of ours adds
 * one it has not numbered: so the move is undone here, and plain links are held before they are followed.
 */
export function LeaveDraft({ unsaved, children }: { readonly unsaved: boolean; readonly children: string }) {
  const { history } = useRouter();
  /** What leaving would do, while the player is asked. */
  const [leave, setLeave] = useState<(() => void) | null>(null);
  const passing = useRef(false);
  useEffect(() => {
    if (!unsaved) return;
    passing.current = false;
    const { hash: here } = window.location, state: unknown = window.history.state;
    const stays = (hash: string) => passing.current || pathOf(hash) === pathOf(here);
    // Enter is taken as it goes down: the same press would otherwise go on to a button of the question it opens.
    const onLink = (event: MouseEvent | KeyboardEvent) => {
      if ('key' in event ? event.key !== 'Enter' : event.button !== 0) return;
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (!link?.hash.startsWith('#/') || link.target || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || stays(link.hash)) return;
      event.preventDefault();
      event.stopPropagation();
      const { hash } = link;
      setLeave(() => () => {
        window.location.hash = hash;
      });
    };
    const unblock = history.block({
      enableBeforeUnload: false,
      blockerFn: ({ action, nextLocation: { href } }) => {
        if (action === 'REPLACE' || stays(href)) return false;
        if (action === 'PUSH') {
          setLeave(() => () => history.push(href));
          return true;
        }
        // The browser has moved already. This screen's address is put after the one it moved to, so that leaving is one step back.
        History.prototype.pushState.call(window.history, state, '', here);
        setLeave(() => () => window.history.back());
        // Never answered: refused, the router would undo the move itself.
        return new Promise<boolean>(() => undefined);
      },
    });
    document.addEventListener('click', onLink, { capture: true });
    document.addEventListener('keydown', onLink, { capture: true });
    return () => {
      unblock();
      document.removeEventListener('click', onLink, { capture: true });
      document.removeEventListener('keydown', onLink, { capture: true });
    };
  }, [unsaved, history]);
  return (
    <Dialog
      open={leave !== null}
      onOpenChange={(open) => (open ? undefined : setLeave(null))}
      title="Leave without signing?"
      description={children}
      width="narrow"
      footer={
        <>
          <Button
            onClick={() => {
              setLeave(null);
              passing.current = true;
              leave?.();
            }}
          >
            Leave and drop it
          </Button>
          <Button variant="primary" onClick={() => setLeave(null)}>
            Stay on this screen
          </Button>
        </>
      }
    />
  );
}
