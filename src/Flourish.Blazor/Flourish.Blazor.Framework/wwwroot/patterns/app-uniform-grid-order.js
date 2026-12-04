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
    for (const tile of initial)
        tile.querySelector(buttonSelector)?.setAttribute('aria-keyshortcuts', 'Shift+ArrowLeft Shift+ArrowRight');

    function move(tile, target) {
        if (!target || target === tile) return false;
        const current = tiles(grid);
        const button = tile.contains(doc.activeElement) ? doc.activeElement : null;
        if (current.indexOf(tile) < current.indexOf(target)) target.after(tile);
        else target.before(tile);
        button?.focus({ preventScroll: true });
        save();
        return true;
    }

    let drag;
    let suppressClick = false;
    function finish(target) {
        if (!drag) return;
        const { tile, id, active, over } = drag;
        drag = undefined;
        tile.removeAttribute('data-f-app-grid-dragging');
        over?.removeAttribute('data-f-app-grid-drop-target');
        if (grid.hasPointerCapture(id)) grid.releasePointerCapture(id);
        if (active) move(tile, target);
    }

    grid.addEventListener('dragstart', event => {
        if (ownedTile(event.target)) event.preventDefault();
    });
    grid.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        suppressClick = false;
        const tile = ownedTile(event.target);
        if (!tile || !event.target.closest(buttonSelector)) return;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, tile };
    });
    grid.addEventListener('pointermove', event => {
        if (drag?.id !== event.pointerId) return;
        if (!drag.active) {
            if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) return;
            grid.setPointerCapture(event.pointerId);
            drag.active = true;
            suppressClick = true;
            drag.tile.setAttribute('data-f-app-grid-dragging', '');
        }
        const target = ownedTile(doc.elementFromPoint(event.clientX, event.clientY));
        const over = target === drag.tile ? null : target;
        if (drag.over === over) return;
        drag.over?.removeAttribute('data-f-app-grid-drop-target');
        over?.setAttribute('data-f-app-grid-drop-target', '');
        drag.over = over;
    });
    grid.addEventListener('pointerup', event => {
        if (drag?.id === event.pointerId) finish(drag.over);
    });
    for (const name of ['pointercancel', 'lostpointercapture', 'pointerleave']) {
        grid.addEventListener(name, event => {
            if (drag?.id === event.pointerId && (name !== 'pointerleave' || !drag.active)) finish(null);
        });
    }
    grid.addEventListener('click', event => {
        if (!suppressClick || event.detail === 0) return;
        suppressClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
    }, true);
    grid.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag?.active) {
            finish(null);
            return;
        }
        if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey
            || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        const tile = ownedTile(event.target);
        if (!tile || !event.target.closest(buttonSelector)) return;
        event.preventDefault();
        const items = tiles(grid);
        const delta = (event.key === 'ArrowRight' ? 1 : -1) * (rtl ? -1 : 1);
        move(tile, items[items.indexOf(tile) + delta]);
    });
}

export function initializeAppUniformGrids(root) {
    for (const grid of root.querySelectorAll(gridSelector)) {
        if (initialized.has(grid)) continue;
        initialized.add(grid);
        attach(grid);
    }
}
