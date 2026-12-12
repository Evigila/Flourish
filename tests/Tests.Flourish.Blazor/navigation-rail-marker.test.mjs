import assert from 'node:assert/strict';
import test from 'node:test';
import { initializeNavigationRailMarkers } from '../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/patterns/navigation-rail-marker.js';

function fixture({ rtl = false, reduced = false, referrer = '' } = {}) {
    const observers = [];
    class Observer {
        constructor(callback) { this.callback = callback; observers.push(this); }
        observe() {}
        unobserve() {}
        disconnect() { this.disconnected = true; }
    }
    const item = (href, left, top) => ({
        href, visible:true,
        getBoundingClientRect:() => ({ left, top, right:left + 50, height:40 }),
        getClientRects() { return this.visible ? [this.getBoundingClientRect()] : []; }
    });
    const first = item('https://example.test/one/', 16, 120);
    const second = item('https://example.test/two/', 24, 192);
    let selected = [second];
    const props = new Map(), positions = [];
    const rail = {
        isConnected:true,
        ownerDocument:{ referrer, defaultView:{
            MutationObserver:Observer, ResizeObserver:Observer,
            matchMedia:() => ({ matches:reduced }), getComputedStyle:() => ({ direction:rtl ? 'rtl' : 'ltr' }),
            performance:{ getEntriesByType:() => [{ type:'navigate' }] }
        } },
        getBoundingClientRect:() => ({ top:100, left:10 }),
        querySelectorAll:query => query === 'a[href]' ? [first, second] : selected,
        style:{ setProperty:(key, value) => props.set(key, value) },
        setAttribute() { this.marker = true; positions.push([props.get('--f-rail-marker-x'), props.get('--f-rail-marker-y')]); },
        removeAttribute() { this.marker = false; }
    };
    const scope = { querySelectorAll:() => rail.isConnected ? [rail] : [] };
    initializeNavigationRailMarkers(scope);
    return { first, second, rail, positions, observers, scope, select(items) {
        selected = items;
        for (const observer of observers) observer.callback();
    }, dispose() { rail.isConnected = false; initializeNavigationRailMarkers(scope); } };
}

test('a shared marker moves with selection, follows the deepest visible node and releases observers on removal', () => {
    const f = fixture();
    try {
        assert.deepEqual(f.positions.at(-1), ['10px','112px']);
        initializeNavigationRailMarkers(f.scope);
        assert.equal(f.observers.length, 2);
        f.select([f.first]);
        assert.deepEqual(f.positions.at(-1), ['2px','40px']);
        f.select([f.first, f.second]);
        assert.deepEqual(f.positions.at(-1), ['10px','112px']);
        f.second.visible = false;
        f.select([f.first, f.second]);
        assert.deepEqual(f.positions.at(-1), ['2px','40px']);
        f.select([]);
        assert.equal(f.rail.marker, false);
    } finally { f.dispose(); }
    assert.ok(f.observers.every(observer => observer.disconnected));
});
test('static navigation starts from the matching referrer row and respects RTL and reduced motion', () => {
    const f = fixture({ referrer:'https://example.test/one/', rtl:true });
    try { assert.deepEqual(f.positions, [['57px','40px'],['65px','112px']]); }
    finally { f.dispose(); }
    const reduced = fixture({ referrer:'https://example.test/one/', reduced:true });
    try { assert.deepEqual(reduced.positions, [['10px','112px']]); }
    finally { reduced.dispose(); }
});
