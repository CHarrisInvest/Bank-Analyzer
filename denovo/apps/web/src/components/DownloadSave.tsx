import { Button } from '@denovo/ui';
import { useState } from 'react';
import { downloadBytes } from '../persist/download';
import { useGame } from '../state/game';

/** Hands over the game on this page as a file, and says so where it cannot. */
export function DownloadSave({ variant = 'secondary' }: { readonly variant?: 'primary' | 'secondary' }) {
  const [problem, setProblem] = useState<string | null>(null);
  const download = async () => {
    setProblem(null);
    try {
      const { bytes, fileName } = await useGame.getState().exportFile();
      downloadBytes(fileName, bytes);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The file could not be made.');
    }
  };
  return (
    <>
      <Button variant={variant} onClick={() => void download()}>Download a save file</Button>
      {problem ? <p role="alert">{problem}</p> : null}
    </>
  );
}
