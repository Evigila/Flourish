import assert from 'node:assert/strict';
import test from 'node:test';
import { initializeAppUniformGrids, restoreAppOrder } from '../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/patterns/app-uniform-grid-order.js';

function launcher(saved) {
    const events = new Map();
    const grid = { dataset: { fAppGridOrderKey: 'example' }, children: [] };
    let hovered;
    let capture;
    const storage = new Map([['flourish.app-grid.example', JSON.stringify(saved)]]);
    const doc = {
        querySelectorAll: () => [grid],
        elementFromPoint: () => hovered,
        defaultView: {
            getComputedStyle: () => ({ direction: 'ltr' }),
            localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }
        }
    };

    function place(tile, other, after = false) {
        const from = grid.children.indexOf(tile);
        if (from >= 0) grid.children.splice(from, 1);
        const index = other ? grid.children.indexOf(other) + Number(after) : grid.children.length;
        grid.children.splice(index, 0, tile);
    }

    Object.assign(grid, {
        ownerDocument: doc,
        append: tile => place(tile),
        addEventListener: (name, callback) => events.set(name, callback),
        setPointerCapture: id => { capture = id; },
        hasPointerCapture: id => capture === id,
        releasePointerCapture: () => { capture = undefined; }
    });
    const buttons = Object.fromEntries(['alpha', 'beta', 'gamma'].map(id => {
        const attributes = new Map();
        const tile = {
            parentElement: grid,
            dataset: { fAppGridItemKey: id },
            matches: () => true,
            closest: () => tile,
            querySelector: () => button,
            contains: element => element === button,
            setAttribute: (key, value) => attributes.set(key, value),
            removeAttribute: key => attributes.delete(key),
            before: other => place(other, tile),
            after: other => place(other, tile, true)
        };
        const button = {
            closest: selector => selector.startsWith('[data') ? tile : button,
            setAttribute: () => {},
            focus: () => { doc.activeElement = button; }
        };
        grid.children.push(tile);
        return [id, button];
    }));
    initializeAppUniformGrids(doc);
    return {
        buttons,
        hover: button => { hovered = button; },
        order: () => grid.children.map(tile => tile.dataset.fAppGridItemKey),
        persisted: () => JSON.parse(storage.get('flourish.app-grid.example')),
        trigger(name, props = {}) {
            const event = {
                pointerId: 1, button: 0, isPrimary: true, clientY: 0, clientX: 0, detail: 1,
                preventDefault() { this.prevented = true; }, stopImmediatePropagation() {}, ...props
            };
            events.get(name)(event);
            return event;
        }
    };
}

test('saved order ignores unavailable or duplicate keys and retains new tiles', () => {
    assert.deepEqual(restoreAppOrder(['alpha', 'beta', 'gamma'], ['missing', 'beta', 'beta']),
        ['beta', 'alpha', 'gamma']);
    assert.deepEqual(launcher(['gamma', 'beta']).order(), ['gamma', 'beta', 'alpha']);
});

test('pointer drop changes DOM and stored order and suppresses only the drag click', () => {
    const app = launcher([]);
    app.trigger('pointerdown', { target: app.buttons.alpha });
    app.hover(app.buttons.gamma);
    app.trigger('pointermove', { clientX: 20 });
    app.trigger('pointerup', { clientX: 20 });
    assert.deepEqual(app.order(), ['beta', 'gamma', 'alpha']);
    assert.deepEqual(app.persisted(), app.order());
    assert.equal(app.trigger('click').prevented, true);
    app.trigger('pointerdown', { target: app.buttons.alpha });
    app.trigger('pointerup');
    assert.equal(app.trigger('click').prevented, undefined);
});

test('pointer cancellation leaves order intact and keyboard movement uses the same persistence', () => {
    const app = launcher([]);
    app.trigger('pointerdown', { target: app.buttons.alpha });
    app.hover(app.buttons.gamma);
    app.trigger('pointermove', { clientX: 20 });
    app.trigger('pointercancel');
    assert.deepEqual(app.order(), ['alpha', 'beta', 'gamma']);
    assert.equal(app.trigger('keydown', { key: 'ArrowLeft', shiftKey: true, target: app.buttons.gamma }).prevented, true);
    assert.deepEqual(app.persisted(), ['alpha', 'gamma', 'beta']);
});
