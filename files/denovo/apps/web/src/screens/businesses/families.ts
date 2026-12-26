/**
 * Where a family of businesses adds what is its own to the business page. A component listed here for a line is shown on
 * the page of each business of that line, under the panels every business has: its figures, its files and its orders.
 * It is handed the whole view the page asked for once, and asks the engine for nothing the view already holds.
 */
import type { ComponentType } from 'react';
import type { Business, BusinessesView } from './words';

export interface FamilyProps {
  readonly view: BusinessesView;
  readonly business: Business;
}

export const FAMILY_PANELS: Readonly<Partial<Record<string, ComponentType<FamilyProps>>>> = {};
