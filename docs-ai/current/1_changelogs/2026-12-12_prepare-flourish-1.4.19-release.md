# Prepare Flourish 1.4.19-release

The release candidate carries the application chrome previously available through the Colligere preview. It includes Listed UniformGrid editing and drawers, launcher labels and tagline, the full-width header, registered navigation, contextual breadcrumbs and docked heading actions.

The full local release gate passed from this source and verified all six packages. It includes 365 JavaScript checks, 194 CSS SDK checks and 171 independent package consumer checks. A separate Colligere restore used the exact candidate package set with the existing NuGet audit. Debug and Release each built with zero warnings and errors, and each passed ten focused launcher and application UI checks.

Release and publishing approval remain separate from candidate construction. The verified candidate supplied Colligere's local validation only.
