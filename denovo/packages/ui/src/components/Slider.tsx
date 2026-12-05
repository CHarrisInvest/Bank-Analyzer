import * as RadixSlider from '@radix-ui/react-slider';
import styles from './Slider.module.css';

export interface SliderProps {
  readonly value: number;
  readonly onValueChange: (value: number) => void;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  /** Labels under the track at the ends, or one per step for a short scale such as 1 to 5. */
  readonly marks?: readonly string[];
  /** The value in words for screen readers, such as "Level 2, competitive". */
  readonly valueText?: string;
  readonly id?: string;
  readonly 'aria-label'?: string;
  readonly 'aria-labelledby'?: string;
  readonly 'aria-describedby'?: string;
  readonly disabled?: boolean;
  readonly className?: string;
}

/** A value on a scale. Arrow keys step; Home and End jump to the ends. */
export function Slider({ value, onValueChange, min, max, step = 1, marks, valueText, id, disabled, className, ...aria }: SliderProps) {
  return (
    <div className={className ? `${styles.wrap} ${className}` : styles.wrap}>
      <RadixSlider.Root className={styles.root} value={[value]} onValueChange={([next]) => next !== undefined && onValueChange(next)} min={min} max={max} step={step} {...(disabled ? { disabled } : {})}>
        <RadixSlider.Track className={styles.track}>
          <RadixSlider.Range className={styles.range} />
        </RadixSlider.Track>
        <RadixSlider.Thumb id={id} className={styles.thumb} aria-valuetext={valueText} {...aria} />
      </RadixSlider.Root>
      {marks ? (
        <div className={styles.marks} aria-hidden>
          {marks.map((mark, i) => (
            <span key={i}>{mark}</span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
