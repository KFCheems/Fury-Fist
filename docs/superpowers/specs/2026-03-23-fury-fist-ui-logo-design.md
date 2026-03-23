# Fury Fist UI And Logo Design

Date: 2026-03-23
Project: Fury Fist
Status: Approved for planning with implementation-time micro-tuning allowed

## Context

Fury Fist is a playable Godot 4.6 arcade brawler with a pseudo-3D beat-'em-up structure, bilingual presentation, and a current UI language built around blue-gold retro arcade panels. The existing main menu, role select, and theme resources already establish a usable structure, but the overall brand system is still closer to a functional prototype skin than a unified game identity.

The goal of this design is to produce a cohesive brand package that upgrades:

- the game logo
- the main menu presentation
- the fighter select screen
- the battle HUD

The work should preserve the existing flow and logic where practical, while making the game feel like a deliberate, shippable identity rather than a collection of isolated interface pieces.

## Approved Direction

The approved direction is:

- Primary style: Street Poster
- Emotional reference: Japanese delinquent arcade poster
- Logo hierarchy: English primary mark, Chinese subtitle
- Layout strategy: responsive across both 4:3 and 16:9, with scalable composition rather than separate disconnected visual systems
- Scope recommendation: medium redesign, not a ground-up UI framework rewrite

This means the project should not lean into:

- clean esports broadcast UI
- glossy cyber-neon futurism as the main brand voice
- overly decorative sticker-wall chaos
- soft rounded mobile-game styling

## Design Goals

- Make the game feel like a hot-blooded street-fight poster you can play.
- Keep information fast to read during gameplay.
- Unify logo, menus, and HUD under one visual language.
- Preserve the current scene flow and most existing interaction logic.
- Support both 4:3 and 16:9 through layout adaptation, not visual fragmentation.

## Visual Language

### Overall Tone

The UI should evoke 1990s Japanese delinquent manga covers, arcade cabinet attract screens, and street-fight event posters. The feel should be aggressive and theatrical, but still readable and production-friendly.

The intended balance is:

- strong
- dramatic
- printed-poster-like
- readable under motion

The intended balance is not:

- sterile
- modern-minimal
- hyper-digital
- cluttered

### Core Palette

The approved palette shifts away from the current blue-dominant system and makes warm poster colors the primary identity.

- Poster Black: `#240907`
- Blood Rust: `#6A2016`
- Impact Orange: `#FF8B4D`
- Headline Gold: `#FFD56F`
- Paper White: warm off-white for subtitle text and secondary labels

Usage rules:

- dark red-black backgrounds carry the scene
- gold is the hero color for titles and key highlights
- orange is used for emphasis, impact edges, active states, and strike accents
- off-white is used for supporting labels and bilingual secondary text

Blue may remain in isolated legacy effects if needed for transition, but it should no longer define the primary brand look.

### Typography Direction

The main title style should use a heavy, condensed, forward-leaning display treatment. The intended feeling is closer to a printed action poster than to an esports overlay or a rounded UI font.

Typography rules:

- `FURY FIST` is always the dominant wordmark
- `热血飞拳` appears as the supporting subtitle, not as a competing co-primary lockup
- large display text should feel compressed, forceful, and slightly italicized or slanted
- supporting text should stay legible and stable, especially inside menus and stat areas

### Decorative Motifs

Allowed motifs:

- stamp seals
- speed lines
- ticket or poster-edge framing
- burst shapes for impact callouts

Disallowed overuse:

- dense sticker layering
- graffiti noise that reduces readability
- excessive ornamental frames on every component

The system should feel forceful, not messy.

## Logo System

### Primary Logo

The primary logo uses:

- English main mark: `FURY FIST`
- Chinese subtitle: `热血飞拳`
- gold headline fill with red-orange depth or outline treatment
- slanted, heavy, impact-driven title composition

The logo should feel like a title printed across a fight poster. It must be bold enough to lead the main menu and strong enough to stand alone in promotional materials.

### Secondary Marks

The brand system may include:

- a compact title variant for menu headers and small UI lockups
- a badge or stamp variant using `FF` or a short club/fight emblem treatment
- a subtitle usage pattern where the Chinese title sits below the English wordmark with clear hierarchy

These are support marks, not replacements for the main logo.

### Responsive Behavior

- In 4:3, the logo should stack more tightly and occupy vertical emphasis.
- In 16:9, the logo may spread more horizontally and leave room for character art.
- The logo should never become so wide that the subtitle becomes visually lost.

## Main Menu Design

### Structure

The main menu keeps the current high-level logic but changes the composition into a poster-like scene:

- top-left or upper-left: primary logo
- left side: ticket-style menu panel
- right side: large fighter silhouette or character art zone
- background: warm poster gradient with restrained motion or print-energy accents

