/**
 * Client companies — the list behind "who has this been delivered to".
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY THIS IS A CLAIM AND NOT DECORATION
 *
 *  A logo wall is the single most load-bearing element on a training page: it
 *  is the only thing that answers "has this been done before, at a plant like
 *  mine". It is also the easiest thing to fake, and a faked one is worse than
 *  none — the first buyer who rings one of the names ends the credibility of
 *  the whole page.
 *
 *  So the rule this file enforces is: a company appears here only if the
 *  trainer can produce evidence (a signed proposal, an invoice, a participant
 *  list). The list is empty by default, and the section does not render at all
 *  until it is filled. That is deliberate — a section that says "we serve
 *  automotive, electronics, medical" is a claim about industries; a section that
 *  says "we trained JST Connectors" is a claim about a company, and it needs a
 *  name behind it.
 *
 *  ── Why logos are optional per client ───────────────────────────────────
 *  Displaying a client's mark needs their written permission, which the
 *  project does not hold for any of them. A name in type is a factual
 *  statement; a logo is a licence question. So `logo` is empty unless the
 *  trainer has the permission, and the row renders the name either way.
 * ════════════════════════════════════════════════════════════════════════
 */

import raw from '@/content/clients.json';

/** One company the training has been delivered to. */
export interface Client {
  /** Registered or trading name, spelled as the company spells it. */
  readonly name: string;
  /** What they make, for a reader who does not know the company. */
  readonly sector: string;
  /** Which modules, or "In-house programme" for a custom one. */
  readonly modules: string;
  /** Public URL of their mark, only with written permission. Empty is normal. */
  readonly logo: string;
}

interface ClientFile {
  clients?: Client[];
}

/**
 * The list, cleaned.
 *
 * A row without a name is dropped rather than rendered as an empty tile: a
 * blank slot in a logo wall reads as a missing logo, which is the opposite of
 * what the section is for.
 * @returns {readonly Client[]}
 */
export function listClients(): readonly Client[] {
  const file = raw as ClientFile;
  return (file.clients ?? [])
    .filter((client) => typeof client?.name === 'string' && client.name.trim() !== '')
    .map((client) => ({
      name: client.name.trim(),
      sector: (client.sector ?? '').trim(),
      modules: (client.modules ?? '').trim(),
      logo: (client.logo ?? '').trim(),
    }));
}

/** True when there is at least one company to show. */
export function hasClients(): boolean {
  return listClients().length > 0;
}
