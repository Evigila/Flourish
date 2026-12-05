const tracks = new Map();
const edgeTolerance = 2;

export function initializePresentationCardTracks(scope) {
    for (const [root, track] of tracks) {
        if (root.isConnected && root.contains(track.viewport) && root.contains(track.controls)) continue;
        track.dispose();
        tracks.delete(root);
    }

    for (const root of scope.querySelectorAll('[data-f-presentation-card-track]')) {
        let track = tracks.get(root);
        if (!track) {
            track = attach(root);
            if (!track) continue;
            tracks.set(root, track);
        }
        track.update();
    }
}

function attach(root) {
    const viewport = root.querySelector('.f-presentation-card-track-viewport');
    const controls = root.querySelector('.f-presentation-card-track-controls');
    const previous = controls?.querySelector('[data-f-card-step="-1"]');
    const next = controls?.querySelector('[data-f-card-step="1"]');
    if (!viewport || !previous || !next) return;
    const view = root.ownerDocument.defaultView;

    function update() {
        const position = Math.abs(viewport.scrollLeft);
        const limit = viewport.scrollWidth - viewport.clientWidth;
        controls.hidden = limit <= edgeTolerance;
        previous.setAttribute('aria-disabled', String(position <= edgeTolerance));
        next.setAttribute('aria-disabled', String(position >= limit - edgeTolerance));
    }

    function move(direction) {
        const position = Math.abs(viewport.scrollLeft);
        const sign = view.getComputedStyle(viewport).direction === 'rtl' ? -1 : 1;
        const limit = viewport.scrollWidth - viewport.clientWidth;
        if (limit <= edgeTolerance || (direction < 0 ? position <= edgeTolerance : position >= limit - edgeTolerance)) return;

        const viewportBounds = viewport.getBoundingClientRect();
        const offsets = [...viewport.children].map(card => {
            const bounds = card.getBoundingClientRect();
            return position + (sign === 1 ? bounds.left - viewportBounds.left : viewportBounds.right - bounds.right);
        });
        const destination = direction > 0
            ? offsets.find(offset => offset > position + edgeTolerance) ?? limit
            : offsets.findLast(offset => offset < position - edgeTolerance) ?? 0;
        viewport.scrollTo({
            left: sign * Math.max(0, Math.min(destination, limit)),
            behavior: view.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
        });
    }

    const movePrevious = () => move(-1);
    const moveNext = () => move(1);
    const observer = new view.ResizeObserver(update);
    observer.observe(viewport);
    viewport.addEventListener('scroll', update, { passive:true });
    previous.addEventListener('click', movePrevious);
    next.addEventListener('click', moveNext);
    return {
        viewport,
        controls,
        update,
        dispose() {
            observer.disconnect();
            viewport.removeEventListener('scroll', update);
            previous.removeEventListener('click', movePrevious);
            next.removeEventListener('click', moveNext);
        }
    };
}
