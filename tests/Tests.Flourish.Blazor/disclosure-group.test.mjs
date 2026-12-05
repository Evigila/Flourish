import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { initializeDisclosureGroups } from '../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/primitives/disclosure-group.js';

function fixture(initialStates) {
    const disclosures = initialStates.map(open => ({ open }));
    const handlers = [];
    const controls = { hidden: true };
    const group = {
        querySelector(selector) {
            assert.equal(selector, ':scope > .f-disclosure-group-actions');
            return controls;
        },
        querySelectorAll(selector) {
            assert.equal(selector, ':scope > .f-disclosure-group-items > .f-disclosure');
            return disclosures;
        },
        addEventListener(event, handler) {
            assert.equal(event, 'click');
            handlers.push(handler);
        },
    };
    controls.parentElement = group;
    return {
        controls, group, handlers,
        states: () => disclosures.map(disclosure => disclosure.open),
        action(value) {
            return {
                closest(selector) {
                    assert.equal(selector, '[data-f-disclosure-action]');
                    return {
                        dataset: { fDisclosureAction: value },
                        closest(actionsSelector) {
                            assert.equal(actionsSelector, '.f-disclosure-group-actions');
                            return controls;
                        },
                    };
                },
            };
        },
        dispatch(target) {
            for (const handler of handlers) handler({ currentTarget: group, target });
        },
    };
}

test('bulk disclosure actions preserve initial state, scope changes, and initialize once', () => {
    const faq = fixture([false, true, false]);
    const adjacent = fixture([false, true]);
    const scope = {
        querySelectorAll(selector) {
            assert.equal(selector, '[data-f-disclosure-group]');
            return [faq.group, adjacent.group];
        },
    };
    initializeDisclosureGroups(scope);
    initializeDisclosureGroups(scope);
    assert.equal(faq.controls.hidden, false);
    assert.equal(faq.handlers.length, 1);
    assert.deepEqual(faq.states(), [false, true, false]);

    faq.dispatch(faq.action('expand'));
    assert.deepEqual(faq.states(), [true, true, true]);
    assert.deepEqual(adjacent.states(), [false, true]);

    faq.dispatch(adjacent.action('collapse'));
    assert.deepEqual(faq.states(), [true, true, true]);
    faq.dispatch(faq.action('collapse'));
    assert.deepEqual(faq.states(), [false, false, false]);
});

test('disclosure content exposes an inline-end inset override and retains the default indent', async () => {
    const css = await readFile(new URL('../../src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/controls.css', import.meta.url), 'utf8');
    assert.match(css, /\.f-disclosure-content\s*\{[^}]*padding-inline-end:\s*var\(--f-disclosure-content-inset-end,\s*min\(12vw,\s*calc\(var\(--f-control-height,\s*44px\)\s*\+\s*var\(--f-space-4,\s*16px\)\)\)\);/);
});
