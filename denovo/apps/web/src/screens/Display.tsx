import { Panel, SegmentedControl } from '@denovo/ui';
import { usePrefs } from '../state/prefs';
import styles from './Settings.module.css';

const THEMES = [
  { value: 'vault', label: 'Vault (dark)' },
  { value: 'ledger', label: 'Ledger (light)' },
] as const;
const DENSITIES = [
  { value: 'compact', label: 'Compact' },
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'touch', label: 'Touch' },
] as const;

export function DisplayControls() {
  const { theme, density, setTheme, setDensity } = usePrefs();
  return (
    <dl className={styles.options}>
      <div>
        <dt>Theme</dt>
        <dd>
          <SegmentedControl label="Theme" value={theme} onValueChange={setTheme} options={THEMES} />
        </dd>
      </div>
      <div>
        <dt>Density</dt>
        <dd>
          <SegmentedControl label="Density" value={density} onValueChange={setDensity} options={DENSITIES} />
          <p className={styles.muted}>Compact fits more rows on screen. Touch gives every control a larger target.</p>
        </dd>
      </div>
    </dl>
  );
}

export function DisplayScreen() {
  return (
    <div className={styles.page}>
      <Panel title="Display">
        <DisplayControls />
        <p className={styles.muted}>These settings are kept in this browser.</p>
      </Panel>
    </div>
  );
}
