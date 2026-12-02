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

Open the [editable design](https://www.figma.com/design/SmjnJOpLjsoTvF5TCHaxNf/Untitled?t=5wkiy2S14PG56uBf-0&localFileKey=LOCAL_a3f1c930-9aa5-4896-bbfd-2ca166655f79) and select **Series Viral Box · AUD-07 · v0.1**. The seven base fixture frames use native editable layers. The original imported source is preserved unchanged in [design/aud-07-v0.1.json](design/aud-07-v0.1.json) with 203 nodes. A separate [v0.2 state draft](design/aud-07-v0.2-draft.json) appends 19 static variants using the same tokens; these variants are not synced to Figma. Figma Local previously inserted the base frames and the desktop Discover capture was inspected. Poster and player artwork areas use neutral color blocks pending owned or approved assets.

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


### Static state variant set — v0.2 draft

The checked-in schema now includes 19 authored state variants alongside the seven default journeys. These static drafts use the existing AUD-07 tokens and fixture visual language; they are not synced to the editable Figma source and have not received visual acceptance.

- Web discovery · Loading
- Web discovery · Empty
- Web discovery · Error
- Mobile discovery · Loading
- Mobile discovery · Empty
- Mobile discovery · Error
- Watch · Sign-in required
- Watch · Permission denied
- Watch · Grant expired
- Watch · Media unavailable
- Watch · Download failed
- My List · Signed out
- My List · Empty
- My List · Loading
- Account · Verification pending
- Account · Verification error
- Account · Password error
- Admin · Unauthorized
- Admin · Source error

### Schema-based contrast diagnostic

The structural audit also reports advisory WCAG contrast ratios for text whose solid background can be inferred from an earlier containing rectangle or its parent frame fill. This is a schema-level estimate: the source format has no opacity, blend, image-pixel or compositing model, so a reported pass cannot establish rendered contrast. Findings marked for review are diagnostic warnings, not structural errors. Unmapped text is listed as unassessed.

For this fixture schema, the audit evaluates stored foreground colors against inferred solid fills, using 4.5:1 for ordinary text and 3:1 for large text (24 px or 18.66 px bold). Verify actual screenshots and interactive states before acceptance.

### Static coverage audit — AUD-07 v0.2 draft

This audit is based on the checked-in draft at [design/aud-07-v0.2-draft.json](design/aud-07-v0.2-draft.json), not a live Figma inspection. It contains seven default journey frames, five hit-area frames and 19 appended state variants. The variants are static drafts; they do not replace the editable Figma source or visual QA.

| Screen | Existing frame | Covered in v0.2 draft | Missing design states or validation |
| --- | --- | --- | --- |
| Web desktop discovery | Desktop web · Discover | Provider/locale filters, paged cards, title links; loading, empty and error variants | Invalid cursor, long localized text; search behavior awaits an API contract |
| Web desktop title/watch | Desktop web · Title, playback and episodes | Canonical title, episode list, playback hit area | Sign-in required, playback denied/expired, media unavailable, download denied/expired, retry/error |
| Mobile discovery | Mobile web and native · Discover | 390 px layout, filters, cards, navigation and loading/empty/error variants | 320 px reflow, RTL and long translated labels |
| Mobile watch | Mobile web and native · Watch | 390 px video, episode list, playback action, sign-in/permission/expiry/media-unavailable and download-failed variants | Buffering and interruption, captions, rotation, download progress |
| Mobile My List | Mobile web and native · My List | Saved titles, resume action, signed-out, empty and loading variants | Error, unavailable title and progress restore failure |
| Mobile account | Mobile web and native · Account | Account settings, verification pending/error and password error variants | Verification success, session revocation confirmation/error |
| Admin desktop | Admin desktop · Source health and asset status | Source-health layout, unauthorized and source-error variants | Empty state; actual API data replacing illustrative rows and counts |

#### Static facts

- Main frame reference sizes are 1200 × 850 px for desktop and 390 × 844 px for phone. The 320 px breakpoint is not represented.
- The schema includes five hit-area frames across the default journeys; neither those examples nor the new state drafts establish that every interactive control meets the touch-target requirement.
- The draft uses the documented dark palette and type tokens. Contrast ratios are inferred from fills; text overflow, keyboard focus, zoom, reduced motion, screen-reader order and RTL behavior have not been visually or interactively validated.
- Artwork blocks remain neutral placeholders. No external or unapproved media should be added.

#### P4-01 completion gate

Run `pnpm design:audit` to check the v0.2 draft for required fields, unique IDs, supported node types, finite geometry, child bounds and expected frame inventory. This structural check does not inspect screenshots or determine visual/accessibility acceptance.

On AUD-07 v0.2 draft, the command reports 523 canvas nodes, seven default screens, five hit-area frames, 19 state-variant frames and zero structural errors. Its 326 inferred contrast pairs meet their configured thresholds; those inferred ratios are not rendered contrast evidence.

1. Reconnect the paired Figma plugin, inspect the current editable frames, and capture the desktop and each phone frame.
2. Compare the 19 static state drafts against the canonical Figma source, add omitted variants such as desktop title/watch failures, My List errors and session-revocation outcomes, then capture state screenshots.
3. Validate 320 px reflow, keyboard/focus, zoom, contrast, reduced motion, long localized labels and RTL order; record screenshots and resolved defects.
4. Check native navigation insets, captions, rotation, interrupted playback and download failure separately on iOS and Android.
5. Replace illustrative admin values with clearly identified design data and document the eventual API binding.
6. Record the final versioned Figma link and evidence in the P4-01 PR. Until then this static audit is planning evidence only, not design acceptance.
