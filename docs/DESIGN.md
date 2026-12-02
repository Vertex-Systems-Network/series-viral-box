# AI design workflow

The design agent owns the design from exploration through final specification and visual QA. Start from the product journeys and use ReelFren/DramaFren as flow references. Use Series Viral Box branding and owned or fixture visuals.

1. Design discovery, provider browse, search, title detail, watch/episode selection, and download journeys. Include mobile navigation, watch progress, bookmarks and admin sync/asset monitoring. Define loading, empty, error, restricted, unavailable and long-title states.
2. Produce web desktop/mobile, native iOS/Android and admin layouts. Supply tokens for color, typography, spacing, focus and motion. Document keyboard, screen reader, touch targets, captions and reduced motion. Check localization and RTL variants before calling relevant designs complete.
3. Publish one versioned source design link and an implementation spec with annotated components, responsive behavior, assets and interaction rules. Keep token values in the repo when implemented. An agent with design tooling finalizes the source, and an implementation agent compares builds to it and records screenshots and differences.
4. Final design acceptance requires complete screen/state coverage, contrast and focus checks, native playback/download interactions, and resolved visual defects. Record the version and QA evidence in the P4-01 PR. Later visual changes update the source design and spec together.


## Catalog implementation checkpoint

The read-only Next.js slice covers provider and locale filtering, paged catalog results, and the title and episode detail view. A single column layout applies at narrow widths, filter controls expand on phones, and long title names wrap in grid cards and detail headings. Filters and pagination use addressable URLs. Native links and form controls retain keyboard navigation, visible focus, and browser history. Status text covers empty results, an invalid cursor, unavailable titles, and upstream failure.

The implemented catalog uses the existing fixture visual palette with dark surfaces, warm link and focus colors, and a system sans fallback. The final design source, visual acceptance, search interaction, RTL acceptance, watch and download flows, signed-in library, admin and native screens remain separate from this checkpoint.

## AUD-07 design v0.1

