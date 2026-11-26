/**
 * Portal module copy — the member-facing half of each training module.
 *
 * Titles, durations and levels are read from `content/modules.json`, the same
 * file the public site and the admin panel use. This module only adds the
 * summary, outcomes and topic list, so the two lists cannot drift: there is
 * still exactly one place that says a module exists.
 */

import raw from '@/content/portal/modules.json';
import { MODULES } from '@/lib/modules';

export interface PortalModuleCopy {
  readonly slug: string;
  readonly tagline: string;
  readonly summary: string;
  readonly outcomes: readonly string[];
  readonly topics: readonly string[];
}

interface CopyFile {
  readonly modules: readonly PortalModuleCopy[];
}

/** A module as the portal shows it: shared facts + portal copy. */
export interface PortalModule {
  readonly slug: string;
  readonly title: string;
  readonly days: number;
  readonly level: string;
  readonly tagline: string;
  readonly summary: string;
  readonly outcomes: readonly string[];
  readonly topics: readonly string[];
}

const COPY = raw as CopyFile;

/** All seven modules, in the approved order. */
export const PORTAL_MODULES: readonly PortalModule[] = MODULES.map((module) => {
  const copy = COPY.modules.find((entry) => entry.slug === module.slug);
  return {
    slug: module.slug,
    title: module.title,
    days: module.days,
    level: module.level,
    tagline: copy?.tagline ?? '',
    summary: copy?.summary ?? '',
    outcomes: copy?.outcomes ?? [],
    topics: copy?.topics ?? [],
  };
});

/** Find one module by slug. */
export function findPortalModule(slug: string): PortalModule | null {
  return PORTAL_MODULES.find((module) => module.slug === slug) ?? null;
}

/** Short label for a module, used in tables and badges. */
export function moduleLabel(slug: string): string {
  if (!slug) return 'All modules';
  const found = findPortalModule(slug);
  if (!found) return slug;
  return `${found.slug.split('-')[0]?.toUpperCase() ?? ''} · ${found.title}`;
}
