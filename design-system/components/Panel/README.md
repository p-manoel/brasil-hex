The framed surface for a city, a state or an action. The wide head and curved shoulders mark something the player opened; use one framed panel at a time.

Provide a `bh-panel__head` with one `bh-title`, a `bh-rule` and a `bh-close`, then a `bh-panel__body`. Add `bh-arrow` buttons only when there is a previous and next item of the same kind.

- Dock it to the left on desktop, 480 to 600px wide, from the top bar to the bottom margin.
- On a phone it is a sheet that rises from the bottom, full width, at most 88% of the height. The map stays visible above it.
- `bh-panel plain` has no shoulders: small tools attached to the minimap.
- Group content with `bh-cap` captions and `bh-inset`. Never put a framed panel inside another.