Open the [editable design](https://www.figma.com/design/SmjnJOpLjsoTvF5TCHaxNf/Untitled?t=5wkiy2S14PG56uBf-0&localFileKey=LOCAL_a3f1c930-9aa5-4896-bbfd-2ca166655f79) and select **Series Viral Box · AUD-07 · v0.1**. The seven fixture frames use native editable layers. The imported source is preserved in [design/aud-07-v0.1.json](design/aud-07-v0.1.json). Figma Local inserted 203 nodes and the desktop Discover capture was inspected. Poster and player artwork areas use neutral color blocks pending owned or approved assets.

| Frame | Implementation contract |
| --- | --- |
| Desktop Discover | Preserve provider and locale filters and cursor URLs. Search needs a documented API contract before enabling it. Keep title cards keyboard-focusable and wrap long names. |
| Desktop title and watch | Preserve canonical title identity. List episodes in API order. Request playback and download grants separately, and label the current episode. |
| Mobile Discover | Reflow filters and two-column cards into one column when needed. Reserve space for viewport insets and the bottom navigation. |
| Mobile Watch | Keep video above actions and the episode list. Use the platform's caption and full-screen controls. Present download only when permitted and show progress and failure. |
| Mobile My List | Separate saved titles and active progress. Require a session, restore the saved position, and preserve the empty state. |
| Mobile Account | Expose verification, password and session controls. Announce success and error without shifting focus out of the settings flow. |
| Desktop admin | Keep source health, media status and viewer support distinct. Require authorized operator access. Replace the illustrative counts and rows with actual API data. |

### Implementation tokens

| Token | Value |
| --- | --- |
| Canvas / panel / divider | `#151619` / `#222329` / `#32343C` |
| Text / secondary text | `#F4F2EF` / `#C3C3CA` |
| Action and focus / healthy | `#E4BE8C` / `#9CDBBC` |
| Type | Inter with a system sans fallback |
| Layout | 1200 px desktop reference, 390 px phone reference, 20 px phone gutter, 44 px minimum control height |

### Acceptance still open

- Compare the live catalog against the desktop and phone frames and check 320 px reflow, keyboard focus, zoom, reduced motion, high contrast, and long text.
- Add and review loading, empty, network-error, sign-in-required, permission-denied, expired-grant, and media-unavailable variants. Test localized labels and RTL ordering, then capture review evidence for each affected journey.
- Validate iOS and Android separately for navigation insets, captions, rotation, interrupted playback and download behavior. Treat both platforms as pending until shared contracts and device checks pass.
- Keep viewer session and OAuth mutations same-origin, retain browser-bound callbacks and cookie behavior, and preserve the existing loopback admin boundary until production operator authentication is ready.


### Schema-based contrast diagnostic

The structural audit also reports advisory WCAG contrast ratios for text whose solid background can be inferred from an earlier containing rectangle or its parent frame fill. This is a schema-level estimate: the source format has no opacity, blend, image-pixel or compositing model, so a reported pass cannot establish rendered contrast. Findings marked for review are diagnostic warnings, not structural errors. Unmapped text is listed as unassessed.

For this fixture schema, the audit evaluates stored foreground colors against inferred solid fills, using 4.5:1 for ordinary text and 3:1 for large text (24 px or 18.66 px bold). Verify actual screenshots and interactive states before acceptance.

### Static coverage audit — AUD-07 v0.1

This audit is based on the checked-in schema at [design/aud-07-v0.1.json](design/aud-07-v0.1.json), not a live Figma inspection. It contains seven main screen frames and five hit-area frames. Each main frame currently represents a default state; the table separates screens already represented from state and validation gaps.

| Screen | Existing frame | Covered in v0.1 | Missing design states or validation |
| --- | --- | --- | --- |
| Web desktop discovery | Desktop web · Discover | Provider/locale filters, paged cards, title links, search hit area | Loading, no results, API/network error, invalid cursor, long localized text; search behavior awaits an API contract |
| Web desktop title/watch | Desktop web · Title, playback and episodes | Canonical title, episode list, playback hit area | Sign-in required, playback denied/expired, media unavailable, download denied/expired, retry/error |
| Mobile discovery | Mobile web and native · Discover | 390 px layout, filters, cards and navigation | 320 px reflow, loading/empty/error variants, RTL and long translated labels |
| Mobile watch | Mobile web and native · Watch | 390 px video, episode list and actions, playback hit area | Permission/expiry/media failure, buffering and interruption, captions, rotation, download progress/failure |
| Mobile My List | Mobile web and native · My List | Saved titles and resume hit area | Signed-out, empty, loading/error, unavailable title and progress restore failure |
| Mobile account | Mobile web and native · Account | Account settings and password-change hit area | Verification success/error/expired, password failure, session revocation confirmation/error |
| Admin desktop | Admin desktop · Source health and asset status | Source-health and media-status layout | Authorized/denied/empty/error states; actual API data replacing illustrative rows and counts |

#### Static facts

- Main frame reference sizes are 1200 × 850 px for desktop and 390 × 844 px for phone. The 320 px breakpoint is not represented.
- The schema includes four 44 px hit-area examples, but that does not establish that every interactive control meets the touch-target requirement.
- The file describes a dark palette and type tokens. Contrast, text overflow, keyboard focus, zoom, reduced motion, screen-reader order and RTL behavior have not been visually or interactively validated.
- Artwork blocks remain neutral placeholders. No external or unapproved media should be added.

#### P4-01 completion gate

Run `pnpm design:audit` to check the checked-in schema for required fields, unique IDs, supported node types, finite geometry, child bounds and the v0.1 frame inventory. This structural check does not inspect screenshots or determine visual/accessibility acceptance.

On AUD-07 v0.1, the command reports 203 canvas nodes, seven screens, five hit-area frames and zero structural errors.

1. Reconnect the paired Figma plugin, inspect the current editable frames, and capture the desktop and each phone frame.
2. Add explicit loading, empty, error, sign-in-required, permission-denied, expired-grant and media-unavailable variants for affected journeys.
3. Validate 320 px reflow, keyboard/focus, zoom, contrast, reduced motion, long localized labels and RTL order; record screenshots and resolved defects.
4. Check native navigation insets, captions, rotation, interrupted playback and download failure separately on iOS and Android.
5. Replace illustrative admin values with clearly identified design data and document the eventual API binding.
6. Record the final versioned Figma link and evidence in the P4-01 PR. Until then this static audit is planning evidence only, not design acceptance.
