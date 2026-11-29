import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const directory = '../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/patterns/';
const source = await readFile(new URL(directory + 'multi-state-button.js', import.meta.url), 'utf8');
const { attachMultiStateButton, detachMultiStateButton } = await import('data:text/javascript,' + encodeURIComponent(source));
const stateAttribute = 'data-f-multi-state';
const motionAttribute = 'data-f-multi-state-animating';
const focusAttribute = 'data-f-multi-state-focus';

function fixture(initialWidth, reduced = false) {
    const stateObservers = new Map();
    const sizeObservers = new Map();
    const animations = [];
    const listeners = new Map();
    let width = initialWidth;
    let visibleWidth;
    let motionListener;
    const media = {
        matches: reduced,
        addEventListener(name, listener) { assert.equal(name, 'change'); motionListener = listener; },
        removeEventListener(name, listener) { assert.equal(motionListener, listener); motionListener = null; }
    };
    function observerFor(registry) {
        return class {
            constructor(callback) { this.callback = callback; }
            observe(target) { this.target = target; registry.set(target, this.callback); }
            disconnect() { registry.delete(this.target); }
        };
    }
    const document = {
        body: {}, documentElement: {},
        defaultView: { MutationObserver: observerFor(stateObservers), ResizeObserver: observerFor(sizeObservers), matchMedia: () => media }
    };
    document.activeElement = document.body;
    const attributes = new Map([[stateAttribute, '0']]);
    const root = {
        ownerDocument: document,
        isConnected: true,
        contains: target => target === root || root.firstElementChild.children.includes(target),
        addEventListener: (name, handler) => listeners.set(name, handler),
        removeEventListener: name => listeners.delete(name),
        getAttribute: name => attributes.get(name),
        setAttribute: (name, value) => attributes.set(name, value),
        removeAttribute: name => attributes.delete(name),
        getBoundingClientRect: () => ({ width: visibleWidth ?? width }),
        focus: () => focus(root),
        animate(frames, timing) {
            const animation = { frames, timing, cancel() { this.cancelled = true; visibleWidth = undefined; } };
            animations.push(animation);
            return animation;
        }
    };
    function focus(target, options) {
        if (options) assert.deepEqual(options, { preventScroll: true });
        const previous = document.activeElement;
        document.activeElement = target;
        if (root.contains(previous) && !root.contains(target)) listeners.get('focusout')?.({ target: previous });
        if (root.contains(target)) listeners.get('focusin')?.({ target });
    }
    function action(enabled = true, preferred = false) {
        const button = {
            isConnected: true,
            matches: selector => enabled && selector.includes('button:not(:disabled)') && selector.includes('a[href]'),
            hasAttribute: name => preferred && name === focusAttribute,
            focus: options => focus(button, options)
        };
        return button;
    }
    function content(children) {
        return { children, style: { removeProperty(name) { assert.equal(name, 'inline-size'); this.inlineSize = ''; } } };
    }
    const initial = action();
    root.firstElementChild = content([initial]);
    attachMultiStateButton(root);
    return {
        root, initial, document, animations, attributes, action, focus, sizeObservers, stateObservers,
        setWidth(pixels) { width = pixels; sizeObservers.get(root)?.(); },
        atFrame(pixels) { visibleWidth = pixels; },
        reduce() { media.matches = true; motionListener?.(); },
        replace(stage, nextWidth, children) {
            for (const action of root.firstElementChild.children) action.isConnected = false;
            if (root.firstElementChild.children.includes(document.activeElement)) document.activeElement = document.body;
            root.firstElementChild = content(children);
            width = nextWidth;
            attributes.set(stateAttribute, String(stage));
            stateObservers.get(root)?.();
        },
        remove() {
            root.isConnected = false;
            stateObservers.get(document.documentElement)?.();
        }
    };
}

const animated = fixture(64);
animated.setWidth(70);
animated.focus(animated.initial);
const cancel = animated.action(true, true);
animated.replace(1, 168, [animated.action(), cancel]);
assert.deepEqual(animated.animations[0].frames, [{ inlineSize: '70px' }, { inlineSize: '168px' }]);
assert.ok(animated.animations[0].timing.duration > 0);
assert.equal(animated.document.activeElement, cancel);
assert.equal(animated.root.firstElementChild.style.inlineSize, '168px');
assert.ok(animated.attributes.has(motionAttribute));

const priorContent = animated.root.firstElementChild;
animated.atFrame(109);
const enabled = animated.action();
animated.replace(2, 220, [animated.action(false, true), enabled, animated.action()]);
assert.ok(animated.animations[0].cancelled);
assert.equal(priorContent.style.inlineSize, '');
assert.deepEqual(animated.animations[1].frames, [{ inlineSize: '109px' }, { inlineSize: '220px' }]);
assert.equal(animated.document.activeElement, enabled);
animated.reduce();
assert.ok(animated.animations[1].cancelled);
assert.ok(!animated.attributes.has(motionAttribute));
assert.equal(animated.root.firstElementChild.style.inlineSize, '');
animated.remove();
assert.equal(animated.stateObservers.size, 0);
assert.equal(animated.sizeObservers.size, 0);

const calm = fixture(50, true);
calm.focus(calm.initial);
calm.replace(1, 138, [calm.action(false)]);
assert.equal(calm.animations.length, 0);
assert.equal(calm.document.activeElement, calm.root);
const available = calm.action();
calm.replace(2, 72, [available]);
assert.equal(calm.document.activeElement, available);
const otherControl = {};
calm.focus(otherControl);
await Promise.resolve();
calm.replace(3, 125, [calm.action(true, true)]);
assert.equal(calm.document.activeElement, otherControl);
detachMultiStateButton(calm.root);
assert.equal(calm.stateObservers.size, 0);

const completed = fixture(52);
completed.replace(0, 62, [completed.action()]);
assert.equal(completed.animations.length, 0);
completed.replace(2, 186, [completed.action(), completed.action()]);
completed.animations[0].onfinish();
assert.equal(completed.root.firstElementChild.style.inlineSize, '');
assert.ok(!completed.attributes.has(motionAttribute));
assert.equal(completed.document.activeElement, completed.document.body);
detachMultiStateButton(completed.root);

const css = await readFile(new URL(directory + 'multi-state-button.css', import.meta.url), 'utf8');
assert.match(css, /\.f-button:not\(:last-child\)\s*{[^}]*border-start-end-radius:\s*0;/);
assert.match(css, /\.f-button \+ \.f-button\s*{[^}]*border-start-start-radius:\s*0;[^}]*border-inline-start-width:\s*0;/);
assert.match(css, /\.f-button:not\(:only-child\):focus-visible/);
console.log('MultiStateButton stage sizing, focus, reduced motion, and cleanup passed.');
