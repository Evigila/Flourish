import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { withBrowserDocument } from './browser-test-fixture.mjs';

const browser = [process.env.FLOURISH_HEADLESS_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
    .find(path => path && existsSync(path));
const read = (layer, file) => readFile(new URL(`../../src/Flourish.Blazor/Flourish.Blazor.${layer}/wwwroot/${file}.css`, import.meta.url), 'utf8');
const framework = await read('Framework', 'framework');
const styles = [await read('Framework', 'step-indicator'), await read('Framework', 'uniform-grid'), await read('Framework', 'form-dialog'),
    framework.replace(/@import[^;]+;/g, ''), await read('Design', 'foundation'), await read('Design', 'controls'),
    await read('Design', 'uniform-grid')].join('\n');

test('form dialog is opt-in through the packaged Framework entry point', () => {
    assert.match(framework, /@import url\('\.\/form-dialog\.css'\)/);
});
for (const [width, height, nested, count] of [[1280, 860, false, 1], [920, 600, true, 4], [360, 620, true, 3], [800, 370, false, 1]]) {
    test(`form dialog ${width}×${height} with ${count} steps and ${nested ? 'native' : 'footer'} actions`, {skip: !browser}, async () => {
        const actions = '<button class="f-button f-button-primary">Save</button><button type="button" class="f-button f-button-secondary">Cancel</button>';
        const steps = '<ol class="f-step-indicator" aria-label="Progress">' + Array.from({length:count}, (_,i) =>
            `<li class="f-step-indicator-item" ${i === 0 ? 'aria-current="step"' : ''}>Step ${i + 1}</li>`).join('') + '</ol>';
        const body = `<div data-f-form-content><h3>Review draft</h3><p>Review details before saving.</p>
            <div class="f-form-layout" style="--f-form-columns:3">
            ${'<label class="f-field">Name<input class="f-input"></label>'.repeat(14)}</div>
            ${nested ? '<div class="f-form-actions">' + actions + '</div>' : ''}</div>`;
        const html = `<!DOCTYPE html><style>${styles}</style><body class="f-root">
            <dialog data-f-form-dialog="true" class="f-dialog"><header class="f-dialog-header"><h2>Draft</h2>
            <button class="f-dialog-close">×</button></header><div class="f-dialog-body">
            ${nested ? '<form>' + steps + body + '</form>' : steps + body}</div>
            ${nested ? '' : '<footer class="f-dialog-actions">' + actions + '</footer>'}</dialog></body>`;
        const result = await withBrowserDocument(browser, html, ({evaluate}) => evaluate(`(() => {
            const one = s => document.querySelector(s), rect = s => one(s).getBoundingClientRect().toJSON();
            one('dialog').showModal();
            const body = one('.f-dialog-body'), rail = rect('ol'), column = rect('.f-form-layout'), input = rect('input');
            const visible = one('li').contains(document.elementFromPoint(rail.left+38, rect('li').top+12));
            const heading = rect('h3'), description = rect('p');
            body.scrollTop = body.scrollHeight;
            const long = { rail, visible, input, column, heading, description, titleOverflow:one('h2').scrollHeight - one('h2').clientHeight,
                viewport:rect('dialog'), content:rect('[data-f-form-content]'),
                scrolled:body.scrollTop, after:rect('ol'), body:rect('.f-dialog-body'),
                overflow:body.scrollWidth - body.clientWidth, cancel:rect('.f-button-secondary'), save:rect('.f-button-primary') };
            one('p').remove();
            document.querySelectorAll('label:not(:first-child)').forEach(el => el.remove());
            body.scrollTop = 0;
            const short = { heading:rect('h3'), column:rect('.f-form-layout'), save:rect('.f-button-primary') };
            return {...long, short};
        })()`), {width, height, emulateViewport:true});
        assert.ok(result.scrolled > 0 && result.overflow <= 1, JSON.stringify(result));
        assert.ok(result.visible, 'The rail must not be clipped by the body scroller');
        assert.ok(result.titleOverflow <= 0, 'An ordinary one-line title should not display a scrollbar');
        assert.equal(result.input.width, result.column.width);
        assert.equal(result.column.left, result.content.left);
        assert.equal(result.column.left, result.heading.left);
        assert.ok(result.description.top >= result.heading.bottom + 6 && result.column.top >= result.description.bottom + 16);
        assert.ok(result.short.column.top >= result.short.heading.bottom + 16);
        assert.ok(result.save.width < 160 && result.cancel.right < result.save.left);
        assert.ok(result.save.bottom <= result.viewport.bottom && result.save.top >= result.body.top);
        if (width > 760 && height > 420) {
            assert.ok(result.rail.right <= result.body.left + 1);
            assert.equal(result.rail.top, result.after.top);
            assert.ok(result.short.save.bottom > result.viewport.bottom - 48 && result.short.save.top > result.short.column.bottom);
        } else {
            assert.ok(result.rail.left >= result.body.left && result.rail.bottom < result.input.top);
        }
    });
}
