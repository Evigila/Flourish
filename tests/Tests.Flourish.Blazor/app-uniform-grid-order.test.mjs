import assert from 'node:assert/strict';
import test from 'node:test';
import { initializeAppUniformGrids, restoreAppOrder } from '../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/patterns/app-uniform-grid-order.js';

function launcher(saved, { reducedMotion = false, columns = 3 } = {}) {
    const events = new Map();
    const documentEvents = new Map();
    const viewEvents = new Map();
    function bind(handlers, name, callback, { signal, capture = false } = {}) {
        handlers.set(name, { callback, capture });
        signal?.addEventListener('abort', () => handlers.delete(name), { once: true });
    }

    const origin = { left: 15, top: 25 };
    const grid = { dataset: { fAppGridOrderKey: 'example' }, children: [], isConnected: true };
    const animations = [];
    let capture;
    const storage = new Map([['flourish.app-grid.example', JSON.stringify(saved)]]);
    const doc = {
        querySelectorAll: () => [grid],
        elementFromPoint: () => grid,
        addEventListener: (...args) => bind(documentEvents, ...args),
        defaultView: {
            addEventListener: (...args) => bind(viewEvents, ...args),
            getComputedStyle: () => ({ direction: 'ltr' }),
            matchMedia: () => ({ matches: reducedMotion }),
            localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }
        }
    };

    function place(tile, other, after = false) {
        const from = grid.children.indexOf(tile);
        if (from >= 0) grid.children.splice(from, 1);
        const focused = tile.contains(doc.activeElement) ? doc.activeElement : null;
        if (focused) doc.activeElement = null;
        const index = other ? grid.children.indexOf(other) + Number(after) : grid.children.length;
        grid.children.splice(index, 0, tile);
        if (focused && viewEvents.get('blur')?.capture)
            dispatch(viewEvents, 'blur', { target: focused });
    }

    Object.assign(grid, {
        ownerDocument: doc,
        clientLeft: 0, clientTop: 0, scrollLeft: 0, scrollTop: 0,
        getBoundingClientRect: () => ({ ...origin, width: columns * 100, height: Math.ceil(grid.children.length / columns) * 100 }),
        contains: element => element === grid || grid.children.some(tile => tile === element),
        append: tile => place(tile),
        addEventListener: (...args) => bind(events, ...args),
        setPointerCapture: id => { capture = id; },
        hasPointerCapture: id => capture === id,
        releasePointerCapture: () => { capture = undefined; }
    });
    const buttons = Object.fromEntries(['alpha', 'beta', 'gamma'].map(id => {
        const attributes = new Map();
        const styles = new Map();
        const tile = {
            parentElement: grid,
            dataset: { fAppGridItemKey: id },
            attributes,
            styles,
            style: { setProperty: (key, value) => styles.set(key, value), removeProperty: key => styles.delete(key) },
            get offsetLeft() { return grid.children.indexOf(tile) % columns * 100; },
            get offsetTop() { return Math.floor(grid.children.indexOf(tile) / columns) * 100; },
            offsetWidth: 80,
            offsetHeight: 80,
            get nextElementSibling() { return grid.children[grid.children.indexOf(tile) + 1]; },
            get previousElementSibling() { return grid.children[grid.children.indexOf(tile) - 1]; },
            getBoundingClientRect() {
                // Hold running animations at their first frame to exercise rapid pointer moves.
                const [x, y] = tile.animation?.active ? tile.animation.frames[0].translate.split(' ').map(Number.parseFloat) : [0, 0];
                return { left: origin.left + tile.offsetLeft + x, top: origin.top + tile.offsetTop + y,
                    width: tile.offsetWidth, height: tile.offsetHeight };
            },
            animate(frames, options) {
                const animation = { id, frames, options, active: true, cancel() { this.active = false; } };
                tile.animation = animation;
                animations.push(animation);
                return animation;
            },
            matches: () => true,
            closest: () => tile,
            querySelector: () => button,
            contains: element => element === button,
            setAttribute: (key, value) => attributes.set(key, value),
            removeAttribute: key => attributes.delete(key),
            toggleAttribute: (key, selected) => selected ? attributes.set(key, '') : attributes.delete(key),
            before: other => place(other, tile),
            after: other => place(other, tile, true)
        };
        const button = {
            tile,
            closest: selector => selector.startsWith('[data') ? tile : button,
            setAttribute: () => {},
            focus: () => { doc.activeElement = button; }
        };
        grid.children.push(tile);
        return [id, button];
    }));
    initializeAppUniformGrids(doc);
    function dispatch(handlers, name, props = {}) {
        const event = {
            pointerId: 1, button: 0, isPrimary: true, detail: 1,
            clientX: origin.left + 35, clientY: origin.top + 35,
            preventDefault() { this.prevented = true; }, stopPropagation() {}, stopImmediatePropagation() {}, ...props
        };
        handlers.get(name)?.callback(event);
        return event;
    }
    return {
        buttons,
        animations,
        documentEvents,
        viewEvents,
        focused: () => doc.activeElement,
        captured: () => capture,
        point: (index, offset = 0) => ({ clientX: origin.left + index % columns * 100 + 35 + offset,
            clientY: origin.top + Math.floor(index / columns) * 100 + 35 }),
        order: () => grid.children.map(tile => tile.dataset.fAppGridItemKey),
        persisted: () => JSON.parse(storage.get('flourish.app-grid.example')),
        trigger: (name, props) => dispatch(events, name, props),
        fromDocument: (name, props) => dispatch(documentEvents, name, { target: doc, ...props }),
        fromView: (name, props) => dispatch(viewEvents, name, props),
        loseCapture() { capture = undefined; dispatch(documentEvents, 'lostpointercapture', { target: grid }); }
    };
}

