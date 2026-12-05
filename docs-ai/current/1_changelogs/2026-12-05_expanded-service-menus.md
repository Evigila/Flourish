# Expanded service menus

- Fixed contrast for header Quiet controls, including the locale picker. The fixed host foreground now reaches the Quiet foreground token itself. The popup controller retains the palette of the panel when the trigger is in header chrome.
- Added an expanded ServiceMenu panel with a section heading, descriptions and a wide light surface. It uses the existing popup placement, keyboard navigation and dismissal. Disabled destinations have no navigation action.
- Added optional wordmark typography on ShellHeader and in expanded service menu labels. Hosts provide typography through semantic CSS properties. The ordinary compact ServiceMenu remains the default.
