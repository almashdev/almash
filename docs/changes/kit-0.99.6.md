# Kit 0.99.6: button-motion.css builds on Tailwind 3 (REQ-135)

**Fault.** Zillions did not build with kit 0.99.3 to 0.99.5: "`@layer base` is used but no matching `@tailwind base` directive is present".

**Cause.** Tailwind 3 takes a bare `@layer base` for its own. A site that imports `ui/button-motion.css` from its layout, not from the file
with the Tailwind directives, stops there. Tailwind 4 has no such rule.

**Fix.** The layer is `base.kit`: inside `base` on Tailwind 4, a plain layer of the browser on Tailwind 3. The lowest place stays, so a
brand's own size still wins. A test refuses a bare Tailwind layer in any kit file.

**A brand:** takes this version instead of 0.99.3 to 0.99.5. Nothing else.