test('saved order ignores unavailable or duplicate keys and retains new tiles', () => {
    assert.deepEqual(restoreAppOrder(['alpha', 'beta', 'gamma'], ['missing', 'beta', 'beta']),
        ['beta', 'alpha', 'gamma']);
    assert.deepEqual(launcher(['gamma', 'beta']).order(), ['gamma', 'beta', 'alpha']);
});

test('pointer movement reorders and slides tiles immediately but saves only on valid release', () => {
    const app = launcher([]);
    const button = app.buttons.alpha;
    app.trigger('pointerdown', { target: button });
    app.trigger('pointermove', app.point(0, 4));
    assert.equal(app.captured(), undefined);
    assert.equal(button.tile.attributes.size, 0);
    app.trigger('pointermove', app.point(2, 11));
    assert.deepEqual(app.order(), ['beta', 'gamma', 'alpha']);
    assert.deepEqual(app.persisted(), []);
    assert.equal(app.captured(), 1);
    assert.ok(button.tile.attributes.has('data-f-app-grid-drop-target'));
    assert.equal(button.tile.styles.get('--f-app-grid-drag-x'), '11px');
    assert.equal(button.tile.styles.get('--f-app-grid-drag-y'), '0px');
    assert.deepEqual(app.animations.map(animation => animation.id), ['beta', 'gamma']);
    app.trigger('pointermove', app.point(2, 11));
    assert.deepEqual(app.order(), ['beta', 'gamma', 'alpha']);
    assert.equal(app.animations.length, 2);

    app.trigger('pointermove', app.point(1));
    assert.deepEqual(app.order(), ['beta', 'alpha', 'gamma']);
    assert.ok(app.animations.slice(0, 2).every(animation => !animation.active));
    assert.deepEqual(app.persisted(), []);
    app.trigger('pointerup', app.point(1));
    assert.deepEqual(app.persisted(), app.order());
    assert.equal(button.tile.attributes.size, 0);
    assert.equal(button.tile.styles.size, 0);
    assert.equal(app.captured(), undefined);
    assert.equal(app.documentEvents.size + app.viewEvents.size, 0);
    assert.equal(app.trigger('click', { detail: 0 }).prevented, undefined);
    assert.equal(app.trigger('click').prevented, true);
    app.trigger('pointerdown', { target: button, ...app.point(1) });
    app.trigger('pointerup', app.point(1));
    assert.equal(app.trigger('click').prevented, undefined);
});

