const gridSelector = '[data-f-app-grid-order-key]';
const tileSelector = '[data-f-app-grid-item-key]';
const buttonSelector = '.f-app-uniform-grid-button:not(:disabled):not([aria-disabled=true])';
const initialized = new WeakSet();

function tiles(grid) {
    return [...grid.children].filter(element => element.matches(tileSelector));
}

export function restoreAppOrder(current, saved) {
    const remaining = new Set(current);
    return [...saved.filter(key => remaining.delete(key)), ...remaining];
}

function attach(grid) {
    const doc = grid.ownerDocument;
    const view = doc.defaultView;
    const storageKey = 'flourish.app-grid.' + grid.dataset.fAppGridOrderKey;
    const key = tile => tile.dataset.fAppGridItemKey;
    const ownedTile = element => {
        const tile = element?.closest(tileSelector);
        return tile?.parentElement === grid ? tile : null;
    };
    const save = () => {
        try { view.localStorage.setItem(storageKey, JSON.stringify(tiles(grid).map(key))); }
        catch { /* Sorting also works when browser storage is unavailable. */ }
    };

    const initial = tiles(grid);
    try {
        const saved = JSON.parse(view.localStorage.getItem(storageKey));
        if (Array.isArray(saved)) {
            const byKey = new Map(initial.map(tile => [key(tile), tile]));
            const ordered = restoreAppOrder(initial.map(key), saved);
            if (byKey.size === initial.length && ordered.some((id, index) => id !== key(initial[index])))
                ordered.forEach(id => grid.append(byKey.get(id)));
        }
    } catch { /* Use the source order if the stored preference cannot be read. */ }

    const rtl = view.getComputedStyle(grid).direction === 'rtl';
    const reducedMotion = view.matchMedia('(prefers-reduced-motion: reduce)');
    const sliding = new WeakMap();
    for (const tile of initial)
        tile.querySelector(buttonSelector)?.setAttribute('aria-keyshortcuts', 'Shift+ArrowLeft Shift+ArrowRight');

    function move(tile, target, after, animate) {
        if (!target || target === tile || (after ? target.nextElementSibling : target.previousElementSibling) === tile)
            return false;
        const siblings = animate ? tiles(grid).filter(item => item !== tile) : [];
        const starts = reducedMotion.matches ? [] : siblings.map(item => [item, item.getBoundingClientRect()]);
        for (const sibling of siblings) sliding.get(sibling)?.cancel();

        const button = tile.contains(doc.activeElement) ? doc.activeElement : null;
        if (after) target.after(tile);
        else target.before(tile);
        button?.focus({ preventScroll: true });

        for (const [item, start] of starts) {
            const end = item.getBoundingClientRect();
            const x = start.left - end.left;
            const y = start.top - end.top;
            if (x || y)
                sliding.set(item, item.animate([{ translate: `${x}px ${y}px` }, { translate: '0px 0px' }],
                    { duration: 180, easing: 'cubic-bezier(.2,.7,.3,1)' }));
        }
        return true;
    }

    // Layout offsets stay fixed while the visual siblings slide to new grid cells.
    const slot = item => ({ left: item.offsetLeft, top: item.offsetTop, width: item.offsetWidth, height: item.offsetHeight });
    const containsPoint = (box, x, y) => x >= box.left && x < box.left + box.width
        && y >= box.top && y < box.top + box.height;

    let drag;
    let suppressClick = false;
    function update(event) {
        const { tile, grab } = drag;
        const bounds = grid.getBoundingClientRect();
        const x = event.clientX - bounds.left - grid.clientLeft + grid.scrollLeft;
        const y = event.clientY - bounds.top - grid.clientTop + grid.scrollTop;
        const current = tiles(grid);
        const withinGrid = containsPoint(bounds, event.clientX, event.clientY)
            && grid.contains(doc.elementFromPoint(event.clientX, event.clientY));
        const holdingSlot = drag.arrivalSlot && containsPoint(drag.arrivalSlot, x, y);
        const target = withinGrid && (holdingSlot ? tile : current.find(item => containsPoint(slot(item), x, y)));
        if (!holdingSlot) drag.arrivalSlot = null;
        if (target && target !== tile) {
            // Row heights can change after moving wrapped labels. Keep the pointer's arrival cell
            // selected until it leaves that cell, so the repositioned tiles cannot reverse the move.
            drag.arrivalSlot = slot(target);
            move(tile, target, current.indexOf(tile) < current.indexOf(target), true);
        }

        const box = tile.getBoundingClientRect();
        tile.style.setProperty('--f-app-grid-drag-x', `${event.clientX - box.left - grab.x}px`);
        tile.style.setProperty('--f-app-grid-drag-y', `${event.clientY - box.top - grab.y}px`);
        tile.toggleAttribute('data-f-app-grid-drop-target', Boolean(target));
        return Boolean(target);
    }

    function finish(commit) {
        const activeDrag = drag;
        drag = undefined;
        if (!activeDrag?.listeners) return;
        const { tile, id, order, start, listeners } = activeDrag;
        listeners.abort();
        tile.removeAttribute('data-f-app-grid-dragging');
        tile.removeAttribute('data-f-app-grid-drop-target');
        tile.style.removeProperty('--f-app-grid-drag-x');
        tile.style.removeProperty('--f-app-grid-drag-y');
        if (grid.hasPointerCapture(id)) grid.releasePointerCapture(id);
        if (tile.parentElement !== grid) return;
        if (commit) {
            if (tiles(grid).indexOf(tile) !== start) save();
            return;
        }

        const following = order.find((item, index) => index > start && item.parentElement === grid);
        if (following) move(tile, following, false, true);
        else move(tile, order.findLast((item, index) => index < start && item.parentElement === grid), true, true);
    }

    function begin() {
        const { tile, id } = drag;
        if (!grid.isConnected || tile.parentElement !== grid) {
            finish(false);
            return false;
        }

        grid.setPointerCapture(id);
        sliding.get(tile)?.cancel();
        drag.order = tiles(grid);
        drag.start = drag.order.indexOf(tile);
        drag.listeners = new AbortController();
        const options = { signal: drag.listeners.signal, capture: true };
        doc.addEventListener('keydown', event => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            event.stopPropagation();
            finish(false);
        }, options);
        doc.addEventListener('lostpointercapture', event => {
            if (event.pointerId === id && (event.target === grid || event.target === doc) && !grid.hasPointerCapture(id))
                finish(false);
        }, options);
        // Moving a focused tile can dispatch an element blur during preview.
        view.addEventListener('blur', () => finish(false), { signal: drag.listeners.signal });
        tile.setAttribute('data-f-app-grid-dragging', '');
        suppressClick = true;
        return true;
    }

    grid.addEventListener('dragstart', event => {
        if (ownedTile(event.target)) event.preventDefault();
    });
    grid.addEventListener('pointerdown', event => {
        if (drag || !event.isPrimary || event.button !== 0) return;
        suppressClick = false;
        const tile = ownedTile(event.target);
        if (!tile || !event.target.closest(buttonSelector)) return;
        const box = tile.getBoundingClientRect();
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, tile,
            grab: { x: event.clientX - box.left, y: event.clientY - box.top } };
    });
    grid.addEventListener('pointermove', event => {
        if (drag?.id !== event.pointerId) return;
        if (!drag.listeners) {
            if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) return;
            if (!begin()) return;
        }
        event.preventDefault();
        update(event);
    });
    grid.addEventListener('pointerup', event => {
        if (drag?.id === event.pointerId) finish(drag.listeners && update(event));
    });
    for (const name of ['pointercancel', 'pointerleave']) {
        grid.addEventListener(name, event => {
            if (drag?.id === event.pointerId && (name !== 'pointerleave' || !drag.listeners)) finish(false);
        });
    }
    grid.addEventListener('click', event => {
        if (!suppressClick || event.detail === 0) return;
        suppressClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
    }, true);
    grid.addEventListener('keydown', event => {
        if (drag || !event.shiftKey || event.ctrlKey || event.metaKey || event.altKey
            || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        const tile = ownedTile(event.target);
        if (!tile || !event.target.closest(buttonSelector)) return;
        event.preventDefault();
        const items = tiles(grid);
        const delta = (event.key === 'ArrowRight' ? 1 : -1) * (rtl ? -1 : 1);
        if (move(tile, items[items.indexOf(tile) + delta], delta > 0, false)) save();
    });
}

export function initializeAppUniformGrids(root) {
    for (const grid of root.querySelectorAll(gridSelector)) {
        if (initialized.has(grid)) continue;
        initialized.add(grid);
        attach(grid);
    }
}
