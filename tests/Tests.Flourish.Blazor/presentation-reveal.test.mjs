import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

const source = new URL('../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/reveal.js', import.meta.url);
const { initializePresentationReveals } = await import('data:text/javascript;base64,' + (await fs.readFile(source)).toString('base64'));

class Element extends EventTarget {
    constructor(kind, parentElement = null) {
        super();
        this.kind = kind;
        this.parentElement = parentElement;
        this.isConnected = true;
        this.animations = [];
        this.attributes = new Set();
    }

    matches(selector) { return this.kind === selector || (selector === ':focus-within' && !!this.hasFocus); }
    closest(selector) {
        if (this.matches(selector)) return this;
        return this.parentElement?.closest(selector) ?? null;
    }
    contains(target) {
        return target === this || (!!target.parentElement && this.contains(target.parentElement));
    }
    hasAttribute(name) { return this.attributes.has(name); }
    setAttribute(name) { this.attributes.add(name); }
    removeAttribute(name) { this.attributes.delete(name); }
    animate(keyframes, timing) {
        const animation = {
            keyframes,
            timing,
            finished: new Promise(() => {}),
            count: 0,
            cancel() { this.count++; }
        };
        this.animations.push(animation);
        return animation;
    }
}

function fixture({ reduced = false, supportsObserver = true } = {}) {
    const scope = new Element('.f-presentation-reveal');
    const heading = new Element('heading', scope);
    const track = new Element('track', scope);
    const card = new Element('.f-presentation-card', track);
    const link = new Element('link', card);
    const unanimated = new Element('unsupported', scope);
    unanimated.animate = undefined;
    let nodes = [heading, track, card, link, unanimated];
    scope.querySelectorAll = () => nodes;
    const motion = Object.assign(new EventTarget(), { matches: reduced });
    const observers = [];
    const timers = new Map();
    let clock = 0;
    let timerId = 0;
    const view = Object.assign(new EventTarget(), {
        innerWidth: 1000,
        innerHeight: 800,
        matchMedia: () => motion,
        setTimeout(callback, delay) {
            timers.set(++timerId, { callback, time: clock + delay });
            return timerId;
        },
        clearTimeout(id) { timers.delete(id); },
        IntersectionObserver: supportsObserver ? class {
            constructor(callback, options) {
                this.callback = callback;
                this.options = options;
                this.targets = new Set();
                observers.push(this);
            }
            observe(target) { this.targets.add(target); }
            unobserve(target) { this.targets.delete(target); }
            disconnect() { this.targets.clear(); }
            takeRecords() { return []; }
        } : undefined
    });
    scope.ownerDocument = { defaultView: view };
    const document = { querySelectorAll: () => scope.isConnected ? [scope] : [] };
    return {
        scope, heading, track, card, link, unanimated,
        observed: () => observers[0]?.targets,
        trigger: () => observers.at(-1),
        viewport(target, isIntersecting) { observers[0].callback([{ target, isIntersecting }]); },
        inset(target, isIntersecting) { observers.at(-1).callback([{ target, isIntersecting }]); },
        hidden: target => target.hasAttribute('data-f-reveal-pending'),
        resize(width, height) {
            view.innerWidth = width;
            view.innerHeight = height;
            view.dispatchEvent(new Event('resize'));
        },
        advance(ms) {
            const finish = clock + ms;
            while (true) {
                const next = [...timers.entries()].sort(([, left], [, right]) => left.time - right.time)[0];
                if (!next || next[1].time > finish) break;
                timers.delete(next[0]);
                clock = next[1].time;
                next[1].callback();
            }
            clock = finish;
        },
        changeMotion(reduce) {
            motion.matches = reduce;
            motion.dispatchEvent(new Event('change'));
        },
        focus(target) {
            const event = new Event('focusin');
            Object.defineProperty(event, 'target', { value: target });
            scope.dispatchEvent(event);
        },
        initialize: () => initializePresentationReveals(document),
        removeCard() { nodes = [heading, track, unanimated]; },
        dispose() {
            scope.isConnected = false;
            initializePresentationReveals(document);
        }
    };
}

