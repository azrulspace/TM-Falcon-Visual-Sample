# History workspace: ranked table down to DP

Short design, agreed in conversation on 23 Dec 2026.

## Why

Operations users use History and patterns (Animal and rodent) to find where faults keep happening so
they can prevent them. The place they act on is the distribution point (DP). The ranked table stops at
the network element today, and "element" is TM jargon (`NE ID`) that a new user does not read as a cable.

## Data

- TM tickets name state, exchange and cable (`NE ID`) on every ticket and the cabinet on about 70%.
  DP is not a TM column. FALCON's asset register will hold every DP under its cabinet, so the
  prototype assumes that link exists.
- Until the real TM files are imported (next task), every ticket in the workspace gets a cabinet and a DP:
  the cabinet on the ticket when there is one, otherwise a sample one on its feeder; a sample DP under
  the cabinet in TM's code format (`MAG_C013M_DP0004`). Junction cables have no cabinet or DP.

## Approaches

- **A. Import the real TM tickets first.** Real numbers, but it replaces the data under every chart and
  test. Its own task, next.
- **B. Enrich the current tickets with cabinet and DP (chosen).** Only the table and its filters change;
  the table works the same once A lands.

## Design

- **Where** (the trail) and **Rank** (which level the rows are) are separate. Levels: State, Exchange,
  Cable, Cabinet, DP. Rank offers only the levels below Where and defaults to the next one down.
- Clicking a row name narrows Where to it and ranks the next level down. Junction cables and DPs do not open further.
- Cable and cabinet become filters in the address (`cable`, `cab`), like state and exchange, so links
  reproduce the view and the charts narrow too. Rank is `rk`, left out when it is the default.
- Rows below the direct level name what they sit under on a second line (the cable).
- New column: Last ticket. Ticket records gain a DP column.
- "Element" becomes "Cable" in every label of History and patterns (Feeder or Junction as the kind).
- Fault rate stays exchange-level only: unavailable inside a cable or below.

## Left to the builder

Layout of the Rank control; exact copy of notes and empty rows.
