# Note for Agentic Testing: table on the 1-DsjCMO post is unreadable

**Post:** 12.11.2026 - Fresh empanelment of Aayush NRI LEPL Healthcare Private Limited under CGHS Hyderabad
**Live page:** https://uvsubbaiah-spec.github.io/postal-rulings/rulings-posts/1-DsjCMOumsyBrFALZnG-233SBrt5LHbh/post.html
**Blogger:** postalrulings.blogspot.com, post id 7409107164764201465
**Source file (Google Drive):** https://drive.google.com/file/d/1-DsjCMOumsyBrFALZnG-233SBrt5LHbh/view
**Source:** JPEG scan, 106 KB, of OM No. CGHS/MOA/HYD/2026-27/MSH/0184, dated 12-11-2026

## What is wrong

The HCO table in the post is hard to read. The header row is dark text on a dark gradient, and the table columns squeeze and overlap each other.

## Request 1: rescan the source

Please rescan the source file at a higher resolution so that the header and every table row are legible, then run the OCR again. Please confirm whether the rescan makes the header and table readable.

## Request 2, only if the rescan does not fix it: manual input

If the rescan still does not give a readable header and table, please transcribe the header and the table rows by hand from the source file above, and send the transcription with the source file attached.

## Note from our own check

The Blogger body of this post is correct. The problem is in the rendering code of the app, `index.html` (around line 406, the bundled table renderer). It sets the table to `table-layout: fixed` with a computed width, and it puts the header on a `--rl-grad` gradient with dark text. So a better scan may not fix the live page on its own. Please check the rendering as well as the scan.

Fixing `index.html` needs the owner's approval. Nothing in the app has been changed for this note.