test('delays until deep entry, keeps first visible content still and replays after a full exit', () => {
    const page = fixture();
    try {
        page.initialize();
        assert.deepEqual([...page.observed()], [page.heading, page.card]);
        assert.deepEqual([...page.trigger().targets], [page.heading, page.card]);
        assert.equal(page.trigger().options.rootMargin, '-152px -60px');
        page.viewport(page.heading, true);
        page.inset(page.heading, true);
        page.viewport(page.card, false);
        assert.equal(page.hidden(page.card), true);
        page.viewport(page.card, true);
        page.advance(1000);
        assert.equal(page.card.animations.length, 0);
        page.inset(page.card, true);
        page.advance(349);
        assert.equal(page.card.animations.length, 0);
        assert.equal(page.hidden(page.card), true);
        page.advance(1);
        assert.equal(page.heading.animations.length, 0);
        assert.equal(page.card.animations.length, 1);
        assert.equal(page.card.animations[0].timing.duration, 700);
        assert.equal(page.card.animations[0].keyframes[0].translate, '0 18px');
        assert.equal(page.hidden(page.card), false);
        page.initialize();
        page.inset(page.card, false);
        page.inset(page.card, true);
        page.advance(350);
        assert.equal(page.card.animations.length, 1);
        page.viewport(page.card, false);
        assert.equal(page.card.animations[0].count, 1);
        assert.equal(page.hidden(page.card), true);
        page.inset(page.card, true);
        page.viewport(page.card, true);
        page.advance(350);
        assert.equal(page.card.animations.length, 2);
    } finally { page.dispose(); }
});

test('cancels quick passes and exposes content that stays at the outer edge', () => {
    const page = fixture();
    try {
        page.initialize();
        page.viewport(page.card, false);
        page.viewport(page.card, true);
        page.inset(page.card, true);
        page.advance(200);
        page.inset(page.card, false);
        assert.equal(page.hidden(page.card), false);
        page.advance(400);
        assert.equal(page.card.animations.length, 0);

        page.viewport(page.card, false);
        page.viewport(page.card, true);
        page.inset(page.card, true);
        page.advance(200);
        page.viewport(page.card, false);
        page.advance(400);
        assert.equal(page.card.animations.length, 0);
        assert.equal(page.hidden(page.card), true);
        page.viewport(page.card, true);
        page.advance(1500);
        assert.equal(page.hidden(page.card), false);
        assert.equal(page.card.animations.length, 0);
    } finally { page.dispose(); }
});

test('focus, reduced motion and navigation restore full visibility and release observations', () => {
    const page = fixture({ reduced: true });
    try {
        page.initialize();
        assert.equal(page.observed().size, 0);
        page.changeMotion(false);
        page.viewport(page.card, false);
        page.viewport(page.card, true);
        page.inset(page.card, true);
        page.focus(page.link);
        page.advance(350);
        assert.equal(page.card.animations.length, 0);
        assert.equal(page.hidden(page.card), false);
        page.viewport(page.heading, false);
        page.viewport(page.heading, true);
        page.inset(page.heading, true);
        page.advance(350);
        page.focus(page.heading);
        assert.equal(page.heading.animations[0].count, 1);
        page.viewport(page.card, false);
        assert.equal(page.hidden(page.card), true);
        page.changeMotion(true);
        assert.equal(page.hidden(page.card), false);
        assert.equal(page.observed().size, 0);
        assert.equal(page.trigger().targets.size, 0);
        page.changeMotion(false);
        assert.equal(page.observed().size, 2);
    } finally { page.dispose(); }

    const replaced = fixture();
    try {
        replaced.initialize();
        replaced.viewport(replaced.card, false);
        replaced.removeCard();
        replaced.initialize();
        assert.deepEqual([...replaced.observed()], [replaced.heading, replaced.track]);
        assert.equal(replaced.hidden(replaced.card), false);
        replaced.viewport(replaced.card, true);
        replaced.inset(replaced.card, true);
        replaced.advance(350);
        assert.equal(replaced.card.animations.length, 0);
    } finally { replaced.dispose(); }
    assert.equal(replaced.observed().size, 0);
});

test('recalculates the inset from independent viewport dimensions after a resize', () => {
    const page = fixture();
    try {
        page.initialize();
        const triggerBeforeResize = page.trigger();
        page.resize(400, 700);
        assert.equal(page.trigger().options.rootMargin, '-133px -24px');
        assert.equal(triggerBeforeResize.targets.size, 0);
        assert.deepEqual([...page.trigger().targets], [page.heading, page.card]);
        assert.deepEqual([...page.observed()], [page.heading, page.card]);
        page.viewport(page.card, false);
        page.viewport(page.card, true);
        triggerBeforeResize.callback([{ target: page.card, isIntersecting: true }]);
        page.advance(350);
        assert.equal(page.card.animations.length, 0);
        page.inset(page.card, true);
        page.advance(350);
        assert.equal(page.card.animations.length, 1);
    } finally { page.dispose(); }
});

test('leaves the page visible when IntersectionObserver is unavailable', () => {
    const page = fixture({ supportsObserver: false });
    try {
        page.initialize();
        assert.equal(page.observed(), undefined);
        assert.equal(page.card.animations.length, 0);
    } finally { page.dispose(); }
});
