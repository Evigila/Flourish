# Adjust control height and trailing arrow

- Set the shared default control height to 44px and apply it to standard buttons, inputs and split-button controls. Standard buttons can grow to fit their labels.
- Keep the optional trailing arrow out of the button layout at rest. Pointer hover and keyboard focus expand the trailing padding, shifting the label away from the arrow. Reduced motion keeps the state change immediate.
- Verify with 553 Blazor checks and 125 focused Node checks without launching a browser or server listener.
