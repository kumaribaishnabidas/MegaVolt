# MegaVolt Frontend Design Reference

## Reference sources
- Repository: https://github.com/Adityaparida123/fincompass
- Registration page: https://fincompass-three.vercel.app/en/register

Use these as visual direction for future frontend design work. Access to the live reference could not be verified at the time this document was written; treat the user's URLs and visual intent as the source of the reference.

## Apply selectively to MegaVolt
- Prioritize clean, polished layouts, deliberate spacing, readable typography and responsive forms/navigation.
- Use refined page transitions and motion only when they support orientation and clarity.
- Make calls-to-action obvious, consistent and genuinely navigable.
- Ensure mobile layouts avoid clipped labels, crowded controls, and excessive header wrapping.
- Maintain dark/light theme parity, contrast, keyboard focus and reduced-motion support.
- Preserve MegaVolt's existing feature flows, data handling and API contracts.

## MegaVolt-specific visual identity
- Keep the EV-charging theme and cyan/blue accent palette.
- Use a moving electric-vehicle animation as a subtle, fixed background layer across landing page and dashboard/workspace pages, not a footer-only or hero-only effect.
- Animation must be decorative, have pointer-events disabled, avoid blocking content, and honor prefers-reduced-motion.
- Do not blindly copy the reference site's branding, copy, assets or exact layouts. Adapt relevant design patterns.

## Frontend design review checklist
1. Inspect mobile and desktop viewport layouts.
2. Check CTA/navigation destinations.
3. Verify hierarchy, text truncation, contrast and focus.
4. Confirm EV background visibility and layering without obstructing content.
5. Verify reduced-motion behavior.
6. Run available frontend build/tests before claiming verification.
