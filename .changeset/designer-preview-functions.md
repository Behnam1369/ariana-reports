---
"@ariana-reports/core": patch
"@ariana-reports/react": patch
"@ariana-reports/vue": patch
---

Add `preview.functions` to `ReportDesigner` (React and Vue). Custom functions passed there are available to expressions in the preview tab, so templates that use them no longer report "is not defined" in the designer.