test('moving a focused tile keeps dragging through consecutive previews', () => {
    const app = launcher([]);
    const button = app.buttons.alpha;
    button.focus();
    app.trigger('pointerdown', { target: button });
    app.trigger('pointermove', app.point(1));
    assert.equal(app.captured(), 1);
    assert.deepEqual(app.order(), ['beta', 'alpha', 'gamma']);
    app.trigger('pointermove', app.point(2));
    assert.deepEqual(app.order(), ['beta', 'gamma', 'alpha']);
    assert.equal(app.focused(), button);
    assert.deepEqual(app.persisted(), []);
    app.trigger('pointerup', app.point(2));
    assert.deepEqual(app.persisted(), app.order());
    assert.equal(button.tile.attributes.size, 0);
    assert.equal(button.tile.styles.size, 0);
});

test('touch keeps sorting when implicit capture moves from the pressed tile to the grid', () => {
    const app = launcher([]);
    const button = app.buttons.alpha;
    app.trigger('pointerdown', { target: button, pointerType: 'touch' });
    app.trigger('pointermove', { ...app.point(1), pointerType: 'touch' });
    app.fromDocument('lostpointercapture', { target: button, pointerType: 'touch' });
    assert.equal(app.captured(), 1);
    assert.ok(button.tile.attributes.has('data-f-app-grid-dragging'));
    app.trigger('pointerup', { ...app.point(2), pointerType: 'touch' });
    assert.deepEqual(app.persisted(), ['beta', 'gamma', 'alpha']);
});

for (const [reason, cancel] of [
    ['pointer cancellation', app => app.trigger('pointercancel')],
    ['lost capture', app => app.loseCapture()],
    ['Escape', app => assert.equal(app.fromDocument('keydown', { key: 'Escape' }).prevented, true)],
    ['window blur', app => app.fromView('blur')],
    ['releasing outside the grid', app => app.trigger('pointerup', { clientX: 0, clientY: 0 })],
    ['releasing in a grid gap', app => app.trigger('pointerup', app.point(1, 55))]
]) {
    test(`${reason} restores the starting order and clears the drag state`, () => {
        const app = launcher(['gamma', 'alpha', 'beta']);
        app.trigger('pointerdown', { target: app.buttons.gamma });
        app.trigger('pointermove', app.point(2));
        assert.deepEqual(app.order(), ['alpha', 'beta', 'gamma']);
        cancel(app);
        assert.deepEqual(app.order(), ['gamma', 'alpha', 'beta']);
        assert.deepEqual(app.persisted(), app.order());
        assert.equal(app.captured(), undefined);
        assert.equal(app.buttons.gamma.tile.attributes.size, 0);
        assert.equal(app.buttons.gamma.tile.styles.size, 0);
        assert.equal(app.documentEvents.size + app.viewEvents.size, 0);
    });
}

test('reduced motion reorders across rows without creating slide animations', () => {
    const app = launcher([], { reducedMotion: true, columns: 2 });
    app.trigger('pointerdown', { target: app.buttons.alpha });
    app.trigger('pointermove', app.point(2));
    assert.deepEqual(app.order(), ['beta', 'gamma', 'alpha']);
    assert.equal(app.animations.length, 0);
    app.trigger('pointerup', app.point(2));
    assert.deepEqual(app.persisted(), app.order());
});

test('keyboard movement retains the focused tile and uses the same persistence', () => {
    const app = launcher([]);
    app.buttons.gamma.focus();
    assert.equal(app.trigger('keydown', { key: 'ArrowLeft', shiftKey: true, target: app.buttons.gamma }).prevented, true);
    assert.equal(app.focused(), app.buttons.gamma);
    assert.deepEqual(app.persisted(), ['alpha', 'gamma', 'beta']);
});
