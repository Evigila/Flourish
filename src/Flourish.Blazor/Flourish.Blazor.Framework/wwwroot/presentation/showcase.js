const showcases = new Map();

export function initializePresentationShowcases(scope) {
    for (const [root, showcase] of showcases) {
        if (root.isConnected && root.contains(showcase.list) && root.contains(showcase.marker)) continue;
        showcase.dispose();
        showcases.delete(root);
    }

    for (const root of scope.querySelectorAll('[data-f-presentation-showcase]')) {
        let showcase = showcases.get(root);
        if (!showcase) {
            showcase = attach(root);
            if (!showcase) continue;
            showcases.set(root, showcase);
        }
        showcase.update();
    }
}

function attach(root) {
    const layout = root.querySelector(':scope > .f-presentation-showcase-layout');
    const list = layout?.querySelector(':scope > .f-presentation-showcase-list');
    const marker = layout?.querySelector(':scope > .f-presentation-showcase-marker');
    const ResizeObserver = root.ownerDocument.defaultView?.ResizeObserver;
    if (!list || !marker || !ResizeObserver) return null;

    const observed = new Set();
    const observer = new ResizeObserver(position);
    observer.observe(layout);

    function position() {
        const trigger = list.querySelector(':scope > .f-presentation-showcase-item > .f-presentation-showcase-option:checked + .f-presentation-showcase-trigger');
        const bounds = trigger?.getBoundingClientRect();
        if (!bounds?.height) {
            marker.hidden = true;
            return;
        }
        const center = bounds.top - layout.getBoundingClientRect().top + bounds.height / 2;
        marker.style.setProperty('--f-presentation-showcase-marker-center', `${center}px`);
        marker.hidden = false;
    }

    function update() {
        const items = new Set(list.querySelectorAll(':scope > .f-presentation-showcase-item'));
        for (const item of observed) {
            if (items.has(item)) continue;
            observer.unobserve(item);
            observed.delete(item);
        }
        for (const item of items) {
            if (observed.has(item)) continue;
            observer.observe(item);
            observed.add(item);
        }
        position();
    }

    list.addEventListener('change', position);
    return {
        list,
        marker,
        update,
        dispose() {
            observer.disconnect();
            list.removeEventListener('change', position);
        }
    };
}
