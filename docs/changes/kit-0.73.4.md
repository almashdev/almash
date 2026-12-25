# Kit 0.73.4: the Save button in Lens can be read (REQ-113)

`lens/lens.css`: the main button (Visitors, Settings and Admin, Lens, Settings) is dark with white words, the same pair as a chosen tab. It took the brand's `--accent`, which is a pale tint in some brands, so its words could not be read.

Every brand: take the tag. The button needs no other step.

Three brands with a pale `--accent` also add one line to `src/app/globals.css`, for the figures, bars, the live dot and the replay cursor in Lens:
- AdRunners: `.lens { --accent: var(--brand-dark); }`
- Boook: `.lens { --accent: var(--accent-text); }`
- BuyBack: `.lens { --accent: var(--navy); }`

Ajar, CleanGuys, TokenRocket and Zillions already have a readable accent there.
