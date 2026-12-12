# Match the progress indicator reference after the active section paints

The [tag build for `1.5.0-release.145048`](https://github.com/Evigila/Flourish/actions/runs/49008760860) stopped before NuGet upload. The browser fixture copied the progress indicator's inherited color before the presentation controller applied the active section's foreground. It compared the updated indicator with the earlier reference color after the next frames. The failing assertion showed white on the indicator and charcoal on the reference. The tag stays in Git history.

The fixture now waits for the presentation frames and transitions before reading the reference color. It still checks both segment shapes, the active outline, and the active section's foreground. The release path moves the full gate to the Windows publisher and sends the verified packages directly to NuGet.org.
