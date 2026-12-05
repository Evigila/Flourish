import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

const source = new URL('../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/card-track.js', import.meta.url);
const { initializePresentationCardTracks } = await import('data:text/javascript;base64,' + (await fs.readFile(source)).toString('base64'));

test('hides the scrollbar without losing native scrolling and extends only the card viewport', async () => {
    const layout = await fs.readFile(new URL('./layout.css', source), 'utf8');
    assert.match(layout, /\.f-presentation-card-track-viewport\s*\{[^}]*overflow-x:auto;[^}]*scrollbar-width:none;[^}]*scroll-snap-type:inline mandatory;/);
    assert.match(layout, /\.f-presentation-card-track-viewport::-webkit-scrollbar\s*\{\s*display:none;/);
    assert.match(layout, /\.f-presentation-band-card-bleed\s*\{\s*container-type:inline-size;/);
    assert.match(layout, /\.f-presentation-band-card-bleed > \.f-content-container > \.f-presentation-card-track > \.f-presentation-card-track-viewport\s*\{\s*margin-inline-end:calc\(\(100% - 100cqi\) \/ 2\);/);
    const designRoot = new URL('../../../Flourish.Blazor.Design/wwwroot/', source);
    const [design, palette] = await Promise.all([
        fs.readFile(new URL('presentation.css', designRoot), 'utf8'),
        fs.readFile(new URL('amethyst.css', designRoot), 'utf8')
    ]);
    assert.match(design, /\.f-presentation-card-track-viewport > \.f-presentation-card\s*\{[^}]*min-block-size:40rem;[^}]*border:0;/);
    assert.match(palette, /--f-presentation-card-track-surface:\s*var\(--f-amethyst-0\)/);
    assert.match(palette, /--f-presentation-card-track-ink:\s*var\(--f-amethyst-100\)/);
});

class Control extends EventTarget {
    attributes = new Map();
    setAttribute(name, value) { this.attributes.set(name, value); }
    getAttribute(name) { return this.attributes.get(name); }
    click() { this.dispatchEvent(new Event('click')); }
}

function fixture({ rtl = false, reducedMotion = false } = {}) {
    const previous = new Control();
    const next = new Control();
    const controls = { hidden: true, querySelector: selector => selector.includes('"-1"') ? previous : next };
    let observer;
    const calls = [];
    const viewport = Object.assign(new EventTarget(), {
        scrollLeft: 0,
        scrollWidth: 600,
        clientWidth: 200,
        getBoundingClientRect() { return { left: 0, right: this.clientWidth }; },
        scrollTo(options) {
            calls.push(options);
            this.scrollLeft = options.left;
            this.dispatchEvent(new Event('scroll'));
        }
    });
    viewport.children = [0, 150, 300, 450].map(start => ({
        getBoundingClientRect() {
            const offset = start - Math.abs(viewport.scrollLeft);
            return rtl ? { right: viewport.clientWidth - offset } : { left: offset };
        }
    }));
    const ownerDocument = { defaultView: {
        getComputedStyle: () => ({ direction: rtl ? 'rtl' : 'ltr' }),
        matchMedia: () => ({ matches: reducedMotion }),
        ResizeObserver: class {
            constructor(update) { observer = this; this.update = update; }
            observe() {}
            disconnect() { this.disconnected = true; }
        }
    } };
    const root = {
        ownerDocument,
        isConnected: true,
        contains: child => child === viewport || child === controls,
        querySelector: selector => selector.endsWith('-viewport') ? viewport : controls
    };
    const scope = { querySelectorAll: () => root.isConnected ? [root] : [] };
    return {
        previous, next, viewport, controls, calls,
        initialize: () => initializePresentationCardTracks(scope),
        resize: () => observer.update(),
        dispose: () => {
            root.isConnected = false;
            initializePresentationCardTracks(scope);
            assert.equal(observer.disconnected, true);
        }
    };
}

test('steps by snap offsets, handles the clamped last page, and ignores repeated initialization', () => {
    const track = fixture();
    track.initialize();
    track.initialize();
    assert.equal(track.controls.hidden, false);
    assert.equal(track.previous.getAttribute('aria-disabled'), 'true');
    track.previous.click();
    track.next.click();
    track.next.click();
    track.next.click();
    assert.equal(track.next.getAttribute('aria-disabled'), 'true');
    track.next.click();
    track.previous.click();
    assert.deepEqual(track.calls.map(call => call.left), [150, 300, 400, 300]);
    track.dispose();
    track.previous.click();
    assert.equal(track.calls.length, 4);
});

test('normalizes RTL offsets, respects reduced motion, and hides controls when every card fits', () => {
    const track = fixture({ rtl: true, reducedMotion: true });
    track.initialize();
    track.next.click();
    assert.deepEqual(track.calls, [{ left: -150, behavior: 'instant' }]);
    track.viewport.clientWidth = 600;
    track.resize();
    assert.equal(track.controls.hidden, true);
    track.next.click();
    assert.equal(track.calls.length, 1);
    track.dispose();
});
