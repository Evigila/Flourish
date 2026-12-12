import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/patterns/header-layout.js', import.meta.url), 'utf8');
const { initializeShellHeaders, disposeShellHeader } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

test('normal chrome uses Medium while opted-in and docked headers share Large', async () => {
    const framework = await readFile(new URL('../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/framework.css', import.meta.url), 'utf8');
    assert.match(framework, /\.f-page-centered,\.f-content-container,\.shell-header \{\s*--f-centered-width:var\(--f-content-width,1180px\)/);
    assert.match(framework, /\.shell-header:is\(\.shell-header-full-width,\[data-f-shell-heading-active\]\) \{\s*--f-centered-width:100%/);
    const css = await readFile(new URL('../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/primitives/behavior.css', import.meta.url), 'utf8');
    assert.match(css, /\.shell-header \{[^}]*padding-inline: max\(var\(--f-centered-gutter\), calc\(\(100% - var\(--f-centered-width\)\) \/ 2 \+ var\(--f-centered-gutter\)\)\)/);
    assert.match(css, /data-shell-header-layout="inline"\] \{\s*grid-template-columns: max-content minmax\(0, 1fr\) max-content/);
    assert.match(css, /data-shell-header-layout="inline"\] > \.shell-header-center \{\s*grid-column: 2;\s*grid-row: 1/);
    assert.match(css, /data-shell-header-layout="inline"\] > \.shell-header-actions \{\s*grid-column: 3/);
    assert.match(css, /\.shell-header-actions \{[^}]*justify-self: end/);
});

test('the app launcher has a centered square trigger and centered service glyphs', async () => {
    const css = await readFile(new URL('../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/primitives/behavior.css', import.meta.url), 'utf8');
    assert.match(css, /\.f-app-launcher-trigger \{[^}]*inline-size: 48px;[^}]*block-size: 48px;[^}]*place-content: center/);
    assert.match(css, /\.f-app-launcher-panel \.f-app-uniform-grid-item > \.f-app-uniform-grid-button \{[^}]*place-content: center/);
});

test('document presentation bands use the remaining viewport and the shared centered width', async () => {
    const css = await readFile(new URL('../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/layout.css', import.meta.url), 'utf8');
    assert.match(css, /\.f-content-container \{[^}]*max-width:var\(--f-centered-width\)[^}]*padding-inline:var\(--f-centered-gutter\)/);
    assert.doesNotMatch(css, /--f-presentation-gutter-scale/);
    assert.match(css, /min-height:max\(calc\(100dvh - var\(--f-document-header-height\)\),var\(--f-band-min-height,0px\)\)/);
});

test('only opted-in brand and context use the accent fallback behind fixed foreground', async () => {
    const paint = await readFile(new URL('../../src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/primitives/ShellHeader.css', import.meta.url), 'utf8');
    const accent = [...paint.matchAll(/([^{}]+)\{[^{}]*\bcolor:\s*var\(--f-shell-header-foreground, var\(--f-accent, var\(--f-chrome-ink\)\)\)[^{}]*\}/g)];
    assert.deepEqual(accent.flatMap(match => match[1].split(',').map(selector => selector.trim())), [
        '.shell-header[data-shell-header-accent-brand] .shell-header-title > strong',
        '.shell-header[data-shell-header-accent-context] .shell-header-context',
    ]);
});

