# Meghan Games homepage

## December 2 card removal

Published homepage build **9f38cc6** removes the Maxton/Aaron Grade 5 cards and both corresponding pretest-prototype cards. Nine cards remain, including Finnbar reading. Version `807ed0da-d954-45b7-b0c3-5db2dfa31843` is verified live at 100%; all ten public files and desktop/iPad-size rendering match. [Exact publication and one-minute check](../../docs/homepage-card-removal-2026-12-02.md). Historical records below describe earlier homepage states.


## November 4 Academy branding publication

The existing Mandarin card is now published as **Mandarin Ninja Academy**, leading to the approved canonical family app. Homepage version `a1731526-7ea1-4627-a89f-9247bb9e2109`; all ten homepage files and three desktop/iPad layouts verified. Only the card heading, accessible link label and SVG title changed. The ten cards, Saoirse button and all destinations remain intact. [Exact release and handoff](../../docs/academy-homepage-2026-11-04.md). Historical records below describe earlier site states; the current Academy card opens the shared parent account entry.

## October 21 standalone Grade 5 update

The source below was reconciled with the actual ten published assets from homepage Worker version `9bb835ab-c243-435a-8989-3dcfac46d725`, which has seven game cards plus the separate Saoirse Quest button. Preserve that newer live content, not the historical three-card source. The new **5th grade Dojo** eighth card points to its independent `5thgradedojo.meghangames.com` site and accurately identifies browser/device-only saving. All other links, art, CSS and scripts remain as published. See the standalone deployment record and STATUS for completed publication/verification; the historical notes below do not describe the current full project catalog.

This is the static source for the existing `meghangames-home` Cloudflare Worker at https://meghangames.com/. It is not the EduGames Worker or one of the grade applications.

The seven public homepage assets were recovered from the live site on October 5, 2026 because no homepage source checkout was present in the inspected project directories. Existing design, art, EduGames link, and Stroke-order link are preserved. The Ninja Dojo card now has three grade links on `ninjadojo.meghangames.com`, sharing one parent session. Existing separate grade addresses were also updated without erasing their browser data.

Previous live Worker version retained for rollback: `5d1f2f52-b5c2-46e5-a33c-132bfffbf83c`, deployment `ed4a6859-5e75-4bf1-b8e8-16372390f69d`. The original version is static-assets-only with no bindings, compatibility date `2026-10-04`, and existing custom domain `meghangames.com`. Do not redeploy the separate `meghangames-ninjadojo` copy or change DNS as part of a homepage link update.

Validate all local asset references and direct grade URLs. Check desktop and iPad-sized layouts, keyboard access, 48-pixel link targets, and image loading. Deploy with the existing authorized Wrangler connection using this directory's explicit config; retain domain settings and variables. Verify the public homepage and each destination after publication. Record the new version in the release record.
