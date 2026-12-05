# Delay and replay presentation reveals

The opt-in entrance animation started at the viewport edge and completed on its first intersection. The observed target was then retired, so scrolling away and back left the content in its final state.

The reveal scope now observes a deeper trigger zone and also tracks complete exits from the viewport. Entering the trigger waits 350ms before a 700ms rise. A complete exit resets and re-arms the element. Keyboard focus, reduced motion and scope disposal restore visibility immediately. A fast pass with a pending reveal shows the item when the item leaves the inset, and a partial edge intersection has a 1.5s fallback.

51 Node checks passed across the reveal, card track and palette suites. The reveal fixtures cover initial visibility, trigger delay, repeat entry, quick exits, outer-edge fallback, keyboard focus, reduced motion, resizing and cleanup. Browser visual acceptance remains pending.