test('header wordmark alignment reserves paint space and shares navigation spacing', async () => {
    const paint = await readFile(new URL('../../src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/primitives/ShellHeader.css', import.meta.url), 'utf8');
    const wordmark = paint.match(/\.shell-header-title \.f-brand-wordmark\s*\{([^}]+)\}/)[1];
    assert.match(wordmark, /padding-block-start:[^;]+var\(--f-shell-wordmark-shift\)/);
    assert.match(wordmark, /padding-block-end:[^;]+var\(--f-shell-wordmark-shift\)/);
    assert.match(wordmark, /padding-inline-end:/);
    assert.doesNotMatch(wordmark, /(?:^|\s)translate\s*:/);
    const groupGap = paint.match(/\.shell-header-center > \.f-topbar-slot > \.f-inline-actions\s*\{\s*column-gap:\s*([^;]+)/)[1];
    const brandGap = paint.match(/:has\(> \.shell-header-center\) > \.shell-header-start\s*\{\s*padding-inline-end:\s*([^;]+)/)[1];
    assert.equal(groupGap, brandGap);
});

test('removed headers release every subscription and pending animation frame', () => {
    let resizeDisconnected = 0, mutationDisconnected = 0, cancelled = 0, removed = 0;
    const previous = Object.fromEntries(['ResizeObserver', 'MutationObserver', 'window', 'requestAnimationFrame', 'cancelAnimationFrame']
        .map(key => [key, globalThis[key]]));
    globalThis.ResizeObserver = class { disconnect() { resizeDisconnected++; } };
    globalThis.MutationObserver = class { disconnect() { mutationDisconnected++; } };
    globalThis.window = { addEventListener() {}, removeEventListener() { removed++; } };
    globalThis.requestAnimationFrame = () => 17;
    globalThis.cancelAnimationFrame = () => cancelled++;
    const header = { isConnected:true, style:{ removeProperty() {} }, removeAttribute() {} };
    try {
        initializeShellHeaders({ querySelectorAll:() => [header] });
        header.isConnected = false;
        initializeShellHeaders({ querySelectorAll:() => [] });
        disposeShellHeader(header);
        assert.equal(resizeDisconnected, 1);
        assert.equal(mutationDisconnected, 1);
        assert.equal(cancelled, 1);
        assert.equal(removed, 1);
    } finally {
        for (const [key, value] of Object.entries(previous)) {
            if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
        }
    }
});

test('header fit survives docking and the footer tracks real content edges through routing and resize', () => {
    const keys = ['ResizeObserver', 'MutationObserver', 'window', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle'];
    const previous = Object.fromEntries(keys.map(key => [key, globalThis[key]]));
    const frames = new Map();
    let nextFrame = 0, mutation, resize, mutationSettings;
    const observed = new Set();
    function element(classes, rect, computed = {}) {
        const attributes = new Map(), properties = new Map();
        return {
            rect, isConnected:true, computed:{ direction:'ltr', display:'flex', flexDirection:'row', paddingLeft:'0px', paddingRight:'0px', ...computed }, children:[],
            classList:{ contains:name => classes.includes(name) },
            style:{
                getPropertyValue:name => properties.get(name) ?? '',
                setProperty:(name, value) => properties.set(name, value),
                removeProperty:name => properties.delete(name)
            },
            getAttribute:name => name === 'style' ? [...properties].map(([key, value]) => `${key}:${value}`).join(';') || null : attributes.get(name) ?? null,
            hasAttribute:name => attributes.has(name),
            setAttribute:(name, value) => attributes.set(name, value),
            removeAttribute:name => attributes.delete(name),
            getBoundingClientRect() { return this.rect; },
            getClientRects() { return this.rendered ?? this.rect.width > 0 ? [this.rect] : []; },
            closest:selector => selector.includes('.f-menu-panel') ? null : surface,
            matches:selector => selector.split(',').some(part => classes.includes(part.slice(1)))
        };
    }
    const surface = {};
    const header = element(['shell-header'], { left:0, right:1920, width:1920 }, { paddingLeft:'394px', paddingRight:'394px' });
    const documentHeader = element(['f-document-surface-header'], { height:68 });
    documentHeader.parentElement = surface;
    header.closest = selector => selector === '.f-document-surface-header' ? documentHeader : surface;
    const brandWing = element(['shell-header-start'], { left:0, right:442, width:442 }, { paddingLeft:'10px', paddingRight:'10px' });
    brandWing.children = [element(['shell-header-brand'], { left:10, right:210, width:200 })];
    const center = element(['shell-header-center'], { left:442, right:1478, width:1036 });
    const slot = element(['f-topbar-slot'], center.rect), group = element(['f-inline-actions'], center.rect, { columnGap:'12px' });
    const menus = [element(['f-button'], { left:442, right:562, width:120 }), element(['f-button'], { left:574, right:706, width:132 })];
    const panel = element(['f-menu-panel'], { left:0, right:9001, width:9001 });
    group.children = [...menus, panel];
    slot.children = [group];
    center.children = [slot];
    center.querySelectorAll = () => menus;
    const actions = element(['shell-header-actions'], { left:1602, right:1920, width:318 }, { paddingRight:'10px' });
    const identity = element(['shell-header-identity'], { left:1602, right:1802, width:200 }, { paddingLeft:'15px', paddingRight:'15px', columnGap:'10px' });
    identity.children = [element(['f-icon'], { width:26 }), element(['name'], { width:134 })];
    const actionSlot = element(['f-topbar-slot'], { width:108 }), actionGroup = element(['f-inline-actions'], { width:108 }, { columnGap:'12px' });
    actionGroup.setAttribute('data-alignment', 'end');
    const language = element(['f-native-select-popup'], { width:48 }, { display:'inline-block' });
    const languageActions = element(['f-native-select-actions'], { width:48 }, { display:'inline-block' });
    const languageMenu = element(['f-action-menu'], { width:48 }, { display:'inline-flex' });
    const iconButton = () => {
        const button = element(['f-button', 'f-button-icon'], { width:48 }, { flexShrink:'0', flexBasis:'48px', minWidth:'0px' });
        button.children = [element(['f-icon'], { width:26 })];
        return button;
    };
    const languageTrigger = iconButton(), logout = iconButton();
    languageMenu.children = [languageTrigger];
    languageActions.children = [languageMenu];
    language.children = [element(['select'], { width:0 }), languageActions];
    const postForm = element(['form'], { width:48 });
    postForm.setAttribute('method', 'post'); postForm.setAttribute('action', '/org/example/auth/organization-logout');
    const antiforgery = element(['hidden-antiforgery'], { width:0 });
    antiforgery.setAttribute('type', 'hidden'); antiforgery.setAttribute('name', '__RequestVerificationToken'); antiforgery.setAttribute('value', 'fixture-token');
    logout.setAttribute('type', 'submit');
    postForm.children = [antiforgery, logout];
    actionGroup.children = [language, element(['f-dialog'], { width:0 }), postForm];
    actionSlot.children = [actionGroup];
    actions.children = [identity, actionSlot];
    actions.querySelectorAll = () => [identity.children[1], languageTrigger, logout];
    const target = element(['f-content-container'], { left:370, right:1550, width:1180 }, { paddingLeft:'72px', paddingRight:'72px' });
    const stage = element(['content-stage'], { left:0, right:1920, width:1920 });
    const firstFooter = element(['f-presentation-footer'], { left:0, right:1880, width:1880 });
    let footers = [firstFooter];
    stage.contains = () => false;
    stage.querySelectorAll = selector => selector === '.f-content-container' ? [target] : [];
    surface.querySelectorAll = selector => selector === '.f-presentation-footer' ? footers : [stage];
    header.querySelector = selector => selector === ':scope > .shell-header-start' ? brandWing : selector === ':scope > .shell-header-center' ? center : actions;
    header.querySelectorAll = () => [];
    const flush = () => {
        const pending = [...frames.values()];
        frames.clear();
        for (const callback of pending) callback();
    };
    const physicalFooterEdges = footer => {
        const start = Number.parseFloat(footer.style.getPropertyValue('--f-presentation-footer-content-start'));
        const end = Number.parseFloat(footer.style.getPropertyValue('--f-presentation-footer-content-end'));
        return footer.style.getPropertyValue('direction') === 'rtl'
            ? [footer.rect.left + end, footer.rect.right - start]
            : [footer.rect.left + start, footer.rect.right - end];
    };
    globalThis.ResizeObserver = class {
        constructor(callback) { resize = callback; }
        observe(node) { observed.add(node); } unobserve(node) { observed.delete(node); } disconnect() { observed.clear(); }
    };
    globalThis.MutationObserver = class {
        constructor(callback) { mutation = callback; }
        observe(node, settings) { mutationSettings = settings; } disconnect() {}
    };
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.requestAnimationFrame = callback => { frames.set(++nextFrame, callback); return nextFrame; };
    globalThis.cancelAnimationFrame = id => frames.delete(id);
    globalThis.getComputedStyle = node => ({ ...node.computed, direction:node.style.getPropertyValue('direction') || node.computed.direction });
    try {
        initializeShellHeaders({ querySelectorAll:() => [header] });
        flush();
        assert.ok(observed.has(documentHeader));
        assert.equal(stage.style.getPropertyValue('--f-document-header-height'), '68px');
        documentHeader.rect.height = 112;
        resize(); flush();
        assert.equal(stage.style.getPropertyValue('--f-document-header-height'), '112px', 'wrapped header height must reduce the presentation viewport again');
        assert.deepEqual(physicalFooterEdges(firstFooter), [442, 1478]);
        assert.equal(header.getAttribute('data-shell-header-layout'), 'inline');
        const brand = brandWing.children[0];
        const brandRect = brand.rect;
        header.setAttribute('data-f-shell-heading-active', '');
        brand.rect = { width:0 };
        resize(); flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'inline', 'docking keeps the last expanded layout');
        const label = element(['shell-header-title'], { width:0 });
        const brandName = element(['strong'], { width:0 });
        label.rendered = brandName.rendered = true;
        brandName.scrollWidth = 170;
        label.children = [brandName];
        brand.children = [element(['shell-header-logo'], { width:24 }), label];
        brand.computed.columnGap = '10px';
        brand.rect = { width:24 };
        header.removeAttribute('data-f-shell-heading-active');
        assert.ok(mutationSettings.attributeFilter.includes('data-f-shell-heading-active'));
        mutation([{ target:header, attributeName:'data-f-shell-heading-active' }]);
        flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'inline');
        brand.rect = brandRect;
        brand.children = [];
        flush();
        assert.ok(observed.has(center) && menus.every(menu => observed.has(menu)), 'menu controls must be observed even when their containing slot stays page-wide');
        assert.ok(observed.has(identity.children[1]) && observed.has(languageTrigger) && observed.has(logout), 'right-side controls and identity text must refresh fit even when the constrained wing stays the same width');
        assert.ok(mutationSettings.attributeFilter.includes('data-f-native-select-ready'), 'native language enhancement must refresh the control set even without a class/style change');
        mutation([{ target:firstFooter, attributeName:'style' }]);
        assert.equal(frames.size, 0, 'controller-owned footer styles must not feed another observer pass');

        firstFooter.style.setProperty('direction', 'rtl');
        mutation([{ target:firstFooter, attributeName:'style' }]);
        flush();
        assert.deepEqual(physicalFooterEdges(firstFooter), [442, 1478]);
        assert.equal(firstFooter.style.getPropertyValue('--f-presentation-footer-content-start'), '402px');

        target.rect = { left:510, right:1410, width:900 };
        target.computed.paddingLeft = target.computed.paddingRight = '24px';
        resize();
        flush();
        assert.deepEqual(physicalFooterEdges(firstFooter), [534, 1386]);
        const replacement = element(['f-presentation-footer'], { left:0, right:1920, width:1920 });
        footers = [replacement];
        mutation([{ target:surface, type:'childList' }]);
        flush();
        assert.equal(firstFooter.getAttribute('data-presentation-footer-layout'), null);
        assert.equal(firstFooter.style.getPropertyValue('--f-presentation-footer-content-start'), '');
        assert.equal(firstFooter.style.getPropertyValue('direction'), 'rtl', 'cleanup must retain caller-owned styles');
        assert.deepEqual(physicalFooterEdges(replacement), [534, 1386]);

        footers = [];
        mutation([{ target:surface, type:'childList' }]);
        flush();
        assert.equal(replacement.getAttribute('data-presentation-footer-layout'), null);
        footers = [replacement];
        mutation([{ target:surface, type:'childList' }]);
        flush();
        target.rect = { left:195, right:1614, width:1419 };
        resize();
        flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'inline', 'a 1px brand-gutter shortage should fit the menu instead of adding a row');
        target.computed.paddingLeft = target.computed.paddingRight = '25px';
        resize();
        flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'inline', 'the stretched 442px track must not replace the actual 220px branding requirement');
        target.rect = { left:0, right:1920, width:1920 };
        target.computed.paddingLeft = target.computed.paddingRight = '24px';
        resize();
        flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'inline', 'the page-wide InlineActions and open popup must not become intrinsic menu requirements');
        assert.deepEqual(physicalFooterEdges(replacement), [24, 1896], 'footer copy still follows the page rather than the clamped menu track');
        languageTrigger.rect.width = logout.rect.width = 26;
        resize();
        flush();
        header.computed.paddingLeft = header.computed.paddingRight = '24px';
        header.rect = { left:0, right:849, width:849 };
        resize();
        flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'stacked', '220px brand + 264px menu + 318px business actions need 802px');
        header.rect = { left:0, right:850, width:850 };
        resize();
        flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'inline', 'intrinsic menu geometry must recover a first row without measuring the old stretched slot');
        assert.equal(postForm.getAttribute('method'), 'post');
        assert.equal(postForm.getAttribute('action'), '/org/example/auth/organization-logout');
        assert.equal(postForm.children[0], antiforgery); assert.equal(postForm.children[1], logout);
        assert.equal(antiforgery.getAttribute('type'), 'hidden');
        assert.equal(antiforgery.getAttribute('name'), '__RequestVerificationToken');
        assert.equal(antiforgery.getAttribute('value'), 'fixture-token');
        assert.equal(logout.getAttribute('type'), 'submit');
        menus[0].rect.width++;
        resize();
        flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'stacked', 'a localized control width change must update the fit without a page-width change');
        menus[0].rect.width--;
        identity.children[1].rect.width++;
        resize(); flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'stacked', 'identity font metrics are part of the right-side budget even while its parent box stays constrained');
        identity.children[1].rect.width--;
        resize(); flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'inline', 'a released right-side constraint must recover the same single-row contract');

        const nativeLocale = element(['f-select', 'f-select-customized'], { width:48 }, { display:'flex' });
        nativeLocale.matches = selector => selector.split(',').includes('select');
        const nativeLabel = iconButton(), option = element(['native-option'], { width:190 }), optionGroup = element(['native-group'], { width:230 });
        nativeLocale.children = [nativeLabel, optionGroup];
        optionGroup.children = [option];
        actionGroup.children[0] = nativeLocale;
        optionGroup.rendered = false;
        resize(); flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'inline');
        optionGroup.rendered = true;
        mutation([{ target:nativeLocale, attributeName:'style' }]);
        flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'inline', 'visible native picker rows are outside the header width budget');
        nativeLocale.rect.width = 49;
        resize(); flush();
        assert.equal(header.getAttribute('data-shell-header-layout'), 'stacked', 'a real trigger size increase still affects fit');
        resize();
        disposeShellHeader(header);
        assert.equal(frames.size, 0);
        assert.equal(observed.size, 0);
        assert.equal(stage.style.getPropertyValue('--f-document-header-height'), '');
        assert.equal(replacement.getAttribute('data-presentation-footer-layout'), null);
        assert.equal(replacement.style.getPropertyValue('--f-presentation-footer-content-end'), '');
    } finally {
        disposeShellHeader(header);
        for (const [key, value] of Object.entries(previous)) {
            if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
        }
    }
});
