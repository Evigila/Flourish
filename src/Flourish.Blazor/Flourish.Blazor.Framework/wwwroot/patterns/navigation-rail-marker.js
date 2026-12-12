const rails = new Map();
const railSelector = '.navigation-surface .primary-rail > nav,.navigation-surface .secondary-rail > nav';
const currentSelector = '.primary-nav-item.is-active,.f-secondary-item.is-selected';

export function initializeNavigationRailMarkers(scope) {
    for (const [rail, dispose] of rails) {
        if (rail.isConnected) continue;
        dispose();
        rails.delete(rail);
    }
    for (const rail of scope.querySelectorAll(railSelector)) {
        if (!rails.has(rail)) rails.set(rail, attach(rail));
    }
}

function attach(rail) {
    const doc = rail.ownerDocument;
    const view = doc.defaultView;
    let selected;
    function position(item) {
        const bounds = item.getBoundingClientRect();
        const container = rail.getBoundingClientRect();
        const rtl = view.getComputedStyle(rail).direction === 'rtl';
        // Measurement stays in the nav's own coordinate space as the rail scrolls or expands.
        const x = rtl ? bounds.right - container.left + 1 : bounds.left - container.left - 4;
        rail.style.setProperty('--f-rail-marker-x', `${x}px`);
        rail.style.setProperty('--f-rail-marker-y', `${bounds.top - container.top + bounds.height / 2}px`);
        rail.setAttribute('data-f-rail-marker', '');
    }
    const resize = new view.ResizeObserver(update);
    function update() {
        // A tree can mark every ancestor selected. Follow its deepest visible destination.
        const current = [...rail.querySelectorAll(currentSelector)].reverse().find(item => item.getClientRects().length);
        if (current !== selected) {
            if (selected) resize.unobserve(selected);
            if (current) resize.observe(current);
            selected = current;
        }
        if (current) position(current);
        else rail.removeAttribute('data-f-rail-marker');
    }

    // Static documents replace the rail. When both links survive, measure the previous
    // destination in this layout before transitioning to the selected row.
    if (doc.referrer && view.performance.getEntriesByType('navigation')[0]?.type === 'navigate'
        && !view.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const previous = [...rail.querySelectorAll('a[href]')].find(item => item.href === doc.referrer && item.getClientRects().length);
        if (previous) {
            position(previous);
            view.getComputedStyle(rail, '::before').transform;
        }
    }
    const mutations = new view.MutationObserver(update);
    mutations.observe(rail, { childList:true, subtree:true, attributes:true, attributeFilter:['aria-current','class','hidden'] });
    resize.observe(rail);
    update();
    return () => {
        mutations.disconnect();
        resize.disconnect();
    };
}
