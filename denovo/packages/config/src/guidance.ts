import { z } from 'zod';
import raw from '../data/ui/guidance.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const sentence = z.string().min(1);

/** Help text for the player's controls, keyed by control id (19_ui_ux_spec.md §6), so it can be edited without code. */
export const guidanceConfigSchema = versioned(1, {
  controls: z.record(
    z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/),
    z.strictObject({
      /** What the control is, in one plain sentence. */
      what: sentence,
      /** The measures it moves. */
      affects: z.array(sentence).min(1),
      /** Risks and lags. */
      risks: sentence.optional(),
    }),
  ),
});
export type GuidanceConfig = z.infer<typeof guidanceConfigSchema>;
export const guidanceConfig: GuidanceConfig = parseConfig('ui/guidance.json', guidanceConfigSchema, raw);
