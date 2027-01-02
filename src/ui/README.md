# @almash/kit/ui
The staff portal shell and primitives (tables, tabs, tiles, cards, filters, `Act` forms, toasts, door provider). Import styles once: `@almash/kit/ui/tokens.css` and `@almash/kit/ui/ui-kit.css`; override only the CSS variables in tokens.css for the brand. Wire up: `DoorProvider` with the business's server actions; `registerTones` for its status words.


## Button motion (REQ-075)
Import `@almash/kit/ui/button-motion.css` after the brand's button CSS and mount `<ButtonMotion />` (from `@almash/kit/ui/button-motion`) once in the root layout. It adds a pointer spotlight, a magnetic pull and a 3D ledge on the primary button, a progress bar on `aria-busy`, and a drawn-in underline on `.btn--quiet`. Mouse and full motion only. A brand whose buttons use other class names adds `data-bm="primary|ghost|quiet|sm"` to them. Set `--bm-ledge`, `--bm-glow`, `--bm-glow-ghost` on `:root` in the brand's own colours.

On/off settings use `<input type="checkbox" role="switch" class="switch">` (same CSS file): the knob springs across and stretches while pressed. Colours: `--bm-switch-on`, `--bm-switch-off`, `--bm-focus`.

## Notification pill (REQ-095)
One pill at the top of the screen replaces every toast. Import `@almash/kit/ui/pill.css` once, then call `showPill({ message, tone: 'ok' | 'error' | 'info' | 'loading', detail, ms, action: { label, run }, href, progress })` or `pill.promise(p, { loading, success, error, retry })` from `@almash/kit/ui/pill` (a page that needs only the pill; `@almash/kit/ui` also exports it). A new call morphs the same pill. `toast()` and the native app's alert banner already use it, so a brand only adds the CSS import and deletes its own `.ad-toast`, `.ad-toasts` and `.as-toast` rules. The pill sends a `cc:pill` window event with its tone for a brand's sounds.

A form's own confirmation goes in the pill with `<Said text at />` from `@almash/kit/ui/said`; a page that comes back with `?ok=1` uses `<SaidOnce text params={['ok']} />`, which shows once and cleans the address. Refusals stay beside the form.

## Today head (REQ-159)
The staff portal's first screen. Import `@almash/kit/ui/today.css`, then render `<TodayHero eyebrow title lead actions tiles link={Link} />` from `@almash/kit/ui/today`: a dark head with the day, the main actions and the figures as tiles. An `urgent` tile turns red above zero, a zero tile goes quiet. Lists under it use `.today-rows`: `li.today-row` with `.today-row__main`, `a.today-row__open` (the whole row opens it) and `.today-row__acts`. Colours: `--today-bg`, `--today-accent`, `--today-accent-ink`, `--today-tile`, `--today-tile-ink`, `--today-note`, `--today-mark`, `--today-danger`, `--today-radius`.

## Date fields (REQ-159)
Swap `<input type="date">` for `<DateField>` from `@almash/kit/ui/date-field` and import `@almash/kit/ui/date-field.css` once. The form posts the same `name` with the same `yyyy-mm-dd`, so the server does not change. It takes `name`, `id`, `value`, `defaultValue`, `min`, `max`, `required`, `disabled`, `className` and `onChange` (`e.target.value`), plus `disabledDates={['2027-01-10']}` and an optional `label`. A first and last day: `<DateRangeField startName="check_in" endName="check_out" startLabel="Check-in" endLabel="Check-out" min={today} required />` (two sibling fields, one calendar, `onChange({ from, to })`). A range cannot run over a disabled day.

A `ref` that sets `.value` or `.min` on the input does not work: use state or `DateRangeField`. The fields need JavaScript. Dates only: a time stays the brand's own field.

The calendar is a sheet on a phone and sits beside the field on a computer. A phone's box takes a typed date (digits only are enough) and the calendar button opens the sheet. Keys: Down opens it, arrows move by day and week, Home and End by week ends, Page Up and Down by month (with Shift by year), Escape closes. A field also takes a typed date. Colours: `--df-accent`, `--df-accent-ink`, `--df-range`, `--df-bg`, `--df-ink`, `--df-muted`, `--df-line`, `--df-radius`.