The menu should feel like an event poster with playable options attached to it.

### Menu Panel

The menu container should resemble a printed ticket, fight card, or event panel rather than a generic glowing game box.

Key traits:

- warm dark base
- orange-gold edges
- occasional cutout or notch detail
- bold focused state

The selected item should transform into a prominent gold-orange highlight strip, as though the option has been brushed or stamped for emphasis. Non-selected items should remain readable but clearly secondary.

### Visual Hierarchy

Priority order:

1. logo
2. selected action
3. fighter artwork zone
4. secondary menu actions

The current menu should feel more theatrical without becoming slower to scan.

### Responsive Behavior

- In 4:3, the menu panel and artwork become denser and more vertically compressed.
- In 16:9, the right-side artwork may expand and the logo can breathe more.
- The layout must stay recognizable as one design system across both aspect ratios.

## Fighter Select Design

### Structure

The role select screen should resemble a cast poster or arcade fighter lineup:

- top-left: section title and subtitle
- left panel: current fighter info
- right side: large fighter hero area
- bottom strip: all available fighters as selectable roster cards

This preserves the current functional model while improving the emotional read and character focus.

### Current Fighter Info Panel

The info panel contains:

- fighter name
- short descriptor or skill summary
- core stat bars

The panel should read like a spotlight card rather than a generic data box. Stat bars should use the same warm gold-orange energy as the rest of the package.

### Roster Strip

The bottom roster should present all fighters as consistent character cards. The selected fighter card becomes visually dominant through a brighter ticket or poster-card treatment.

This strip should remain easy to navigate with existing input logic.

### Responsive Behavior

- In 4:3, the hero art shrinks slightly and the info panel tightens.
- In 16:9, the hero art gets more room while the bottom roster remains a stable horizontal anchor.

## Battle HUD Design

### Principle

The HUD should remain immediately legible, but its containers and accents should match the poster system. It should not become a clean broadcast overlay. It should feel like fight information layered onto an action poster.

### Top HUD

Top-of-screen layout remains structurally familiar:

- left life/name block
- center round state or KO core
- right life/name block

This preserves instant readability. The redesign should change styling, not basic comprehension.

### Life And Power Presentation

Life and power bars should be embedded in warm ticket-like containers with gold-orange fill logic. Damage should read clearly and feel physical.

Recommended behavior:

- life depletion uses a gold-to-orange wipe feeling
- hit feedback can briefly flash warmer red accents
- containers remain strong enough to read against busy backgrounds

### Center Core

The center info block may use a seal, badge, or event-mark treatment for:

- KO
- round state
- timer or equivalent core match state

It should feel special, but it cannot dominate the whole screen.

### Combo And Impact Callouts

Combo count and similar short-lived gameplay callouts should use burst-like shapes or poster stamps. These should appear energetic and celebratory, then leave quickly.

They should not linger as giant permanent overlays.

### Bottom Status Elements

Secondary state indicators such as guard, grab, rage, or assist conditions can use smaller tokens or ticket tabs near the lower screen edge. These should remain lower-priority than life, KO state, and active combat.

### Responsive Behavior

- In 4:3, combo bursts shrink and move outward to protect center screen readability.
- In 16:9, life bars may stretch wider while the center state stays fixed.

## Motion Direction

The motion language should support the poster system rather than contradict it.

Preferred motion:

- short pop-in scale for combo bursts
- decisive wipes for bar changes
- restrained emphasis pulses on selected menu items
- limited seal/stamp entrance motion for key state changes

Avoid:

- floaty modern UI easing everywhere
- excessive hover shimmer
- noisy esports-style perpetual animation

## Implementation Boundaries

This is a medium redesign. The implementation should:

- reuse current scene flow where possible
- retain existing menu and role selection logic where practical
- prefer theme and layout layer updates over invasive gameplay rewrites
- introduce new logo assets and UI art where necessary

This implementation should avoid:

- rewriting the entire application controller unless required
- rebuilding the whole UI architecture from zero
- adding unrelated feature scope during the visual redesign

## Deliverables

The redesign effort should produce:

- a new primary Fury Fist logo
- compact and support logo variants
- refreshed main menu UI
- refreshed fighter select UI
- refreshed battle HUD styling
- responsive behavior for both 4:3 and 16:9

## Review Notes

User-approved checkpoints during brainstorming:

- brand and logo direction: approved
- main menu and fighter select direction: approved
- battle HUD direction: approved with implementation-time flexibility

The HUD wording from the user indicated openness to trying the proposed direction rather than demanding another concept round. This should be treated as sufficient approval for planning, while leaving room for small tuning during implementation.
