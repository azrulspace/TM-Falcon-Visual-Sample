# Event table and Create event audit

Date: 21 Dec 2026. Scope: the event table (Event inbox and the Events tab of each threat) and the Create event page.
No token changed.

## Event table

| Severity | Finding | Fix |
| --- | --- | --- |
| High | 487 events wait for an operator, but no column showed which. | Status column, neutral, so the risk level stays the only colour. |
| High | Opacity on token classes gives no CSS: active filter chips and the Manual mark had no fill, the selected card had no highlight. | Solid tokens and `-tint` tokens. |
| Medium | Header text started 4 px left of the cell text. | Header and cells share `px-3`. |
| Medium | Rows of 80 px showed few events. | 64 px. |
| Medium | At 1440 px the threat table scrolled sideways. | Widths fit 1440 px. In the inbox only Case is off screen. |
| Medium | "2h ago" on every row did not tell events apart. | Date and time under the relative time. |
| Medium | The snapshot and the event id could not be reached by keyboard. | A button and a link. |
| Medium | "Medium (AI: not rated)" could run into the next column. | It wraps to a second line. |
| Low | Camera icon, activity icon and an outlined tag button repeated on every row. | Icons removed, tag button without frame. |
| Low | Own sort header, own pagination, palette colours, glass and 11 px text. | Shared `TableParts`, tokens, `text-xs`. |
| Low | Create case showed in the card menu of threat pages, which have no cases. | Hidden there too. |

## Create event

| Severity | Finding | Fix |
| --- | --- | --- |
| High | The form used half the page and the rest was empty. | Two columns of bento cards: where, what, evidence. |
| Medium | The map appeared only after a site was chosen and pushed the form down. | Its place is kept from the start. |
| Medium | Browser radios and select arrow did not match the design system. | Choice cards with icons, own chevron in `SelectInput`. |
| Medium | Create event sat below the fold. | Action bar that stays in view from tablet up. |
| Low | File fields looked like text inputs. | Slots that also take a dropped file. |
| Low | The 500 character limit showed only as an error. | Counter. |

## Update, 21 Dec 2026

- The header uses `bg-accent` with a `border-border-strong` line, so it is clearly different from the rows
  in both themes. All threat tables use the same header.
- Rows show a larger snapshot (80 by 48 px) with the street under the activity, and "Camera" or
  "Reported by a person" as the source.
- shadcn table was the reference for spacing, one line per row and quiet row hover. Colours and sizes are ours.
- Create case is not shown for Animal and rodent.
