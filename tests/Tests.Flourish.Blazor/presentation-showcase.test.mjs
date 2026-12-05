import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

const source = new URL('../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/showcase.js', import.meta.url);
const { initializePresentationShowcases } = await import('data:text/javascript;base64,' + (await fs.readFile(source)).toString('base64'));

function fixture() {
    const positions = [];
    const marker = { hidden: true, style: { setProperty: (name, value) => positions.push([name, value]) } };
    const items = [ { top: 50, height: 44 }, { top: 114, height: 60 }, { top: 216, height: 44 } ];
    let selection = 0;
    const list = Object.assign(new EventTarget(), {
        querySelector: () => ({ getBoundingClientRect: () => items[selection] }),
        querySelectorAll: () => items
    });
    const layout = {
        top: 40,
        querySelector: selector => selector.endsWith('-marker') ? marker : list,
        getBoundingClientRect() { return { top: this.top }; }
    };
    const observers = [];
    const root = {
        isConnected: true,
        contains: child => child === list || child === marker,
        querySelector: () => layout,
        ownerDocument: { defaultView: { ResizeObserver: class {
            targets = new Set();
            constructor(update) { this.update = update; observers.push(this); }
            observe(target) { this.targets.add(target); }
            unobserve(target) { this.targets.delete(target); }
            disconnect() { this.targets.clear(); }
        } } }
    };
    return {
        marker, items, positions, observers, root,
        initialize: () => initializePresentationShowcases({ querySelectorAll: () => root.isConnected ? [root] : [] }),
        select(index) {
            selection = index;
            list.dispatchEvent(new Event('change'));
        }
    };
}

test('positions one marker at the selected label and follows native changes and reflows', () => {
    const showcase = fixture();
    showcase.initialize();
    showcase.initialize();
    assert.equal(showcase.observers.length, 1);
    assert.equal(showcase.marker.hidden, false);
    assert.deepEqual(showcase.positions.at(-1), ['--f-presentation-showcase-marker-center', '32px']);

    showcase.select(1);
    assert.equal(showcase.positions.at(-1)[1], '104px');
    showcase.select(2);
    assert.equal(showcase.positions.at(-1)[1], '198px');
    showcase.items[2].top = 240;
    showcase.observers[0].update();
    assert.equal(showcase.positions.at(-1)[1], '222px');
});

test('hides a marker without a visible label and disposes detached observers and events', () => {
    const showcase = fixture();
    showcase.initialize();
    const removed = showcase.items.pop();
    showcase.initialize();
    assert.equal(showcase.observers[0].targets.has(removed), false);
    showcase.items[0].height = 0;
    showcase.observers[0].update();
    assert.equal(showcase.marker.hidden, true);

    showcase.root.isConnected = false;
    showcase.initialize();
    assert.equal(showcase.observers[0].targets.size, 0);
    const measurements = showcase.positions.length;
    showcase.select(1);
    assert.equal(showcase.positions.length, measurements);
});

test('skips marker enhancement when ResizeObserver is unavailable', () => {
    const showcase = fixture();
    delete showcase.root.ownerDocument.defaultView.ResizeObserver;
    showcase.initialize();
    showcase.select(1);
    assert.equal(showcase.marker.hidden, true);
    assert.deepEqual(showcase.positions, []);
});

test('uses logical placement and limits motion to browsers without reduced-motion preference', async () => {
    const layout = await fs.readFile(new URL('./layout.css', source), 'utf8');
    assert.match(layout, /\.f-presentation-showcase-marker\s*\{[^}]*inset-inline-start:[^}]*pointer-events:none;[^}]*transform:translateY/);
    const design = await fs.readFile(new URL('../../../Flourish.Blazor.Design/wwwroot/presentation.css', source), 'utf8');
    assert.match(design, /@media \(prefers-reduced-motion:no-preference\)\s*\{\s*\.f-presentation-showcase-marker\s*\{\s*transition:transform/);
});
