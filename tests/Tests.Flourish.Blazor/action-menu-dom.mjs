import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { waitForBrowserEndpoint, withBrowserDocument } from './browser-test-fixture.mjs';


let checks = 0;
const check = async (name, action) => { await action(); checks++; process.stdout.write(`PASS ${name}\n`); };
await check('Browser endpoint discovery retries a missing or temporarily locked port file and returns the actual endpoint', async () => {
    const responses = [Object.assign(new Error('not created'), {code:'ENOENT'}), Object.assign(new Error('being written'), {code:'EBUSY'}), '43210\r\n/devtools/browser/fixture\r\n'];
    let elapsed = 0;
    const endpoint = await waitForBrowserEndpoint('isolated-profile/DevToolsActivePort', () => undefined, {
        readFile: async (file, encoding) => {
            assert.equal(file, 'isolated-profile/DevToolsActivePort'); assert.equal(encoding, 'utf8');
            const response = responses.shift(); if (response instanceof Error) throw response; return response;
        },
        now: () => elapsed, pause: async milliseconds => { elapsed += milliseconds; }
    });
    assert.equal(endpoint, 'ws://127.0.0.1:43210/devtools/browser/fixture');
    assert.equal(responses.length, 0); assert.equal(elapsed, 100);
});
await check('A persistently locked browser port file still fails at the original ten-second deadline', async () => {
    let elapsed = 0;
    await assert.rejects(waitForBrowserEndpoint('isolated-profile/DevToolsActivePort', () => undefined, {
        readFile: async () => { throw Object.assign(new Error('still locked'), {code:'EBUSY'}); },
        now: () => elapsed, pause: async milliseconds => { elapsed += milliseconds; }
    }), /within 10000ms/);
    assert.equal(elapsed, 10000);
});
await check('Browser endpoint discovery does not conceal permission or unrelated filesystem failures', async () => {
    const failure = Object.assign(new Error('access denied'), {code:'EPERM'});
    await assert.rejects(waitForBrowserEndpoint('isolated-profile/DevToolsActivePort', () => undefined, {
        readFile: async () => { throw failure; }, pause: async () => assert.fail('Unexpected retry')
    }), error => error === failure);
});
await check('Browser launch errors fail endpoint discovery before reading or retrying', async () => {
    const failure = new Error('browser launch failed');
    await assert.rejects(waitForBrowserEndpoint('isolated-profile/DevToolsActivePort', () => failure, {
        readFile: async () => assert.fail('Unexpected read'), pause: async () => assert.fail('Unexpected retry')
    }), error => error === failure);
});
class Style {
    values = new Map();
    getPropertyValue(name) { return this.values.get(name) ?? ''; }
    getPropertyPriority() { return ''; }
    setProperty(name, value) { this.values.set(name, value); }
    removeProperty(name) { this.values.delete(name); }
}
class Node {
    attrs = new Map(); events = new Map(); children = []; parent = null; style = new Style();
    disabled = false; hidden = false; isConnected = true; open = false; popoverOpen = false;
    constructor(tag = 'button') { this.tag = tag; }
    get tagName() { return this.tag.toUpperCase(); }
    append(...nodes) { this.children.push(...nodes); nodes.forEach(node => node.parent = this); }
    setAttribute(name, value) { this.attrs.set(name, String(value)); }
    getAttribute(name) { return this.attrs.get(name) ?? null; }
    removeAttribute(name) { this.attrs.delete(name); }
    matches(selector) {
        if (selector === ':popover-open') return this.popoverOpen;
        if (selector === ':disabled') return this.disabled || this.attrs.has('disabled');
        if (selector === '.f-action-menu') return this.getAttribute('class')?.split(' ').includes('f-action-menu') ?? false;
        return selector.split(',').some(part => {
            part = part.trim();
            if (part === '.f-action-menu') return this.getAttribute('class')?.split(' ').includes('f-action-menu') ?? false;
            if (part === 'summary') return this.tag === 'summary';
            const attribute = part.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
            if (attribute && attribute[1].startsWith('data-f-')) return attribute[2] === undefined ? this.attrs.has(attribute[1]) : this.getAttribute(attribute[1]) === attribute[2];
            if (part === 'a') return this.tag === 'a';
            if (part === 'button') return this.tag === 'button';
            if (part === 'a[href]') return this.tag === 'a' && this.attrs.has('href');
            if (part === '[hidden]') return this.hidden || this.attrs.has('hidden');
            if (part === '[inert]') return this.attrs.has('inert');
            if (part === '[disabled]') return this.disabled || this.attrs.has('disabled');
            if (part === '[aria-disabled="true"]') return this.getAttribute('aria-disabled') === 'true';
            if (part === '[role="menu"]') return this.getAttribute('role') === 'menu';
            if (part === '[role="menuitem"]') return this.getAttribute('role') === 'menuitem';
            if (part === '[role="menuitem"]:not([disabled])') return this.getAttribute('role') === 'menuitem' && !this.disabled && !this.attrs.has('disabled');
            if (part === '[tabindex]:not([tabindex="-1"])') return this.attrs.has('tabindex') && this.getAttribute('tabindex') !== '-1';
            if (part === '[autofocus]') return this.attrs.has('autofocus');
            return ['button','input','select','textarea'].some(tag => part === `${tag}:not([disabled])` && this.tag === tag && !this.disabled && !this.attrs.has('disabled'));
        });
    }
    contains(node) { return node === this || this.children.some(child => child.contains(node)); }
    closest(selector) { for (let node = this; node; node = node.parent) if (node.matches(selector)) return node; return null; }
    querySelectorAll(selector) {
        if (selector.includes(':scope >')) return this.children.filter(node => node.matches(selector.replaceAll(':scope >','')));
        return this.children.flatMap(node => [...(node.matches(selector) ? [node] : []), ...node.querySelectorAll(selector)]); }
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
    addEventListener(type, handler, options = false) {
        const events = this.events.get(type) ?? []; events.push({ handler, capture: options === true || options?.capture === true }); this.events.set(type, events);
    }
    removeEventListener(type, handler) { this.events.set(type, (this.events.get(type) ?? []).filter(listener => listener.handler !== handler)); }
    emit(type, event) { for (const { handler } of [...(this.events.get(type) ?? [])]) { handler(event); if (event.immediateStopped) break; } }
    getClientRects() { return this.hidden ? [] : [this.getBoundingClientRect()]; }
    getBoundingClientRect() { return { left: 20, right: 80, top: 100, bottom: 136, width: this.tag === 'div' ? 160 : 60, height: this.tag === 'div' ? 180 : 36 }; }
    focus() { document.activeElement = this; }
    showPopover() { this.popoverOpen = true; }
    hidePopover() { this.popoverOpen = false; }
    showModal() { this.open = true; }
    close() { this.open = false; }
    scrollTo() {}
}
globalThis.document = new Node('document'); document.body = new Node('body'); document.documentElement = new Node('html'); document.documentElement.clientWidth = 800;
globalThis.window = new Node('window'); window.innerHeight = 600;
const observers = [];
globalThis.MutationObserver = class { constructor(callback) { this.callback = callback; observers.push(this); } observe() {} disconnect() { this.disconnected = true; } };
globalThis.getComputedStyle = node => ({ length: 0, minWidth: node.style.getPropertyValue('min-width') || '0px', maxHeight: node.style.getPropertyValue('max-height') || 'none', getPropertyValue: name => node.style.getPropertyValue(name) });
globalThis.CSS = { escape: value => value };
const sourcePath = new URL('../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/', import.meta.url);
const api = await import(new URL('controls.js', sourcePath));
const event = (target, key) => ({ target, key, defaultPrevented: false, propagationStopped: false, immediateStopped: false,
    preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.propagationStopped = true; },
    stopImmediatePropagation() { this.immediateStopped = true; this.propagationStopped = true; } });
function dispatchClick(target) {
    const click = event(target); const path = [];
    for (let node = target; node; node = node.parent) path.push(node);
    const invoke = (node, capture) => {
        for (const listener of [...(node.events.get('click') ?? [])]) {
            if (listener.capture !== capture) continue;
            listener.handler(click); if (click.immediateStopped) break;
        }
    };
    for (const node of [...path].reverse()) { invoke(node, true); if (click.propagationStopped) return click; }
    for (const node of path) { invoke(node, false); if (click.propagationStopped) break; }
    return click;
}
const trigger = new Node(), menu = new Node('div'); menu.setAttribute('role', 'menu');
const first = new Node(), nativeDisabled = new Node(), ariaDisabled = new Node('a'), customDisabled = new Node('span'), hidden = new Node(), inert = new Node(), last = new Node();
for (const item of [first,nativeDisabled,ariaDisabled,customDisabled,hidden,inert,last]) item.setAttribute('role', 'menuitem');
nativeDisabled.disabled = true; ariaDisabled.setAttribute('href', '/should-not-navigate'); ariaDisabled.setAttribute('aria-disabled', 'true');
customDisabled.setAttribute('tabindex', '0'); customDisabled.setAttribute('aria-disabled', 'true'); hidden.hidden = true; inert.setAttribute('inert', '');
menu.append(first,nativeDisabled,ariaDisabled,customDisabled,hidden,inert,last);
api.attachMenu(trigger, menu);
await check('Native and aria-disabled triggers cannot open the actual menu', () => {
    trigger.disabled = true; api.toggleMenu(trigger, menu); assert.equal(menu.popoverOpen, false);
    trigger.disabled = false; trigger.setAttribute('aria-disabled', 'true'); api.toggleMenu(trigger, menu); assert.equal(menu.popoverOpen, false);
    trigger.removeAttribute('aria-disabled');
});
await check('Keyboard navigation skips disabled links, hidden and inert items', () => {
    api.toggleMenu(trigger, menu); assert.equal(menu.popoverOpen, true); assert.equal(document.activeElement, first);
    document.emit('keydown', event(first, 'ArrowDown')); assert.equal(document.activeElement, last);
    document.emit('keydown', event(last, 'ArrowUp')); assert.equal(document.activeElement, first);
    document.emit('keydown', event(first, 'End')); assert.equal(document.activeElement, last);
    document.emit('keydown', event(last, 'Home')); assert.equal(document.activeElement, first);
});
await check('Disabled click capture prevents native callbacks and preserves the open menu', async () => {
    assert.equal(menu.events.get('click')[0].capture, true);
    for (const disabled of [nativeDisabled,ariaDisabled,customDisabled,hidden,inert]) {
        let actions = 0; const action = () => actions++; disabled.addEventListener('click', action);
        const click = dispatchClick(disabled); await Promise.resolve();
        assert.equal(click.defaultPrevented, true); assert.equal(actions, 0); assert.equal(menu.popoverOpen, true);
        disabled.removeEventListener('click', action);
    }
});
await check('Nested icons within disabled native actions cannot activate them', async () => {
    const icon = new Node('svg'); ariaDisabled.append(icon);
    const click = dispatchClick(icon); await Promise.resolve();
    assert.equal(click.defaultPrevented, true); assert.equal(click.immediateStopped, true); assert.equal(menu.popoverOpen, true);
});
await check('Enabled native action dispatch precedes the actual queued menu dismissal', async () => {
    let actions = 0; first.addEventListener('click', () => { actions++; assert.equal(menu.popoverOpen, true); });
    const click = dispatchClick(first);
    assert.equal(actions, 1); assert.equal(click.defaultPrevented, false); assert.equal(menu.popoverOpen, true);
    await Promise.resolve(); assert.equal(menu.popoverOpen, false); assert.equal(trigger.getAttribute('aria-expanded'), 'false');
});
await check('Escape closes the actual menu and restores its trigger', () => {
    api.toggleMenu(trigger, menu); const escape = event(last, 'Escape'); document.emit('keydown', escape);
    assert.equal(escape.defaultPrevented, true); assert.equal(menu.popoverOpen, false); assert.equal(document.activeElement, trigger);
});
await check('Outside press and idempotent teardown release the real menu listeners', () => {
    api.toggleMenu(trigger, menu); const outside = new Node(); outside.focus();
    document.emit('pointerdown', event(outside)); assert.equal(menu.popoverOpen, false); assert.equal(document.activeElement, outside);
    api.toggleMenu(trigger, menu); api.detachMenu(trigger, menu); api.detachMenu(trigger, menu);
    assert.equal(menu.popoverOpen, false); assert.equal(trigger.events.get('keydown').length, 0); assert.equal(menu.events.get('click').length, 0);
    assert.equal(observers[0].disconnected, true);
});
await check('Current menu CSS excludes disabled links from hover, pressed and focus preview paint', async () => {
    function selectorArms(text) {
        const arms = [];
        let depth = 0, start = 0;
        for (let index = 0; index < text.length; index++) {
            if (text[index] === '(') depth++;
            if (text[index] === ')') depth--;
            if (text[index] === ',' && depth === 0) {
                arms.push(text.slice(start,index).trim());
                start = index + 1;
            }
        }
        arms.push(text.slice(start).trim());
        return arms;
    }
    for (const name of ['controls.css','dropdown.css']) {
        const css = await fs.readFile(new URL(`../../src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/${name}`, import.meta.url), 'utf8');
        let guarded = 0;
        for (const block of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
            if (!/background:\s*var\(--f-(?:target-(?:preview|click)|preview-danger|click-danger)/.test(block[2])) continue;
            for (const selector of selectorArms(block[1])) {
                if (!selector.includes('.f-menu-item') && !selector.includes('.f-dropdown-item') && !selector.includes('.f-menu-danger')) continue;
                assert.ok(selector.includes(':not([aria-disabled="true"])'), selector); assert.ok(selector.includes(':not(:disabled)'), selector); guarded++;
            }
        }
        assert.ok(guarded >= 3, name); assert.match(css, /\.f-(?:menu|dropdown)-item\[aria-disabled="true"\][^{]*\{[^}]*cursor:\s*not-allowed/);
    }
});
const disclosure = new Node('details'), summary = new Node('summary'), nativePanel = new Node('div'), nativeAction = new Node();
disclosure.setAttribute('class', 'f-action-menu');
nativePanel.setAttribute('role', 'menu'); nativeAction.setAttribute('role', 'menuitem'); nativePanel.append(nativeAction); disclosure.append(summary,nativePanel);
await check('Native ChildContent command policy dismisses the same disclosure after dispatch', async () => {
    api.attachDisclosureMenu(disclosure,summary,nativePanel,true); disclosure.open = true; disclosure.emit('toggle', {});
    let actions = 0; nativeAction.addEventListener('click', () => { actions++; assert.equal(disclosure.open, true); });
    dispatchClick(nativeAction); assert.equal(actions, 1); assert.equal(nativePanel.popoverOpen, true);
    await Promise.resolve(); assert.equal(nativePanel.popoverOpen, false); assert.equal(disclosure.open, false);
});
await check('Disclosure refresh updates command policy without duplicating listener owners', async () => {
    api.attachDisclosureMenu(disclosure,summary,nativePanel); api.attachDisclosureMenu(disclosure,summary,nativePanel);
    assert.equal(disclosure.events.get('toggle').length, 1); assert.equal(nativePanel.events.get('click').length, 1);
    disclosure.open = true; disclosure.emit('toggle', {}); dispatchClick(nativeAction); await Promise.resolve();
    assert.equal(nativePanel.popoverOpen, true); assert.equal(disclosure.open, true);
    api.attachDisclosureMenu(disclosure,summary,nativePanel,true); dispatchClick(nativeAction); await Promise.resolve();
    assert.equal(disclosure.open, false); api.detachMenu(summary,nativePanel);
    assert.equal(disclosure.events.get('toggle').length, 0); assert.equal(nativePanel.events.get('click').length, 0);
});
await check('Native hover opens the same disclosure and top layer without moving focus', () => {
    const outside = new Node(); outside.focus();
    api.attachDisclosureMenu(disclosure,summary,nativePanel,true,true);
    disclosure.emit('pointerenter', { pointerType: 'mouse' });
    assert.equal(disclosure.open, true); assert.equal(nativePanel.popoverOpen, true);
    assert.equal(summary.getAttribute('aria-expanded'), 'true'); assert.equal(document.activeElement, outside);
    assert.equal(nativePanel.style.top, '136px');
    // The browser subsequently emits a toggle for details.open; it must not close or focus the panel.
    disclosure.emit('toggle', {}); assert.equal(nativePanel.popoverOpen, true); assert.equal(document.activeElement, outside);
});
await check('Native hover stays open across both regions and pointer clicks do not toggle it shut', () => {
    disclosure.emit('pointerleave', { pointerType: 'mouse', relatedTarget: nativeAction });
    nativePanel.emit('pointerleave', { pointerType: 'mouse', relatedTarget: summary });
    const click = event(summary); click.detail = 1; summary.emit('click', click);
    assert.equal(click.defaultPrevented, true); assert.equal(disclosure.open, true); assert.equal(nativePanel.popoverOpen, true);
});
await check('Click-only app launcher preserves native service links and supports keyboard selection', async () => {
    const owner = new Node('div'), button = new Node(), panel = new Node('div'), grid = new Node('div');
    const links = [new Node('a'), new Node('a'), new Node('a')];
    const labels = [new Node('span'), new Node('span'), new Node('span')];
    owner.setAttribute('data-f-popup','menu');
    owner.setAttribute('data-f-popup-dismiss-action','true');
    panel.setAttribute('data-f-popup-panel','');
    panel.setAttribute('role','menu');
    for (const [index, link] of links.entries()) {
        link.setAttribute('role','menuitem');
        link.setAttribute('tabindex','-1');
        link.setAttribute('href','/service/' + index);
        const tile = new Node('div');
        tile.setAttribute('role','presentation');
        tile.append(link,labels[index]);
        grid.append(tile);
    }
    grid.setAttribute('role','presentation');
    panel.append(grid);
    owner.append(button,panel);
    const root = new Node('div');
    root.append(owner);
    api.initializePopups(root);
    owner.emit('pointerenter',{pointerType:'mouse'});
    button.emit('focus',event(button));
    assert.equal(panel.popoverOpen,false);
    button.focus();
    const keyboardClick = event(button);
    keyboardClick.detail = 0;
    button.emit('click',keyboardClick);
    assert.equal(document.activeElement,links[0]);
    assert.equal(button.getAttribute('aria-expanded'),'true');
    document.emit('keydown',event(links[0],'ArrowDown'));
    assert.equal(document.activeElement,links[1]);
    document.emit('keydown',event(links[1],'End'));
    assert.equal(document.activeElement,links[2]);
    document.emit('keydown',event(links[2],'Escape'));
    assert.equal(document.activeElement,button);
    assert.equal(button.getAttribute('aria-expanded'),'false');
    button.emit('click',keyboardClick);
    dispatchClick(labels[0]);
    await Promise.resolve();
    assert.equal(panel.popoverOpen,true);
    const linkClick = dispatchClick(links[0]);
    assert.equal(linkClick.defaultPrevented,false);
    await Promise.resolve();
    assert.equal(panel.popoverOpen,false);
    const pointerClick = event(button);
    pointerClick.detail = 1;
    button.emit('click',pointerClick);
    document.emit('pointerdown',event(new Node()));
    assert.equal(button.getAttribute('aria-expanded'),'false');
    api.detachMenu(button,panel);
});

await check('Native hover closes on leave and restores only focus owned by the menu', () => {
    const outside = document.activeElement;
    nativePanel.emit('pointerleave', { pointerType: 'mouse', relatedTarget: null });
    assert.equal(disclosure.open, false); assert.equal(nativePanel.popoverOpen, false); assert.equal(document.activeElement, outside);
    disclosure.emit('pointerenter', { pointerType: 'mouse' }); nativeAction.focus();
    disclosure.emit('pointerleave', { pointerType: 'mouse', relatedTarget: new Node() });
    assert.equal(disclosure.open, false); assert.equal(document.activeElement, summary);
});
await check('Native touch ignores hover and keyboard activation focuses the enabled menu action', () => {
    disclosure.emit('pointerenter', { pointerType: 'touch' }); assert.equal(disclosure.open, false);
    const click = event(summary); click.detail = 0; summary.emit('click', click);
    assert.equal(click.defaultPrevented, true); assert.equal(disclosure.open, true); assert.equal(document.activeElement, nativeAction);
    document.emit('keydown', event(nativeAction, 'Escape')); assert.equal(disclosure.open, false); assert.equal(document.activeElement, summary);
    click.detail = 1; summary.emit('click', click); assert.equal(disclosure.open, true);
    api.closeMenu(summary,nativePanel,false);
});
await check('Native hover respects aria-disabled and inert availability', () => {
    summary.setAttribute('aria-disabled','true'); disclosure.emit('pointerenter', { pointerType: 'mouse' });
    assert.equal(disclosure.open, false); summary.removeAttribute('aria-disabled');
    disclosure.setAttribute('inert',''); disclosure.emit('pointerenter', { pointerType: 'mouse' });
    assert.equal(disclosure.open, false); disclosure.removeAttribute('inert');
});
await check('Native hover refresh switches back to disclosure clicks and teardown releases all listeners', () => {
    disclosure.emit('pointerenter', { pointerType: 'mouse' }); assert.equal(disclosure.open, true);
    api.attachDisclosureMenu(disclosure,summary,nativePanel,true,false);
    assert.equal(disclosure.open, false); assert.equal(nativePanel.popoverOpen, false);
    disclosure.emit('pointerenter', { pointerType: 'mouse' }); assert.equal(disclosure.open, false);
    const click = event(summary); click.detail = 1; summary.emit('click',click); assert.equal(click.defaultPrevented,false);
    disclosure.open = true; disclosure.emit('toggle',{}); assert.equal(nativePanel.popoverOpen,true);
    api.attachDisclosureMenu(disclosure,summary,nativePanel,true,false);
    assert.equal(disclosure.events.get('toggle').length,1); assert.equal(summary.events.get('click').length,1);
    api.detachMenu(summary,nativePanel); api.detachMenu(summary,nativePanel);
    for (const [node,type] of [[disclosure,'toggle'],[disclosure,'pointerenter'],[disclosure,'pointerleave'],[summary,'click'],[summary,'keydown'],[nativePanel,'pointerleave']])
        assert.equal(node.events.get(type).length,0,`${node.tag} ${type}`);
});
await check('A real menu action preserves its invoker across an asynchronously opened dialog', async () => {
    api.attachMenu(trigger,menu); api.toggleMenu(trigger,menu); first.focus(); dispatchClick(first); await Promise.resolve();
    assert.equal(menu.popoverOpen,false); const dialog = new Node('dialog'); dialog.id = 'async-confirmation';
    api.synchronizeDialog(dialog,true,{ invokeMethodAsync: async () => {} }); assert.equal(dialog.open,true);
    api.synchronizeDialog(dialog,false,{}); assert.equal(document.activeElement,trigger); api.detachDialog(dialog); api.detachMenu(trigger,menu);
});
await check('A queued action close does not dismiss another independently opened menu', async () => {
    const nextTrigger = new Node(), nextPanel = new Node('div'), nextAction = new Node(); nextAction.setAttribute('role','menuitem'); nextPanel.append(nextAction);
    api.attachMenu(trigger,menu); api.attachMenu(nextTrigger,nextPanel); api.toggleMenu(trigger,menu); dispatchClick(first);
    api.toggleMenu(nextTrigger,nextPanel); await Promise.resolve();
    assert.equal(menu.popoverOpen,false); assert.equal(nextPanel.popoverOpen,true);
    api.detachMenu(trigger,menu); api.detachMenu(nextTrigger,nextPanel);
});
await check('Removing the current trigger releases its actual observer and popup ownership', () => {
    const removed = new Node(), panel = new Node('div'); api.attachMenu(removed,panel); api.toggleMenu(removed,panel);
    const observer = observers.at(-1); removed.isConnected = false; observer.callback();
    assert.equal(panel.popoverOpen,false); assert.equal(observer.disconnected,true); assert.equal(removed.events.get('keydown').length,0);
});

await check('Strong menus reject every implicit dismissal and preserve selection dispatch', async () => {
    const owner = new Node('details'), control = new Node('summary'), popup = new Node('div'), choice = new Node();
    owner.setAttribute('class','f-action-menu'); owner.setAttribute('data-f-popup-strength','strong');
    popup.setAttribute('role','menu'); choice.setAttribute('role','menuitem'); popup.append(choice); owner.append(control,popup);
    api.attachDisclosureMenu(owner,control,popup,true,true); owner.emit('pointerenter',{pointerType:'mouse'});
    const outside = new Node(); document.emit('pointerdown',event(outside)); document.emit('focusin',event(outside));
    document.emit('keydown',event(choice,'Escape')); owner.emit('pointerleave',{pointerType:'mouse',relatedTarget:outside});
    const click = event(control); click.detail = 1; control.emit('click',click);
    assert.equal(click.defaultPrevented,true); assert.equal(popup.popoverOpen,true);
    owner.open = false; owner.emit('toggle',{}); assert.equal(owner.open,true);
    const other = new Node(), otherPopup = new Node('div'); api.attachMenu(other,otherPopup); api.toggleMenu(other,otherPopup);
    assert.equal(popup.popoverOpen,true); api.detachMenu(other,otherPopup);
    let selected = 0; choice.addEventListener('click',()=>selected++); dispatchClick(choice); await Promise.resolve();
    assert.equal(selected,1); assert.equal(popup.popoverOpen,false); api.detachMenu(control,popup);
});
await check('Strong multiple selection remains open until the explicit completion control', async () => {
    const owner = new Node('details'), control = new Node('summary'), popup = new Node('div'), choice = new Node(), complete = new Node();
    owner.setAttribute('data-f-popup-strength','strong'); complete.setAttribute('data-f-popup-close','');
    popup.append(choice,complete); owner.append(control,popup);
    api.attachDisclosureMenu(owner,control,popup,false); owner.open = true; owner.emit('toggle',{});
    dispatchClick(choice); await Promise.resolve(); assert.equal(popup.popoverOpen,true);
    dispatchClick(complete); await Promise.resolve(); assert.equal(popup.popoverOpen,false); api.detachMenu(control,popup);
});
await check('The automatic SSR asset enhances a native menu below its real trigger and installs one outside-dismiss owner', async () => {
    const owner = new Node('details'), control = new Node('summary'), popup = new Node('div'), choice = new Node();
    owner.setAttribute('data-f-popup','menu'); owner.setAttribute('data-f-popup-dismiss-action','true');
    popup.setAttribute('data-f-popup-panel',''); choice.setAttribute('role','menuitem'); popup.append(choice); owner.append(control,popup);
    document.append(document.body); document.body.append(owner); document.readyState = 'complete';
    await import(new URL('primitives/input-behaviors.js', sourcePath));
    assert.equal(owner.getAttribute('data-f-enhanced'),'true'); assert.equal(popup.getAttribute('popover'),'manual');
    owner.open = true; owner.emit('toggle',{});
    assert.equal(popup.popoverOpen,true); assert.equal(popup.style.getPropertyValue('position'),'fixed');
    assert.equal(popup.style.top,'142px'); assert.equal(control.getAttribute('aria-expanded'),'true');
    api.initializePopups(document); assert.equal(owner.events.get('toggle').length,1);
    document.emit('pointerdown',event(new Node())); assert.equal(owner.open,false); assert.equal(popup.popoverOpen,false);
    api.detachMenu(control,popup); owner.isConnected = false;
});
await check('Circuit selection pointer dismissal honors strength and removes its actual subscription', async () => {
    const selection = await import(new URL('primitives/reference-dropdown.js', sourcePath));
    const root = new Node('div'), outside = new Node(); let calls = 0;
    const reference = {invokeMethodAsync:async name => { assert.equal(name,'RequestDismissAsync'); calls++; }};
    selection.attachPopupDismissal(root,reference); selection.attachPopupDismissal(root,reference);
    root.setAttribute('data-f-popup-strength','strong'); document.emit('pointerdown',event(outside)); await Promise.resolve(); assert.equal(calls,0);
    root.setAttribute('data-f-popup-strength','weak'); document.emit('pointerdown',event(outside)); await Promise.resolve(); assert.equal(calls,1);
    document.emit('pointerdown',event(root)); await Promise.resolve(); assert.equal(calls,1);
    selection.detachPopupDismissal(root); document.emit('pointerdown',event(outside)); await Promise.resolve(); assert.equal(calls,1);
});

await check('Native focus-open notices and service menus preserve keyboard entry without reopening after Escape', async () => {
    const owner=new Node('div'), control=new Node(), popup=new Node('div'), close=new Node();
    owner.setAttribute('data-f-popup','menu');owner.setAttribute('data-f-popup-focus','true');
    popup.setAttribute('data-f-popup-panel','');close.setAttribute('data-f-popup-close','');
    owner.append(control,popup);popup.append(close);document.body.append(owner);api.initializePopups(document);
    control.emit('focus',{});assert.equal(popup.popoverOpen,true);
    document.emit('keydown',event(control,'Escape'));control.emit('focus',{});
    assert.equal(popup.popoverOpen,false);await Promise.resolve();
    owner.setAttribute('data-f-popup-strength','strong');api.initializePopups(document);control.emit('focus',{});
    assert.equal(popup.popoverOpen,true);dispatchClick(close);await Promise.resolve();assert.equal(popup.popoverOpen,false);
    api.detachMenu(control,popup);assert.equal(control.events.get('focus').length,0);
});
const [interactionOriginSource, controlsSource, progressSource] = await Promise.all([
    fs.readFile(new URL('primitives/interaction-origin.js', sourcePath), 'utf8'),
    fs.readFile(new URL('controls.js', sourcePath), 'utf8'),
    fs.readFile(new URL('presentation/progress.js', sourcePath), 'utf8')
]);
const controller = interactionOriginSource.replace(/^export /gm, '')
    + controlsSource.replace(/^import[^\r\n]+[\r\n]+/gm, '').replace(/^export /gm, '');
const progressController = `const progressApi=(()=>{${progressSource.replace(/^export /gm, '')};return {initializePresentationProgress};})();`;
await check('The browser fixture controller binds its DOM-independent exports', () => {
    const exports = new Function(`${controller}${progressController}
        return [rememberInvoker, resolveInvoker, initializePopups, progressApi.initializePresentationProgress];`)();
    assert.ok(exports.every(entry => typeof entry === 'function'));
});

function textLineOffsets(rectangles, controlCenter) {
    const lines = [];
    for (const rect of rectangles) {
        if (rect.right <= rect.left || rect.bottom <= rect.top) continue;
        // A mixed-script line can contain several fragments with different font metrics.
        const line = lines.find(anchor => {
            const overlap = Math.min(anchor.bottom, rect.bottom) - Math.max(anchor.top, rect.top);
            const shorterHeight = Math.min(anchor.bottom - anchor.top, rect.bottom - rect.top);
            return overlap > shorterHeight / 2;
        });
        if (line) {
            line.left = Math.min(line.left, rect.left);
            line.right = Math.max(line.right, rect.right);
        } else {
            lines.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
        }
    }
    return lines.map(line => (line.left + line.right) / 2 - controlCenter);
}

await check('Text offsets center the union of each visual line and still expose a displaced line', () => {
    const fragments = [
        { left: 10, right: 30, top: 0, bottom: 20 },
        { left: 30, right: 70, top: -2, bottom: 22 },
        { left: 22, right: 68, top: 16, bottom: 36 }
    ];
    assert.deepEqual(textLineOffsets(fragments, 40), [0, 5]);
});

let browserChecksSkipped = 0;
const browserPaths = process.argv.includes('--dom-only') ? [] : [process.env.FLOURISH_HEADLESS_BROWSER,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
let browserPath;
for (const candidate of browserPaths) {
    try { if ((await fs.stat(candidate)).isFile()) { browserPath = candidate; break; } }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
}
if (browserPath) {
    const standardControlSize = 44;
    async function expandCss(url) {
        const css = await fs.readFile(url, 'utf8');
        const imports = [...css.matchAll(/@import\s+(?:url\(\s*)?["']([^"']+)["']\s*\)?\s*;/g)];
        let expanded = '', cursor = 0;
        for (const match of imports) {
            expanded += css.slice(cursor, match.index) + await expandCss(new URL(match[1], url));
            cursor = match.index + match[0].length;
        }
        return expanded + css.slice(cursor);
    }
    const frameworkCss = await expandCss(new URL('framework.css', sourcePath));
    const designCss = await expandCss(new URL('../../Flourish.Blazor.Design/wwwroot/design.css', sourcePath));
    const css = frameworkCss + designCss;
    async function browserFixture(markup, measure, { width=1280, height=900, style='' } = {}) {
        // Windows Edge can hand off to another process and close its launcher before
        // --dump-dom writes stdout. Use the same isolated DevTools session as native
        // selection checks so completion follows the page, not the launcher process.
        return browserSessionFixture(markup, async ({evaluate}) => evaluate(`(async()=>{
            ${controller}${progressController}
            const wait=()=>new Promise(resolve=>setTimeout(resolve,50));
            return await (async()=>{${measure}})();
        })()`), {width,height,style});
    }
    // A trusted Runtime gesture opens the real native picker; the select continues to own all input.
    async function browserSessionFixture(markup, verify, { width=1280, height=900, styles=css, style='', emulateViewport=false } = {}) {
        const html = `<!doctype html><html><head><style>${styles}${style}</style></head><body class="f-root f-theme-light">${markup}</body></html>`;
        return withBrowserDocument(browserPath, html, verify, {width,height,emulateViewport});
    }
    await check('Framework-only app launcher paints nine visible dots', async () => {
        const markup = '<button type="button" class="f-app-launcher-trigger" aria-label="Open services">'
            + '<span class="f-app-launcher-icon" aria-hidden="true">' + '<span></span>'.repeat(9) + '</span></button>';
        const dots = await browserSessionFixture(markup, ({evaluate}) => evaluate("Array.from(document.querySelectorAll('.f-app-launcher-icon > span'), dot => {"
            + "const bounds = dot.getBoundingClientRect(), rules = getComputedStyle(dot);"
            + "return { x:bounds.x, y:bounds.y, width:bounds.width, height:bounds.height, stroke:rules.borderTopWidth, "
            + "paint:rules.borderTopStyle, color:rules.borderTopColor, ink:rules.color, radius:rules.borderTopLeftRadius }; })"), { styles:frameworkCss });
        assert.equal(dots.length, 9);
        assert.equal(new Set(dots.map(dot => dot.x)).size, 3);
        assert.equal(new Set(dots.map(dot => dot.y)).size, 3);
        assert.ok(dots.every(dot => dot.width === 4 && dot.height === 4 && dot.stroke === '2px'
            && dot.paint === 'solid' && dot.color === dot.ink && dot.radius === '50%'));
    });
    await check('Compact grid dimensions retain explicit sizing and leave space for body labels and icons', async () => {
        const button = (id, label='Services') => '<button id="' + id
            + '" class="f-button f-uniform-cell f-uniform-grid-button f-uniform-icon-support">'
            + '<span class="f-uniform-cell-icon"><span class="f-icon" aria-hidden="true">●</span></span>'
            + '<span class="f-uniform-cell-copy"><span class="f-uniform-cell-heading"><strong class="f-uniform-cell-title">'
            + label + '</strong></span></span></button>';
        const markup = '<div class="f-uniform-grid f-uniform-grid-rectangle" style="width:420px">' + button('rect') + '</div>'
            + '<div class="f-uniform-grid f-uniform-grid-square">' + button('square') + '</div>'
            + '<div style="width:150px"><div class="f-uniform-grid f-uniform-grid-square">' + button('narrow') + '</div></div>'
            + '<div class="f-uniform-grid f-uniform-grid-square" style="--f-grid-cell-max:180px">' + button('customSquare') + '</div>'
            + '<div class="f-uniform-grid f-uniform-grid-rectangle" style="width:300px;--f-grid-cell-max-height:160px;--f-grid-rectangle-ratio:2/1">' + button('custom') + '</div>'
            + '<div class="f-uniform-grid f-uniform-grid-rectangle f-uniform-grid-fixed-height" style="width:360px;--f-grid-cell-height:110px">' + button('fixed') + '</div>'
            + '<div class="f-uniform-grid f-uniform-grid-rectangle f-uniform-grid-content-height" style="width:170px">' + button('content',
                'Long translated content with line breaks using a narrow but usable action button') + '</div>'
            + button('standalone') + '<div class="f-form-actions">' + button('form') + '</div>';
        const result = await browserSessionFixture(markup, ({evaluate}) => evaluate("Object.fromEntries(Array.from(document.querySelectorAll('button'), tile => {"
            + "const bounds=tile.getBoundingClientRect(), title=tile.querySelector('strong'), icon=tile.querySelector('.f-icon'), tb=title.getBoundingClientRect(), ib=icon.getBoundingClientRect();"
            + "return [tile.id,{width:bounds.width,height:bounds.height, titleSize:getComputedStyle(title).fontSize,"
            + "titleHeight:tb.height,titleBelow:tb.top>=ib.bottom, titleVisible:tb.bottom<=bounds.bottom+1,iconSize:ib.height}];}))"));
        for (const tile of Object.values(result)) {
            assert.equal(tile.titleSize,'14px');
            assert.equal(tile.iconSize,24);
            assert.equal(tile.titleBelow,true);
            assert.equal(tile.titleVisible,true);
        }
        assert.deepEqual([result.rect.width,result.rect.height],[420,147]);
        assert.deepEqual([result.square.width,result.square.height],[196,196]);
        assert.deepEqual([result.narrow.width,result.narrow.height],[150,150]);
        assert.deepEqual([result.customSquare.width,result.customSquare.height],[180,180]);
        assert.deepEqual([result.custom.width,result.custom.height],[300,150]);
        assert.equal(result.fixed.height,110);
        assert.equal(result.standalone.height,77);
        assert.ok(Math.abs(result.form.height - 67.2) < .03);
        assert.ok(result.content.titleHeight > result.rect.titleHeight);
    });
    await check('App grids fit explicit narrow columns and highlight only the icon', async () => {
        const tile = (label, menuItem = false) => '<div class="f-app-uniform-grid-item" role="presentation">'
            + '<a class="f-button f-button-elevated f-app-uniform-grid-button f-app-uniform-grid-icon'
            + (menuItem ? ' f-menu-item f-dropdown-item" role="menuitem" tabindex="-1' : '')
            + '" href="/service/" aria-label="' + label + '"><span class="f-icon" aria-hidden="true">●</span></a>'
            + '<span class="f-app-uniform-grid-label" aria-hidden="true">' + label + '</span></div>';
        const phoneTiles = ['Foundation', 'Liquidity', 'People', 'Reference resources', 'Documentation', 'Reports'];
        const markup = '<div id="phone" class="f-app-uniform-grid" data-f-app-grid-columns="5" style="width:250px;--f-app-grid-columns:5">'
            + phoneTiles.map(label => tile(label)).join('') + '</div>'
            + '<div id="automatic" class="f-app-uniform-grid" style="width:250px">' + phoneTiles.map(label => tile(label)).join('') + '</div>'
            + '<div class="f-menu-panel f-app-launcher-panel" data-f-open><div id="launcher" class="f-app-uniform-grid"'
            + ' data-f-app-grid-columns="3" style="--f-app-grid-columns:3" role="presentation">'
            + phoneTiles.slice(0, 4).map(label => tile(label, true)).join('') + '</div></div>';
        await browserSessionFixture(markup, async ({evaluate, send}) => {
            const layout = await evaluate("(() => {"
                + "const measure = id => { const grid = document.getElementById(id); return { width:grid.clientWidth, scroll:grid.scrollWidth,"
                + "columns:[...grid.children].map(item => item.getBoundingClientRect()).filter(box => box.top === grid.firstElementChild.getBoundingClientRect().top).map(box => box.width), items:Array.from(grid.children, tile=>{"
                + "const box=tile.getBoundingClientRect(), link=tile.firstElementChild, icon=link.getBoundingClientRect(), label=tile.lastElementChild.getBoundingClientRect();"
                + "return { width:box.width, top:box.top, iconWidth:icon.width, iconHeight:icon.height, labelBelow:label.top>icon.bottom,"
                + "labelOutsideLink:!link.contains(tile.lastElementChild), centered:Math.abs(icon.x+icon.width/2-label.x-label.width/2)<1 }; }) }; };"
                + "return { phone:measure('phone'), automatic:measure('automatic'), launcher:measure('launcher') }; })()");
            assert.equal(layout.phone.columns.length, 5);
            assert.equal(layout.automatic.columns.length, 2);
            assert.equal(layout.launcher.columns.length, 3);
            assert.equal(layout.phone.items[0].top, layout.phone.items[4].top);
            assert.ok(layout.phone.items[5].top > layout.phone.items[4].top);
            assert.ok(layout.launcher.items[3].top > layout.launcher.items[2].top);
            for (const grid of Object.values(layout)) {
                assert.equal(grid.scroll, grid.width);
                assert.ok(grid.columns.every(width => Math.abs(width - grid.columns[0]) < .1));
                assert.ok(grid.items.every(tile => tile.iconWidth <= tile.width && tile.labelBelow && tile.labelOutsideLink && tile.centered
                    && Math.abs(tile.iconWidth - tile.iconHeight) < 1));
            }

            const paint = () => evaluate("(async () => { await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));"
                + "const icon=document.querySelector('#launcher .f-app-uniform-grid-button');"
                + "const tileStyle=getComputedStyle(icon.parentElement), iconStyle=getComputedStyle(icon); return {"
                + "tileBackground:tileStyle.backgroundColor, labelColor:getComputedStyle(icon.nextElementSibling).color,"
                + "tileOutline:tileStyle.outlineStyle, iconBackground:iconStyle.backgroundColor, iconOutline:iconStyle.outlineStyle,"
                + "iconColor:iconStyle.color, iconBorder:iconStyle.borderTopWidth, iconShadow:iconStyle.boxShadow }; })()");
            await send('Page.bringToFront');
            await send('Emulation.setFocusEmulationEnabled', {enabled:true});
            await send('DOM.enable');
            await send('CSS.enable');
            const { root } = await send('DOM.getDocument');
            const { nodeId } = await send('DOM.querySelector', { nodeId:root.nodeId, selector:'#launcher .f-app-uniform-grid-button' });
            for (const theme of ['light', 'dark']) {
                await evaluate("document.body.className='f-root f-theme-" + theme + "'");
                // The hosted desktop can place its mouse over the first tile as the page gains focus.
                const outside = await evaluate("(() => {const icon=document.querySelector('#launcher .f-app-uniform-grid-button');"
                    + "return [{x:1,y:1},{x:innerWidth-2,y:innerHeight-2}].find(p=>!icon.contains(document.elementFromPoint(p.x,p.y)));})()");
                assert.ok(outside, 'The fixture needs a point outside the launcher tile.');
                await send('Input.dispatchMouseEvent', {type:'mouseMoved', ...outside});
                await evaluate('document.activeElement?.blur()');
                const plain = await paint();
                assert.equal(plain.iconBackground, 'rgb(255, 255, 255)', theme + ' idle tile after pointer exit');
                assert.equal(plain.iconBorder, '0px');
                assert.equal(plain.iconShadow, 'none');
                assert.equal(plain.labelColor, 'rgb(255, 255, 255)');
                await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses:['hover'] });
                const hover = await paint();
                assert.equal(hover.iconBackground, plain.iconBackground);
                assert.equal(hover.iconColor, plain.iconColor);
                assert.notEqual(hover.iconShadow, 'none');
                assert.equal(hover.tileBackground, plain.tileBackground);
                assert.equal(hover.labelColor, plain.labelColor);
                await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses:['focus-visible'] });
                const focus = await paint();
                assert.equal(focus.tileOutline, 'none');
                assert.equal(focus.iconOutline, 'solid');
                assert.equal(focus.iconBackground, hover.iconBackground);
                assert.equal(focus.labelColor, plain.labelColor);
                await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses:[] });
            }
        });
    });
    await check('Launcher centers glyphs, captions and incomplete rows and uses the expanded service menu heading layout', async () => {
        const names = ['Foundation', 'Business', 'Liquidity', 'People', 'Administração de documentos da organização'];
        const tile = name => `<div class="f-app-uniform-grid-item"><a class="f-button f-button-elevated f-menu-item f-dropdown-item f-app-uniform-grid-button f-app-uniform-grid-icon" href="#" role="menuitem" aria-label="${name}"><span class="f-icon" aria-hidden="true">folder</span></a><span class="f-app-uniform-grid-label" aria-hidden="true">${name}</span></div>`;
        const markup = '<div class="f-menu-panel f-app-launcher-panel" data-f-open><p class="f-app-launcher-tagline">Explore all services</p>'
            + '<div class="f-app-uniform-grid" data-f-app-grid-columns="3" style="--f-app-grid-columns:3">' + names.map(tile).join('') + '</div></div>'
            + '<div class="f-menu-panel service-menu-view service-menu-view-expanded" data-f-open><div class="service-menu-panel-heading">Explore resources</div></div>';
        for (const width of [320, 1280]) {
            // Establish the viewport before loading CSS so both panels are measured in the same layout.
            await browserSessionFixture(markup, async ({evaluate}) => {
                const result = await evaluate(`(() => {
                    const center = rect => rect.x + rect.width / 2;
                    const panel = document.querySelector('.f-app-launcher-panel');
                    const items = [...panel.querySelectorAll('[role=menuitem]')];
                    const boxes = items.map(item => item.getBoundingClientRect());
                    const headingMetrics = heading => {
                        const bounds = heading.getBoundingClientRect(), parent = heading.parentElement.getBoundingClientRect(), style = getComputedStyle(heading);
                        const range = document.createRange(); range.selectNodeContents(heading);
                        return [parent.width, range.getBoundingClientRect().left - parent.left, bounds.top - parent.top,
                            style.fontSize, style.fontWeight, style.color, style.paddingBottom];
                    };
                    return {
                        captions: items.map((item,i) => {
                            const label = item.nextElementSibling, rect = label.getBoundingClientRect();
                            const range = document.createRange(); range.selectNodeContents(label);
                            const lines = [...range.getClientRects()];
                            return {name: item.getAttribute('aria-label'), text: label.textContent, below: rect.top >= boxes[i].bottom,
                                unclipped: lines.length > 0 && lines.every(line => line.right <= rect.right + 1 && line.left >= rect.left - 1 && line.bottom <= rect.bottom + 1),
                                centered: Math.abs(center(rect) - center(boxes[i])) < 1, lines: lines.length};
                        }),
                        glyphOffsets: items.map((item,i) => center(item.firstElementChild.getBoundingClientRect()) - center(boxes[i])),
                        rowOffsets: [[0,2],[3,4]].map(([start,end]) => (boxes[start].left + boxes[end].right)/2 - center(panel.getBoundingClientRect())),
                        rows: boxes.map(box => box.top),
                        header: headingMetrics(panel.firstElementChild),
                        reference: headingMetrics(document.querySelector('.service-menu-panel-heading'))
                    };
                })()`);
                assert.deepEqual(result.captions.map(caption => caption.name), names);
                assert.deepEqual(result.captions.map(caption => caption.text), names);
                assert.ok(result.captions.every(caption => caption.below && caption.unclipped && caption.centered));
                assert.ok(result.captions.at(-1).lines > 1);
                assert.equal(result.header[0], Math.min(448, width - 24));
                assert.deepEqual(result.header, result.reference);
                assert.equal(result.rows[0], result.rows[2]);
                assert.equal(result.rows[3], result.rows[4]);
                assert.ok(result.rows[3] > result.rows[2]);
                for (const offset of [...result.glyphOffsets, ...result.rowOffsets]) assert.ok(Math.abs(offset) < 1, 'Horizontal center offset ' + offset);
            }, { width, height:800, emulateViewport:true });
        }
    });
    const pressKey = async (send, key, windowsVirtualKeyCode) => {
        const event = { key, code:key, windowsVirtualKeyCode };
        await send('Input.dispatchKeyEvent',{ ...event,type:'keyDown', ...(key === 'Enter' ? {text:'\r'} : {}) });
        await send('Input.dispatchKeyEvent',{ ...event,type:'keyUp' });
    };
    await check('Native selector spaces adjacent options and keeps keyboard selection', async () => {
        const markup = '<select class="f-input f-select" id="search-column" aria-label="Search by">'
            + '<option value="" selected>All fields</option><option value="company">Company</option>'
            + '<optgroup label="Internal"><option value="account">Account</option><option value="department">Department</option></optgroup>'
            + '</select>';
        const result = await browserSessionFixture(markup, async ({evaluate, send}) => {
            await evaluate("window.fieldChanges=[]; window.column=document.querySelector('#search-column');"
                + "column.addEventListener('change',()=>fieldChanges.push(column.value)); column.focus(); column.showPicker();", true);
            const nativePicker = await evaluate("(() => {const boxes=Array.from(column.options,option=>option.getBoundingClientRect());"
                + "return {open:column.matches(':open'),"
                + "gaps:[boxes[1].top-boxes[0].bottom,boxes[3].top-boxes[2].bottom],"
                + "margins:Array.from(column.options,option=>getComputedStyle(option).marginBlockStart)};})()");
            await pressKey(send,'ArrowDown',40);
            await pressKey(send,'Enter',13);
            const field = await evaluate("({value:column.value,changes:fieldChanges,open:column.matches(':open')})");
            return {nativePicker,field};
        });
        assert.deepEqual(result.nativePicker, {open:true,gaps:[4,4],margins:['0px','4px','0px','4px']});
        assert.deepEqual(result.field, {value:'company',changes:['company'],open:false});
    });
    await check('Hover selector spaces adjacent options and keeps keyboard focus and selection', async () => {
        // Closing the platform picker may restore focus asynchronously. Run this menu in its own document.
        const markup = '<span class="f-native-select-popup f-native-select-button" data-f-native-select-popup>'
            + '<select class="f-input f-select" id="language" aria-label="Language"><option value="en">English</option>'
            + '<option value="pt">Português</option><option value="zh">中文</option></select>'
            + '<span class="f-native-select-actions"><details class="f-action-menu f-dropdown-surface" data-f-native-menu'
            + ' data-f-popup="menu" data-f-popup-dismiss-action="true" data-f-popup-hover="true">'
            + '<summary class="f-button f-button-quiet">Language</summary><div class="f-menu-panel f-dropdown-panel" data-f-popup-panel role="menu">'
            + '<div data-f-native-select-options></div></div></details></span></span>';
        await browserSessionFixture(markup, async ({evaluate, send}) => {
            await send('Page.bringToFront');
            await send('Emulation.setFocusEmulationEnabled',{enabled:true});
            await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1000,y:700});
            const focused = await evaluate("(async()=>{" + controller + ";initializePopups();"
                + "window.languageChanges=[]; const select=document.querySelector('#language');"
                + "select.addEventListener('change',()=>languageChanges.push(select.value));"
                + "const trigger=document.querySelector('.f-native-select-actions summary');"
                + "trigger.focus();return document.activeElement===trigger;})()");
            assert.equal(focused,true,'Language summary receives focus before keyboard input.');
            await pressKey(send,'ArrowDown',40);
            const hoverPicker = await evaluate("(() => {const picker=document.querySelector('[data-f-native-select-options]');"
                + "const boxes=Array.from(picker.children,option=>option.getBoundingClientRect());"
                + "return {open:picker.parentElement.matches(':popover-open'),gaps:[boxes[1].top-boxes[0].bottom,boxes[2].top-boxes[1].bottom],"
                + "active:document.activeElement.getAttribute('data-f-native-select-value')};})()");
            const focusDetails = hoverPicker.active === 'en' ? '' : await evaluate("(() => {"
                + "const panel=document.querySelector('[data-f-popup-panel]'), item=panel.querySelector('button'), active=document.activeElement;"
                + "const style=getComputedStyle(item), before={ browser:navigator.userAgent, documentFocus:document.hasFocus(),"
                + "active:active.tagName+'.'+active.className, disabled:item.disabled, tabIndex:item.tabIndex, itemVisibility:style.visibility,"
                + "display:style.display, selectorCount:panel.querySelectorAll('button:not([disabled])').length, rects:item.getClientRects().length,"
                + "detailsOpen:panel.closest('details').open,panelVisibility:getComputedStyle(panel).visibility };"
                + "item.focus(); return JSON.stringify({...before, acceptsDirectFocus:document.activeElement===item});})()");
            assert.deepEqual(hoverPicker, {open:true,gaps:[4,4],active:'en'}, focusDetails);
            await pressKey(send,'Home',36);
            await pressKey(send,'ArrowDown',40);
            assert.equal(await evaluate("document.activeElement.getAttribute('data-f-native-select-value')"),'pt');
            await pressKey(send,'Enter',13);
            const language = await evaluate("({value:document.querySelector('#language').value,changes:languageChanges,"
                + "open:document.querySelector('[data-f-popup-panel]').matches(':popover-open')})");
            assert.deepEqual(language, {value:'pt',changes:['pt'],open:false});
        });
    });
    await check('Table search, toolbar, records and footer use sixteen-pixel gaps at wide and narrow widths', async () => {
        const search = '<div class="f-data-search"><div class="f-field"><select class="f-input f-select"><option>Search by</option></select></div>'
            + '<div class="f-field f-data-search-value"><input class="f-input" type="search" aria-label="Search query"></div></div>';
        const markup = '<div class="f-data f-data-fixture">' + search + '<div class="f-data-toolbar"><button type="button">Records</button></div>'
            + '<div class="f-data-scroll"><table class="f-data-table"><tbody><tr><td>Company</td></tr></tbody></table></div>'
            + '<div class="f-data-footer"><button type="button">More</button></div></div>'
            + '<section class="standalone-search">' + search + '</section>';
        const result = await browserSessionFixture(markup, async ({evaluate, send}) => {
            const measure = () => evaluate("(() => {const boxes=Array.from(document.querySelector('.f-data-fixture').children,box=>box.getBoundingClientRect());"
                + "return {gaps:boxes.slice(1).map((box,index)=>box.top-boxes[index].bottom),"
                + "standalone:getComputedStyle(document.querySelector('.standalone-search .f-data-search')).marginBlockEnd};})()");
            const wide = await measure();
            await send('Emulation.setDeviceMetricsOverride',{width:600,height:720,deviceScaleFactor:1,mobile:false});
            const narrow = await measure();
            return {wide,narrow};
        });
        assert.deepEqual(result,{wide:{gaps:[16,16,16],standalone:'36px'},narrow:{gaps:[16,16,16],standalone:'36px'}});
    });
    await check('Light shell paints white content, silver rails and beige secondary navigation and interactions', async () => {
        const markup = '<button id="interaction" class="f-button f-button-secondary" type="button">Details</button>'
            + '<header id="top" class="shell-header">Header</header>'
            + '<div class="navigation-surface"><aside id="primary" class="primary-rail"><a id="selected" class="primary-nav-item is-active" href="/"><span id="selectedIcon" class="primary-nav-symbol">H</span>Home</a></aside>'
            + '<aside id="secondary" class="secondary-rail">Secondary</aside><main id="stage" class="application-stage">'
            + '<header id="heading" class="f-page-heading">Page title</header><div id="page" class="page-root">Main page</div></main>'
            + '<div class="f-primary-preview-slot"><div id="preview" data-f-primary-preview-open>Primary label</div></div></div>'
            + '<div class="f-shell"><div id="applicationSecondary" class="f-secondary-navigation">Secondary navigation</div></div>'
            + '<div id="dropdown" class="f-menu-panel f-dropdown-panel" data-f-open style="top:240px;left:400px">Options</div>';
        const result = await browserSessionFixture(markup, async ({evaluate,send}) => {
            const reducedMotion = {name:'prefers-reduced-motion',value:'reduce'};
            await send('Emulation.setEmulatedMedia',{features:[reducedMotion]});
            const colors = () => evaluate("(async()=>{await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));"
                + "return Object.fromEntries(['interaction','top','primary','selected','selectedIcon','secondary','stage','heading','page','preview','applicationSecondary','dropdown']"
                + ".map(id=>[id,getComputedStyle(document.getElementById(id)).backgroundColor]));})()");
            const light = await colors();
            // Inspect the theme's pseudo-class colors independently of the hosted OS pointer.
            await send('Page.bringToFront');
            await send('Emulation.setFocusEmulationEnabled',{enabled:true});
            await send('DOM.enable');
            await send('CSS.enable');
            const {root} = await send('DOM.getDocument');
            const {nodeId} = await send('DOM.querySelector',{nodeId:root.nodeId,selector:'#interaction'});
            const interactionColor = async (forcedPseudoClasses, expected) => {
                await send('CSS.forcePseudoState',{nodeId,forcedPseudoClasses});
                const color = (await colors()).interaction;
                if (color !== expected) {
                    const details = await evaluate("(() => {const node=document.querySelector('#interaction'),style=getComputedStyle(node);"
                        + "return {browser:navigator.userAgent, focus:document.hasFocus(), hover:node.matches(':hover'),"
                        + "active:node.matches(':active'), enabled:!node.matches(':disabled'),"
                        + "preview:style.getPropertyValue('--f-target-preview'), click:style.getPropertyValue('--f-target-click')};})()");
                    const styles = await send('CSS.getMatchedStylesForNode',{nodeId});
                    const matched = styles.matchedCSSRules.flatMap(({rule,matchingSelectors}) => matchingSelectors
                        .map(index=>rule.selectorList.selectors[index].text)).filter(selector=>selector.includes('.f-button'));
                    console.log('Interaction color details',JSON.stringify({forcedPseudoClasses, color, expected, details, matched}));
                }
                return color;
            };
            const hover = await interactionColor(['hover'],'rgb(245, 241, 234)');
            const press = await interactionColor(['hover','active'],'rgb(211, 203, 192)');
            await send('CSS.forcePseudoState',{nodeId,forcedPseudoClasses:[]});
            await evaluate("document.body.className='f-root f-theme-dark'");
            const dark = await colors();
            await send('Emulation.setEmulatedMedia',{features:[reducedMotion,{name:'prefers-color-scheme',value:'dark'}]});
            await evaluate("document.body.className='f-root f-theme-system'");
            const systemDark = await colors();
            return {light,dark,systemDark,hover,press};
        });
        const white='rgb(255, 255, 255)', silver='rgb(235, 235, 230)', beige='rgb(245, 241, 234)';
        assert.equal(result.light.stage,white);
        assert.equal(result.light.page,white);
        assert.equal(result.light.heading,white);
        assert.equal(result.light.dropdown,white);
        assert.equal(result.light.top,silver);
        assert.equal(result.light.primary,silver);
        assert.equal(result.light.preview,silver);
        assert.equal(result.light.secondary,beige);
        assert.equal(result.light.applicationSecondary,beige);
        assert.equal(result.light.selectedIcon,'rgb(112, 84, 20)');
        assert.equal(result.light.selected,'rgba(0, 0, 0, 0)');
        assert.equal(result.hover,beige);
        assert.equal(result.press,'rgb(211, 203, 192)');
        assert.equal(result.dark.top,'rgb(24, 35, 29)');
        assert.equal(result.dark.secondary,'rgb(49, 72, 59)');
        assert.equal(result.dark.applicationSecondary,'rgb(24, 35, 29)');
        assert.deepEqual(result.systemDark,result.dark);
    });
    await check('Selected navigation keeps its outer surface transparent until hover and uses bold accent labels', async () => {
        const markup = `<div class="navigation-surface">
            <div class="f-primary-preview-slot"><aside id="rail" class="primary-rail"><nav>
                <a id="primary" class="primary-nav-item is-active" href="/account/" aria-current="page">
                    <span class="primary-nav-symbol">A</span><span class="f-primary-preview-copy"><span class="f-primary-preview-label">Account</span></span>
                </a>
            </nav></aside></div>
            <aside class="secondary-rail"><nav>
                <div id="secondary-row" class="f-secondary-row f-split-button">
                    <a id="secondary" class="f-secondary-item f-split-button-primary is-selected" aria-current="page" href="/profile/">
                        <span class="f-icon">P</span><span class="f-split-button-label">Profile</span>
                    </a>
                    <button id="toggle" class="f-secondary-toggle f-split-button-secondary is-selected" type="button">Expand</button>
                </div>
                <div class="f-secondary-row">
                    <a id="leaf" class="f-secondary-item f-third-item is-selected" aria-current="page" href="/profile/details/">
                        <span class="f-icon">D</span><span class="f-navigation-label">Details</span>
                    </a>
                </div>
            </nav></aside>
        </div>`;
        await browserSessionFixture(markup, async ({evaluate, send}) => {
            const transparent = 'rgba(0, 0, 0, 0)';
            await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
            await send('DOM.enable');
            await send('CSS.enable');
            const {root} = await send('DOM.getDocument');
            const hover = async (selector, forcedPseudoClasses) => {
                const {nodeId} = await send('DOM.querySelector',{nodeId:root.nodeId,selector});
                await send('CSS.forcePseudoState',{nodeId,forcedPseudoClasses});
            };
            const styles = id => evaluate(`(async () => {
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                const row=document.getElementById('${id}'), label=row.querySelector('.f-primary-preview-label,.f-navigation-label,.f-split-button-label');
                const icon=row.querySelector('.primary-nav-symbol,.f-icon');
                return {background:getComputedStyle(row).backgroundColor,
                    label:label && getComputedStyle(label).color, weight:label && Number(getComputedStyle(label).fontWeight),
                    icon:icon && getComputedStyle(icon).backgroundColor, radius:icon && getComputedStyle(icon).borderRadius};
            })()`);
            for (const [theme, accent] of [['light','rgb(106, 63, 174)'],['dark','rgb(205, 179, 239)']]) {
                await evaluate(`document.body.className='f-root f-palette-amethyst f-theme-${theme}'`);
                for (const expanded of [false,true]) {
                    await evaluate(`document.getElementById('rail').toggleAttribute('data-f-primary-preview-open',${expanded})`);
                    for (const id of ['primary','secondary','leaf']) {
                        const selected = await styles(id);
                        assert.deepEqual(selected,{background:transparent,label:accent,weight:780,icon:accent,radius:'10px'});
                        const target = id === 'secondary' ? '#secondary-row' : '#' + id;
                        if (id === 'secondary') assert.equal((await styles('toggle')).background,transparent);
                        await hover(target,['hover']);
                        const hovered = await styles(id);
                        assert.notEqual(hovered.background,transparent);
                        assert.equal(hovered.label,accent);
                        if (id === 'secondary') assert.equal((await styles('toggle')).background,hovered.background);
                        await hover(target,[]);
                        assert.equal((await styles(id)).background,transparent);
                    }
                }
            }
        });
    });
    await check('Plain Button text and child content share centered line boxes for native buttons and links', async () => {
        const samples = ['Export XML','Configuração geral','中文搜索字段','Ág 中文输入'];
        const codePoints = new Set(Array.from(samples.join(''),character=>character.codePointAt(0)));
        const fontRoot = new URL('../../Flourish.Blazor.Design/wwwroot/',sourcePath);
        const sourceFonts = await fs.readFile(new URL('fonts.css',fontRoot),'utf8');
        const faces = [...sourceFonts.matchAll(/@font-face\s*\{[^{}]+\}/g)].map(match=>match[0])
            .filter(face=>/font-style: (?:normal|oblique 0deg 10deg);/.test(face) && [...face.matchAll(/U\+([a-f0-9]+)(?:-([a-f0-9]+))?/ig)]
                .some(([,from,to])=>[...codePoints].some(point=>point>=parseInt(from,16) && point<=parseInt(to??from,16))));
        const localFaces = (await Promise.all(faces.map(async face=>{
            const uri = /url\(([^)]+)\)/.exec(face)[1], bytes = await fs.readFile(new URL(uri,fontRoot));
            return face.replace(uri,'data:font/woff2;base64,'+bytes.toString('base64'));
        }))).join('\n');
        const variants = [['button',true],['button',false],['a',true],['a',false]];
        const controls = samples.map((label,index)=>'<div class="button-row" data-sample="'+index+'">'
            + variants.map(([tag,wrapped])=>'<'+tag+' class="f-button f-button-secondary"'
                + (tag==='a'?' href="/"':' type="button"')+'>'+ (wrapped?'<span class="f-button-text">'+label+'</span>':label)+'</'+tag+'>').join('')
            + '</div>').join('');
        const markup = controls
            + '<div class="f-dropdown-panel"><a id="menu" href="/" role="menuitem" class="f-button f-menu-item f-dropdown-item"><span class="f-button-text">Export XML</span></a></div>'
            + '<a id="structured" class="f-button f-button-structured" href="/"><span class="f-button-label"><span class="f-button-text">Export XML</span><span class="f-button-description">Details</span></span></a>'
            + '<a id="brand" class="f-button shell-header-brand" href="/"><span class="shell-header-title"><strong>Long brand title</strong></span></a>'
            + '<button id="sort" class="f-data-sort f-button" type="button">Name</button>';
        const styles = css.replace(/@font-face\s*\{[^{}]+\}/g,'') + localFaces;
        const result = await browserSessionFixture(markup,async ({evaluate})=>{
            const sampleText = JSON.stringify(samples.join(''));
            const loaded = await evaluate("(async()=>{const sample="+sampleText+";"
                + "return (await Promise.all([document.fonts.load('650 14px Google Sans Flex',sample),document.fonts.load('650 14px Noto Sans SC',sample)])).map(faces=>faces.length>0);})()");
            async function measure(size) {
                await evaluate("document.body.style.setProperty('--f-type-body',"+JSON.stringify(size+'px')+")");
                return evaluate("(()=>{" + textLineOffsets.toString() + ";return Array.from(document.querySelectorAll('.button-row'),row=>Array.from(row.children,control=>{"
                    + "const label=control.firstElementChild??control,box=control.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(label);"
                    + "const lines=textLineOffsets(range.getClientRects(),box.x+box.width/2);"
                    + "const style=getComputedStyle(label),labelBox=label.getBoundingClientRect();"
                    + "return {height:box.height,labelHeight:labelBox.height,lines,trim:style.textBoxTrim,alignment:style.textAlign};}));})()");
            }
            const size14=await measure(14), size17=await measure(17);
            const contextual = await evaluate("Object.fromEntries(['menu','structured','brand','sort'].map(id=>{const control=document.getElementById(id),label=control.querySelector('.f-button-text')??control;"
                + "return [id,{alignment:getComputedStyle(label).textAlign,trim:getComputedStyle(label).textBoxTrim}];}))");
            return {loaded,size14,size17,contextual};
        },{styles,style:'.button-row{display:flex;align-items:start;gap:10px}.button-row .f-button{width:85px;}'});
        assert.deepEqual(result.loaded,[true,true]);
        for (const [size, measurements] of [[14, result.size14], [17, result.size17]]) {
            assert.ok(measurements[0][0].lines.length>1,'Wrapping did not exercise the center alignment');
            for (const [sampleIndex, row] of measurements.entries()) {
                const native = row[0];
                for (const [variantIndex, sample] of row.entries()) {
                    assert.equal(sample.alignment,'center');
                    assert.equal(sample.trim,'none');
                    assert.ok(Math.abs(sample.height-native.height)<.05,'Text and ChildContent must reserve the same height');
                    assert.ok(sample.lines.length > 0 && sample.lines.every(offset => Math.abs(offset) < .25),
                        `Each wrapped line must center inside its button or link (${samples[sampleIndex]}, ${size}px, ${variants[variantIndex]}). Offsets: ${sample.lines}`);
                }
            }
        }
        assert.equal(result.contextual.menu.alignment,'left');
        assert.equal(result.contextual.structured.alignment,'start');
        assert.equal(result.contextual.structured.trim,'trim-both');
        assert.equal(result.contextual.brand.alignment,'start');
        assert.equal(result.contextual.sort.alignment,'left');
    });
    function withoutBaseSelect(styles) {
        const pattern = /@supports\s*\(\s*appearance\s*:\s*base-select\s*\)\s*\{/g;
        let output = '', cursor = 0, match;
        while ((match = pattern.exec(styles))) {
            output += styles.slice(cursor, match.index);
            let index = pattern.lastIndex, depth = 1;
            while (index < styles.length && depth) {
                if (styles[index] === '{') depth++;
                else if (styles[index] === '}') depth--;
                index++;
            }
            assert.equal(depth, 0, 'The actual base-select support block is unbalanced.');
            cursor = index; pattern.lastIndex = index;
        }
        return output + styles.slice(cursor);
    }
    const language = `<span><details class="f-action-menu f-dropdown-surface" data-f-native-menu data-f-popup="menu" data-f-popup-dismiss-action="true" data-f-popup-strength="weak">
        <summary class="f-disclosure-button-trigger f-button f-button-quiet f-button-icon" aria-label="Language" aria-controls="popup" aria-haspopup="menu"><span aria-hidden="true">Lang</span></summary>
        <div id="popup" class="f-menu-panel f-dropdown-panel" role="menu" data-f-popup-panel><button type="button" class="f-button f-button-quiet" role="menuitem">Português</button><button type="button" class="f-button f-button-quiet" role="menuitem">English</button><button type="button" class="f-button f-button-quiet" role="menuitem">中文</button></div></details></span>`;
    const nativeLanguage = `<span data-culture-menu><select class="f-input f-select f-select-customized" aria-label="Language" data-culture-picker="true" data-current-culture="pt-BR">
        <button type="button" class="f-select-trigger f-button f-button-quiet f-button-icon"><span class="f-icon" aria-hidden="true" data-icon="language">&#xEA07;</span></button>
        <option value="pt-BR" selected>Português (Brasil)</option><option value="en-US">English (United States)</option><option value="zh-CN">中文（中国）</option></select><span data-culture-save-error hidden role="alert">Unable to save the language.</span></span>`;
    const preferenceActions = `<div class="f-inline-actions" data-alignment="end">${nativeLanguage}
        <form method="post" action="/preferences/theme" data-enhance="false"><input type="hidden" name="theme" value="dark"><button type="submit" class="f-button f-button-quiet f-button-icon" aria-label="Dark theme"><span aria-hidden="true">Theme</span></button></form></div>`;
    const preferences = `<div class="f-page-body f-page-full">${preferenceActions}</div>`;
    function loginBody(fieldCount=2) {
        const fields = Array.from({length:fieldCount}, (_, index) => `<div class="f-field"><label id="field-${index}-label" class="f-field-label" for="field-${index}">${index === 0 ? 'Email' : index === 1 ? 'Senha' : 'Field ' + (index + 1)}<span class="f-required" aria-label="Required">*</span></label><div class="f-field-control"><input id="field-${index}" class="f-input" name="${index === 0 ? 'email' : index === 1 ? 'password' : 'field-' + index}" type="${index === 0 ? 'email' : index === 1 ? 'password' : 'text'}" required autocomplete="${index === 0 ? 'email' : index === 1 ? 'current-password' : 'off'}"></div></div>`).join('');
        return `<article class="f-access-panel" aria-label="Entrar"><header class="f-logo-displayer"><img class="f-logo-displayer-logo" width="96" height="96" alt="Colligere" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"><h1 id="login-title" class="f-logo-displayer-title"><span>Colligere</span><span class="f-logo-displayer-context">Account</span></h1></header>
            <div class="f-form-layout" style="--f-form-columns:1;"><form method="post" action="/auth/login" data-enhance="false"><input type="hidden" name="__RequestVerificationToken" value="fixture"><input type="hidden" name="returnUrl" value="/"><div class="f-access-form-surface"><div class="f-form-layout" style="--f-form-columns:1;">${fields}</div><div class="f-access-form-actions"><div class="f-split-button f-split-button-full-width"><button id="final-submit" type="submit" class="f-split-button-primary" aria-busy="false"><span class="f-split-button-label">Entrar</span></button><details class="f-dropdown-surface f-split-button-menu" data-f-popup="menu" data-f-popup-dismiss-action="true" data-f-popup-strength="weak"><summary class="f-menu-trigger f-split-button-secondary" aria-label="Ações de acesso" aria-controls="login-actions"><span class="f-expansion-indicator" data-expanded="false" aria-hidden="true"></span></summary><div class="f-menu-panel f-dropdown-panel" data-f-popup-panel><div id="login-actions" class="f-split-button-menu-content"><a class="f-button f-button-quiet" href="/forgot-password/">Esqueci minha senha</a><a class="f-button f-button-quiet" href="/signup/">Criar conta</a></div></div></details></div></div></div></form></div></article>`;
    }
    function band(content, id='band') {
        return `<section id="${id}" class="f-presentation-band f-presentation-surface f-presentation-fullheight" data-presentation-band="true" style="--f-band-min-height:0px;" aria-label="${id}"><div class="f-content-container">${content}</div></section>`;
    }
    function fixedSurface(header=preferences, fields=2, content=loginBody(fields)) {
        return `<div class="content-surface" id="surface"><a class="skip-link" href="#content">Skip</a>${header === null ? '' : `<div class="f-content-surface-header">${header}</div>`}<main class="content-stage" id="content" tabindex="-1">${band(content)}</main></div>`;
    }
    function floatingSurface(actions=preferenceActions, fields=2, content=loginBody(fields)) {
        return `<div class="content-surface ${actions === null ? '' : 'f-content-surface-has-floating-actions'}" id="surface"><a class="skip-link" href="#content">Skip</a>${actions === null ? '' : `<div class="f-content-surface-floating-actions">${actions}</div>`}<main class="content-stage" id="content" tabindex="-1">${band(content)}</main></div>`;
    }
    const surfaceMeasurement = `
        const root=document.querySelector('#surface'), main=document.querySelector('#content'), band=document.querySelector('#band'), header=root.querySelector('.f-content-surface-header'), floating=root.querySelector('.f-content-surface-floating-actions'), submit=document.querySelector('#final-submit');
        const measure=()=>({viewport:window.innerHeight,documentHeight:document.scrollingElement.scrollHeight,documentScroll:document.scrollingElement.scrollTop,rootHeight:root.getBoundingClientRect().height,rootScroll:root.scrollTop,headerHeight:header?.getBoundingClientRect().height??0,floatingHeight:floating?.getBoundingClientRect().height??0,floatingTop:floating?.getBoundingClientRect().top??null,floatingRight:floating?root.getBoundingClientRect().right-floating.getBoundingClientRect().right:null,floatingPosition:floating?getComputedStyle(floating).position:null,stageTop:main.getBoundingClientRect().top,stageBottom:main.getBoundingClientRect().bottom,stageHeight:main.clientHeight,stageScrollHeight:main.scrollHeight,stageScroll:main.scrollTop,bandTop:band.getBoundingClientRect().top,bandHeight:band.getBoundingClientRect().height,bandPadding:getComputedStyle(band).paddingTop,logoHeight:root.querySelector(".f-logo-displayer-logo")?.getBoundingClientRect().height??0,titleSize:root.querySelector(".f-logo-displayer-title")?getComputedStyle(root.querySelector(".f-logo-displayer-title")).fontSize:null,submitTop:submit.getBoundingClientRect().top,submitBottom:submit.getBoundingClientRect().bottom});
        await wait();`;
    function fixedViewport(measurements) {
        assert.equal(measurements.rootHeight, measurements.viewport);
        assert.equal(measurements.documentHeight, measurements.viewport);
        assert.equal(measurements.documentScroll, 0);
        assert.equal(measurements.rootScroll, 0);
        assert.equal(measurements.stageHeight, measurements.viewport - measurements.headerHeight);
    }
    function floatingViewport(measurements) {
        fixedViewport(measurements);
        assert.equal(measurements.headerHeight, 0);
        assert.equal(measurements.stageTop, 0);
        assert.equal(measurements.floatingHeight, standardControlSize);
        assert.equal(measurements.floatingPosition, 'absolute');
        assert.equal(measurements.floatingTop, 16);
        assert.equal(measurements.floatingRight, 16);
    }
    await check('Real browser keeps SSR button-menu geometry before and after enhancement without changing row-menu fallback', async () => {
        const measurements = await browserFixture(`<div id="header">${language}</div><div id="row"><details data-f-native-menu class="f-action-menu"><summary class="f-menu-trigger">•••</summary><div class="f-menu-panel" role="menu"><button role="menuitem">Open record</button></div></details></div>`, `
            const header=document.querySelector('#header'), owner=header.querySelector('details'), trigger=owner.querySelector('summary'), panel=document.querySelector('#popup'), row=document.querySelector('#row'), rowTrigger=row.querySelector('summary'), rowPanel=row.querySelector('.f-menu-panel');
            const measure=()=>({headerHeight:header.getBoundingClientRect().height,ownerHeight:owner.getBoundingClientRect().height,triggerBottom:trigger.getBoundingClientRect().bottom,panelTop:panel.getBoundingClientRect().top,panelHeight:panel.getBoundingClientRect().height,panelWidth:panel.getBoundingClientRect().width,viewportWidth:document.documentElement.clientWidth,position:getComputedStyle(panel).position,detailsOpen:owner.open,popoverOpen:panel.matches(':popover-open')});
            const initial=measure(), rowHeight=row.getBoundingClientRect().height, rowWidth=row.querySelector('details').getBoundingClientRect().width;
            rowTrigger.click(); await wait(); const nativeRow={before:rowHeight,after:row.getBoundingClientRect().height,widthBefore:rowWidth,widthAfter:row.querySelector('details').getBoundingClientRect().width,position:getComputedStyle(rowPanel).position}; rowTrigger.click(); await wait();
            trigger.click(); await wait(); const native=measure(); initializePopups(document); await wait(); const enhanced=measure();
            initializePopups(document); await wait(); const rescanned=measure(); document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); await wait(); const closed=measure();
            return {initial,native,nativeRow,enhanced,rescanned,closed};`, { style:'#header{display:flex;justify-content:flex-end;align-items:center;width:800px}' });
        for (const stage of ['native','enhanced','rescanned','closed']) {
            assert.equal(measurements[stage].headerHeight, measurements.initial.headerHeight, stage + ' changed the header height');
            assert.equal(measurements[stage].ownerHeight, measurements.initial.ownerHeight, stage + ' changed the trigger layout');
        }
        assert.equal(measurements.native.position, 'absolute');
        assert.equal(measurements.native.popoverOpen, false);
        assert.equal(measurements.native.panelTop, measurements.native.triggerBottom + 6);
        assert.equal(measurements.nativeRow.position, 'static');
        assert.ok(measurements.nativeRow.after > measurements.nativeRow.before || measurements.nativeRow.widthAfter > measurements.nativeRow.widthBefore, 'The generic row menu lost its unclipped native fallback.');
        for (const stage of ['enhanced','rescanned']) {
            assert.equal(measurements[stage].position, 'fixed');
            assert.equal(measurements[stage].popoverOpen, true);
            assert.equal(measurements[stage].panelTop, measurements[stage].triggerBottom + 6);
            assert.equal(measurements[stage].panelWidth, measurements.enhanced.panelWidth, 'Repeated enhancement changed the content-sized popup width.');
            assert.ok(measurements[stage].panelWidth < measurements[stage].viewportWidth / 2, 'The native percentage minimum stretched the popup to the viewport.');
        }
        assert.equal(measurements.closed.popoverOpen, false);
        assert.equal(measurements.closed.detailsOpen, false);
        assert.equal(measurements.closed.panelHeight, 0);
    });
    for (const [mode, styles] of [['Framework', frameworkCss], ['Design', css], ['Classic fallback', withoutBaseSelect(css)]]) {
        await check('Real browser ' + mode + ' keeps standard icon select input and native selection', async () => {
            const result = await browserSessionFixture(`<div style="width:340px">${nativeLanguage}<button id="after-select" type="button">After select</button></div>`, async ({evaluate,send}) => {
                const initial = await evaluate(`(()=>{const select=document.querySelector('select'), button=select.querySelector('button'); select.focus(); button.focus();
                    const style=getComputedStyle(select), icon=select.querySelector('[data-icon]');
                    window.changes=[];select.addEventListener('change',()=>window.changes.push(select.value));
                    return {width:select.getBoundingClientRect().width,height:select.getBoundingClientRect().height,appearance:style.appearance,
                        display:style.display,visibility:style.visibility,opacity:style.opacity,focusOnSelect:document.activeElement===select,
                        options:[...select.options].map(option=>({text:option.text,value:option.value,selected:option.selected,color:getComputedStyle(option).color})),
                        icon:icon.getAttribute('data-icon'),label:select.getAttribute('aria-label'),value:select.value};})()`);
                if (mode !== 'Classic fallback') {
                    const opened = await evaluate(`(async()=>{const select=document.querySelector('select');select.showPicker();await new Promise(resolve=>setTimeout(resolve,50));
                        const picker=getComputedStyle(select,'::picker(select)');return {open:select.matches(':open'),width:picker.width,maxWidth:picker.maxWidth,
                            color:picker.color,background:picker.backgroundColor,viewport:document.documentElement.clientWidth,
                            options:[...select.options].map(option=>({left:option.getBoundingClientRect().left,top:option.getBoundingClientRect().top,width:option.getBoundingClientRect().width,height:option.getBoundingClientRect().height,color:getComputedStyle(option).color}))};})()`, true);
                    const option=opened.options[1];
                    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:option.left+option.width/2,y:option.top+option.height/2,button:'left',clickCount:1});
                    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:option.left+option.width/2,y:option.top+option.height/2,button:'left',clickCount:1});
                    const selected=await evaluate(`({value:document.querySelector('select').value,changes:window.changes,open:document.querySelector('select').matches(':open')})`);
                    return {initial,opened,selected};
                }
                await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
                await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
                return {initial,selected:await evaluate(`({value:document.querySelector('select').value,changes:window.changes})`)};
            }, { styles });
            assert.equal(result.initial.focusOnSelect,true,'The first native button added a second focus target.');
            assert.equal(result.initial.visibility,'visible');
            assert.equal(result.initial.opacity,'1');
            assert.notEqual(result.initial.display,'none');
            assert.equal(result.initial.label,'Language');
            assert.equal(result.initial.icon,'language');
            assert.equal(result.initial.height, standardControlSize);
            assert.deepEqual(result.initial.options.map(option=>option.value),['pt-BR','en-US','zh-CN']);
            assert.equal(result.initial.options.filter(option=>option.selected).length,1);
            assert.equal(result.initial.value,'pt-BR');
            assert.equal(result.selected.value,'en-US');
            assert.deepEqual(result.selected.changes,['en-US']);
            if (mode !== 'Classic fallback') {
                assert.equal(result.initial.appearance,'base-select');
                assert.equal(result.initial.width, standardControlSize);
                assert.equal(result.opened.open,true);
                assert.ok(Number.parseFloat(result.opened.width)<result.opened.viewport/2,'The native icon picker stretched to the viewport.');
                assert.ok(result.opened.options.every(option=>option.width>0&&option.height>0),'Native options did not enter the browser picker.');
                assert.notEqual(result.opened.color,result.opened.background,'The native picker lost its readable foreground.');
                assert.equal(result.selected.open,false,'A selected native option did not close the weak browser picker.');
            } else {
                assert.equal(result.initial.width,340,'Classic fallback text was clipped to an icon target.');
                assert.notEqual(result.initial.appearance,'base-select');
                assert.ok(result.initial.options.every(option=>option.text.length>0),'Classic fallback discarded option captions.');
            }
        });
    }
    await check('Real browser native Quiet select inherits ShellHeader foreground without recoloring its picker', async () => {
        const markup = `<header class="shell-header" style="--f-chrome:#153A61;--f-chrome-ink:#FFFFFF"><div class="shell-header-start"><a class="shell-header-brand" href="/" aria-label="Home"><span class="shell-header-title"><strong>Fixture</strong></span></a></div><div class="shell-header-actions"><div class="f-topbar-slot"><span style="--f-text:#000000;--f-surface:#FFFFFF;--f-accent-text:#000000">${nativeLanguage}</span></div><div class="f-topbar-slot"><button id="ordinary-quiet" type="button" class="f-button f-button-quiet f-button-icon" aria-label="Sign out"><span class="f-icon" aria-hidden="true">Exit</span></button></div></div></header>`;
        const result = await browserSessionFixture(markup, async ({evaluate}) => {
            const initial = await evaluate(`(()=>{const header=document.querySelector('.shell-header'),select=document.querySelector('select'),trigger=select.querySelector('button'),icon=trigger.querySelector('.f-icon'),ordinary=document.querySelector('#ordinary-quiet');
                return {headerColor:getComputedStyle(header).color,headerBackground:getComputedStyle(header).backgroundColor,ordinaryColor:getComputedStyle(ordinary).color,
                    selectColor:getComputedStyle(select).color,triggerColor:getComputedStyle(trigger).color,iconColor:getComputedStyle(icon).color,appearance:getComputedStyle(select).appearance};})()`);
            const picker = await evaluate(`(async()=>{const select=document.querySelector('select');select.showPicker();await new Promise(resolve=>setTimeout(resolve,50));const style=getComputedStyle(select,'::picker(select)');
                return {open:select.matches(':open'),color:style.color,background:style.backgroundColor,options:[...select.options].map(option=>{const value=getComputedStyle(option);
                    return {selected:option.selected,color:value.color,background:value.backgroundColor,shadow:value.boxShadow,checkmarkDisplay:getComputedStyle(option,'::checkmark').display};})};})()`,true);
            return {initial,picker};
        });
        process.stdout.write('MEASURE chrome native select colors ' + JSON.stringify(result) + '\n');
        assert.equal(result.initial.appearance,'base-select');
        assert.equal(result.initial.ordinaryColor,result.initial.headerColor);
        assert.equal(result.initial.iconColor,result.initial.ordinaryColor,'The native Quiet select icon lost the chrome foreground.');
        assert.equal(result.initial.triggerColor,result.initial.ordinaryColor);
        assert.equal(result.initial.selectColor,result.initial.ordinaryColor);
        assert.equal(result.picker.open,true);
        assert.equal(result.picker.color,'rgb(41, 39, 33)','Header picker restores the root theme text rather than trigger wrapper overrides.');
        assert.equal(result.picker.background,'rgb(255, 255, 255)');
        assert.equal(result.picker.options.filter(option=>option.selected).length,1);
        for (const option of result.picker.options) {
            assert.equal(option.checkmarkDisplay,'none','The selected surface is the sole native selection cue.');
            if (option.selected) {
                assert.equal(option.color,'rgb(255, 255, 255)','Selected options use the common light selection ink.');
                assert.equal(option.background,'rgb(60, 57, 50)','Selected options keep the common dark row surface.');
                assert.match(option.shadow,/\binset\b/,'The selected border must be inset so it cannot change option geometry.');
                assert.ok(option.shadow.includes(option.background),'The selected border uses the common dark row surface.');
            } else {
                assert.equal(option.color,result.picker.color,'Unselected options retain the root-theme foreground.');
                assert.notEqual(option.background,'rgb(60, 57, 50)','Unselected options must not acquire the selected fill.');
                assert.equal(option.shadow,'none','Unselected options must not acquire the selected inset border.');
            }
        }
    });
    await check('Real browser native login picker opens beneath floating preferences and closes without changing the viewport', async () => {
        const result = await browserSessionFixture(floatingSurface(), async ({evaluate,send}) => {
            const initial = await evaluate(`(async()=>{const wait=()=>new Promise(resolve=>setTimeout(resolve,50));${surfaceMeasurement}
                window.measureSurface=measure;window.changes=[];const select=floating.querySelector('select');
                select.addEventListener('change',()=>window.changes.push(select.value));return measure();})()`);
            const opened = await evaluate(`(async()=>{const select=document.querySelector('[data-culture-picker]');select.showPicker();await new Promise(resolve=>setTimeout(resolve,50));
                return {surface:window.measureSurface(),open:select.matches(':open'),triggerBottom:select.getBoundingClientRect().bottom,
                    options:[...select.options].map(option=>({left:option.getBoundingClientRect().left,top:option.getBoundingClientRect().top,width:option.getBoundingClientRect().width,height:option.getBoundingClientRect().height}))};})()`,true);
            await send('Input.dispatchMouseEvent',{type:'mousePressed',x:5,y:5,button:'left',clickCount:1});
            await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:5,y:5,button:'left',clickCount:1});
            const closed = await evaluate(`(async()=>{await new Promise(resolve=>setTimeout(resolve,50));return {surface:window.measureSurface(),open:document.querySelector('[data-culture-picker]').matches(':open'),changes:window.changes};})()`);
            return {initial,opened,closed};
        });
        for (const measurement of [result.initial,result.opened.surface,result.closed.surface]) {
            floatingViewport(measurement);
            assert.equal(measurement.bandTop,0);
            assert.equal(measurement.bandHeight,measurement.viewport);
            assert.equal(measurement.stageScrollHeight,measurement.stageHeight);
        }
        assert.equal(result.opened.open,true,'The login fixture did not open the actual browser picker.');
        assert.equal(result.opened.options.length,3);
        assert.ok(result.opened.options.every(option=>option.width>0&&option.height>0));
        assert.ok(result.opened.options[0].top>=result.opened.triggerBottom,'The native language picker did not open beneath its trigger.');
        assert.equal(result.closed.open,false,'Outside input did not close the weak native language picker.');
        assert.deepEqual(result.closed.changes,[],'Dismissing the native language picker changed its value.');
        process.stdout.write('MEASURE native floating login picker ' + JSON.stringify({surface:result.opened.surface,triggerBottom:result.opened.triggerBottom,options:result.opened.options}) + '\n');
    });
    // Chromium window-size includes platform chrome; calibrate from its measured CSS viewport.
    let viewport768WindowHeight;
    await check('Real browser actual native login selector and floating preferences reserve no header or band space', async () => {
        const measurements = await browserFixture(floatingSurface(), surfaceMeasurement + `
            const initial=measure(), select=floating.querySelector('select'), trigger=select.querySelector(':scope > button');
            select.focus(); await wait(); const focused=measure(); initializePopups(document); await wait(); const enhanced=measure();
            const selector={tag:select.tagName,firstChild:select.firstElementChild.tagName,triggerClass:trigger.className,icon:trigger.querySelector('[data-icon]')?.getAttribute('data-icon'),label:select.getAttribute('aria-label'),options:[...select.options].map(option=>option.value),value:select.value,disabled:select.disabled,legacyMenu:!!floating.querySelector('details, [role="menu"]')};
            select.blur(); window.scrollTo(0,10000); await wait(); return {initial,focused,enhanced,selector,closed:measure()};`);
        for (const stage of ['initial','focused','enhanced','closed']) {
            floatingViewport(measurements[stage]);
            assert.equal(measurements[stage].bandTop, 0);
            assert.equal(measurements[stage].bandHeight, measurements[stage].viewport);
            assert.equal(measurements[stage].stageScrollHeight, measurements[stage].stageHeight);
        }
        assert.equal(measurements.selector.tag, 'SELECT');
        assert.equal(measurements.selector.firstChild, 'BUTTON');
        assert.equal(measurements.selector.triggerClass, 'f-select-trigger f-button f-button-quiet f-button-icon');
        assert.equal(measurements.selector.icon, 'language');
        assert.equal(measurements.selector.label, 'Language');
        assert.deepEqual(measurements.selector.options, ['pt-BR','en-US','zh-CN']);
        assert.equal(measurements.selector.value, 'pt-BR');
        assert.equal(measurements.selector.disabled, false);
        assert.equal(measurements.selector.legacyMenu, false);
        viewport768WindowHeight = 900 + 768 - measurements.initial.viewport;
        process.stdout.write('MEASURE desktop floating login ' + JSON.stringify(measurements.initial) + '\n');
    });
    await check('Real browser actual two-field floating login fits a 768px viewport without shrinking branding', async () => {
        const measurements = await browserFixture(floatingSurface(), surfaceMeasurement + 'return measure();', { height:viewport768WindowHeight });
        floatingViewport(measurements);
        assert.equal(measurements.viewport, 768);
        assert.equal(measurements.bandTop, 0);
        assert.equal(measurements.bandHeight, measurements.viewport);
        assert.equal(measurements.stageScrollHeight, measurements.stageHeight);
        assert.equal(measurements.bandPadding, '16px');
        assert.equal(measurements.logoHeight, 96);
        assert.equal(measurements.titleSize, '80px');
        process.stdout.write('MEASURE exact 768px actual floating login ' + JSON.stringify(measurements) + '\n');
    });
    await check('Real browser ordinary TitleBar still reserves its row for short fixed content at 768px', async () => {
        const measurements = await browserFixture(fixedSurface(preferences, 2, '<p>Short content</p><form method="post"><button id="final-submit" type="submit" class="f-button">Continue</button></form>'), surfaceMeasurement + 'return measure();', { height:viewport768WindowHeight });
        fixedViewport(measurements);
        assert.equal(measurements.viewport, 768);
        assert.equal(measurements.headerHeight, standardControlSize);
        assert.equal(measurements.floatingHeight, 0);
        assert.equal(measurements.bandHeight, measurements.viewport - standardControlSize);
        assert.equal(measurements.stageScrollHeight, measurements.viewport - standardControlSize);
        assert.equal(measurements.bandPadding, '48px');
    });
    for (const [name, header] of [['omitted fragment', null], ['empty fragment', '']]) {
        await check('Real browser fixed login reserves no blank row for ' + name, async () => {
            for (const surface of [fixedSurface, floatingSurface]) {
                const measurements = await browserFixture(surface(header), surfaceMeasurement + 'return measure();');
                fixedViewport(measurements);
                assert.equal(measurements.headerHeight, 0);
                assert.equal(measurements.floatingHeight, 0);
                assert.equal(measurements.stageTop, 0);
                assert.equal(measurements.bandHeight, measurements.viewport);
            }
        });
    }
    for (const [name, fields, height] of [['short viewport', 2, 420], ['long native form', 12, 900]]) {
        await check('Real browser floating login scrolls only its main to the final submit for ' + name, async () => {
            const measurements = await browserFixture(floatingSurface(preferenceActions, fields), surfaceMeasurement + `
                const initial=measure(); window.scrollTo(0,10000); main.scrollTop=main.scrollHeight; await wait(); return {initial,scrolled:measure()};`, { height });
            floatingViewport(measurements.initial); floatingViewport(measurements.scrolled);
            assert.ok(measurements.initial.bandHeight > measurements.initial.stageHeight);
            assert.ok(measurements.scrolled.stageScroll > 0);
            assert.ok(measurements.scrolled.submitTop >= measurements.scrolled.stageTop);
            assert.ok(measurements.scrolled.submitBottom <= measurements.scrolled.stageBottom);
            process.stdout.write('MEASURE ' + name + ' ' + JSON.stringify(measurements.scrolled) + '\n');
        });
    }
    await check('Real browser presentation uses floating tutorial segments without a footer tail row', async () => {
        const markup = `<div class="content-surface f-document-surface" id="surface"><a class="skip-link" href="#content">Skip</a><div class="f-document-surface-header">${preferences}</div><main class="content-stage" id="content" tabindex="-1"><div class="f-page-body f-page-full">${band('<p>First scene</p>', 'first').replace('f-presentation-surface', 'f-presentation-primary')}${band('<p>Second scene</p>', 'second')}</div></main>
            <div class="f-content-surface-footer" data-presentation-footer><footer class="f-presentation-footer"><span class="f-presentation-watermark" aria-hidden="true">Fixture</span><div class="f-content-container f-presentation-footer-content"><div class="f-presentation-footer-identity"><strong>Fixture</strong><span>Copyright</span></div><nav class="f-inline-actions"><a id="footer-price" class="f-button f-button-underline" href="/pricing/">Pricing</a></nav></div></footer></div>
            <nav id="viewport-progress" class="f-presentation-progress" data-content-id="content" aria-label="On this page" hidden><ol class="f-tutorial-segments"></ol></nav></div>`;
        const measurements = await browserFixture(markup, `
            const root=document.querySelector('#surface'),main=document.querySelector('#content'),footer=document.querySelector('footer'),progress=document.querySelector('.f-presentation-progress');
            const before=document.scrollingElement.scrollHeight;
            progressApi.initializePresentationProgress(document); await wait();
            const entries=[...progress.querySelectorAll('a')],links=entries.map(link=>link.getAttribute('href'));
            const bands=[...main.querySelectorAll('[data-presentation-band="true"]')].map(band=>({height:band.getBoundingClientRect().height,padding:getComputedStyle(band).paddingTop,id:band.id}));
            const segmentStyle=element=>{const actual=getComputedStyle(element),bar=getComputedStyle(element,'::after');return {width:actual.width,minHeight:actual.minHeight,barWidth:bar.width,barHeight:bar.height,barRadius:bar.borderRadius,opacity:bar.opacity,shadow:bar.boxShadow};};
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            await Promise.allSettled(progress.getAnimations({subtree:true}).filter(animation=>animation instanceof CSSTransition).map(animation=>animation.finished));
            // Read the reference color after the progress indicator has adopted the active section's color.
            const reference=document.createElement('nav');reference.className='f-tutorial-segments';reference.style.cssText='position:fixed;left:-1000px;top:0';reference.style.color=getComputedStyle(progress).color;
            reference.innerHTML='<button type="button" class="f-tutorial-segment" aria-current="step" aria-label="First"><span class="f-sr-only">First</span></button><button type="button" class="f-tutorial-segment" aria-label="Second"><span class="f-sr-only">Second</span></button>';document.body.append(reference);
            const tutorial={active:segmentStyle(reference.children[0]),inactive:segmentStyle(reference.children[1]),gap:getComputedStyle(reference).gap};
            const presentation={active:segmentStyle(entries[0]),inactive:segmentStyle(entries[1]),gap:getComputedStyle(progress.querySelector('ol')).gap};reference.remove();
            const rect=progress.getBoundingClientRect(),initial={hidden:progress.hidden,position:getComputedStyle(progress).position,center:(rect.left+rect.right)/2,viewportCenter:document.documentElement.clientWidth/2,viewportWidth:window.innerWidth,clientWidth:document.documentElement.clientWidth,bottom:rect.bottom,viewport:window.innerHeight,foreground:getComputedStyle(progress).color,bandForeground:getComputedStyle(document.querySelector('#first')).color,background:getComputedStyle(progress).backgroundColor,border:getComputedStyle(progress).borderTopWidth,hasTitle:!!progress.querySelector('[title], [role="tooltip"], .f-section-label'),labels:entries.map(link=>link.getAttribute('aria-label'))};
            window.scrollTo(0,document.scrollingElement.scrollHeight); window.dispatchEvent(new Event('scroll')); await wait();
            const price=document.querySelector('#footer-price'),priceRect=price.getBoundingClientRect(),hit=document.elementFromPoint(priceRect.left+priceRect.width/2,priceRect.top+priceRect.height/2);let clicks=0;price.addEventListener('click',event=>{event.preventDefault();clicks++;});hit?.click();
            const tail={height:document.scrollingElement.scrollHeight,scroll:window.scrollY,footerBottom:footer.getBoundingClientRect().bottom,footerTop:footer.getBoundingClientRect().top,footerHeight:footer.getBoundingClientRect().height,footerInMain:main.contains(footer),footerBand:footer.hasAttribute('data-presentation-band'),stageOverflow:getComputedStyle(main).overflowY,progressInSurface:progress.closest('.content-surface')===root,hidden:progress.hidden,position:getComputedStyle(progress).position,foreground:getComputedStyle(progress).color,bandForeground:getComputedStyle(document.querySelector('#second')).color,progressBottom:progress.getBoundingClientRect().bottom,current:entries.findIndex(link=>link.getAttribute('aria-current')==='location'),footerHit:hit===price,clicks};
            // A naturally longer footer can occupy the viewport by itself, without manufacturing another band.
            for(let index=0;index<24;index++){const paragraph=document.createElement('p');paragraph.textContent='Footer information '+index;footer.querySelector('.f-presentation-footer-identity').append(paragraph);}
            await wait();window.scrollTo(0,document.scrollingElement.scrollHeight);window.dispatchEvent(new Event('scroll'));await wait();
            const footerOnly={hidden:progress.hidden,position:getComputedStyle(progress).position,height:document.scrollingElement.scrollHeight,scroll:window.scrollY,footerBottom:footer.getBoundingClientRect().bottom,mainBottom:main.getBoundingClientRect().bottom,current:entries.findIndex(link=>link.getAttribute('aria-current')==='location')};
            window.scrollTo(0,document.querySelector('#second').offsetTop);window.dispatchEvent(new Event('scroll'));await wait();entries[1].click();await new Promise(resolve=>setTimeout(resolve,1200));
            const restored={hidden:progress.hidden,position:getComputedStyle(progress).position,current:entries.findIndex(link=>link.getAttribute('aria-current')==='location'),bandTop:document.querySelector('#second').getBoundingClientRect().top,headerBottom:root.querySelector('.f-document-surface-header').getBoundingClientRect().bottom,sameLinks:entries.every((link,index)=>progress.querySelectorAll('a')[index]===link)};
            return {before,after:tail.height,bands,links,tutorial,presentation,initial,tail,footerOnly,restored};`);
        process.stdout.write('MEASURE presentation progress ' + JSON.stringify(measurements) + '\n');
        assert.equal(measurements.bands.length, 2);
        for (const band of measurements.bands) { assert.equal(band.height, measurements.initial.viewport); assert.equal(band.padding, '48px'); }
        assert.deepEqual(measurements.links, ['#first','#second']);
        assert.deepEqual(measurements.presentation, measurements.tutorial);
        assert.equal(measurements.presentation.active.width, '32px');
        assert.equal(measurements.presentation.active.minHeight, '44px');
        assert.equal(measurements.presentation.active.barHeight, '8px');
        assert.equal(measurements.presentation.gap, '8px');
        assert.equal(measurements.initial.hidden, false);
        assert.equal(measurements.initial.position, 'fixed');
        assert.ok(Math.abs(measurements.initial.center-measurements.initial.viewportCenter)<=1);
        assert.ok(measurements.initial.bottom<=measurements.initial.viewport);
        assert.equal(measurements.initial.foreground, measurements.initial.bandForeground);
        assert.equal(measurements.initial.background, 'rgba(0, 0, 0, 0)');
        assert.equal(measurements.initial.border, '0px');
        assert.equal(measurements.initial.hasTitle, false);
        assert.deepEqual(measurements.initial.labels, ['first','second']);
        assert.equal(measurements.before, measurements.after, 'Progress added a document-flow row after the footer');
        const tail=measurements.tail;
        assert.ok(tail.scroll>0); assert.ok(tail.footerHeight>0 && tail.footerHeight<measurements.initial.viewport);
        assert.ok(Math.abs(tail.height-(tail.scroll+tail.footerBottom))<=1, 'The document extends below its natural footer');
        assert.equal(tail.footerInMain, false); assert.equal(tail.footerBand, false); assert.equal(tail.stageOverflow, 'visible');
        assert.equal(tail.progressInSurface, true); assert.equal(tail.hidden, false); assert.equal(tail.position, 'fixed');
        assert.equal(tail.foreground, tail.bandForeground); assert.notEqual(tail.foreground, measurements.initial.foreground);
        assert.ok(tail.progressBottom<=tail.footerTop); assert.equal(tail.current, 1); assert.equal(tail.footerHit, true); assert.equal(tail.clicks, 1);
        assert.equal(measurements.footerOnly.hidden, true); assert.equal(measurements.footerOnly.position, 'fixed');
        assert.ok(measurements.footerOnly.mainBottom<=0); assert.equal(measurements.footerOnly.current, 1);
        assert.ok(Math.abs(measurements.footerOnly.height-(measurements.footerOnly.scroll+measurements.footerOnly.footerBottom))<=1);
        assert.equal(measurements.restored.hidden, false); assert.equal(measurements.restored.position, 'fixed'); assert.equal(measurements.restored.current, 1);
        assert.equal(measurements.restored.sameLinks, true); assert.ok(Math.abs(measurements.restored.bandTop-measurements.restored.headerBottom)<=1);
    });
    await check('Actual StepIndicator CSS keeps 1, 3, 5 and 17 wrapped segments equal at narrow and wide widths', async () => {
        for (const width of [300,997]) {
            const markup = [1,3,5,17].map(count => `<div style="width:${width}px"><ol id="steps-${count}" class="f-step-indicator" aria-label="Process ${count}" style="--f-step-count:${count}">${Array.from({length:count}, (_,index) => `<li class="f-step-indicator-item"${index===count-1?' aria-current="step"':''}>${index===0?'VeryLongUnbrokenLocalizedStepLabel'.repeat(3):'Step '+index}</li>`).join('')}</ol></div>`).join('');
            const result = await browserFixture(markup, `return [1,3,5,17].map(count=>{const list=document.querySelector('#steps-'+count),items=[...list.children],current=items.at(-1),style=getComputedStyle(current);return {count,width:list.getBoundingClientRect().width,scroll:list.scrollWidth,tracks:getComputedStyle(list).gridTemplateColumns.split(' ').length,items:items.map(item=>({width:item.getBoundingClientRect().width,height:item.getBoundingClientRect().height,scroll:item.scrollWidth})),currentColor:style.color,currentBackground:style.backgroundColor,rootAccent:getComputedStyle(document.body).getPropertyValue('--f-accent').trim(),interactive:list.querySelectorAll('button,a,input,[tabindex]').length}});`, {width:1280,height:900});
            process.stdout.write('MEASURE StepIndicator '+width+'px '+JSON.stringify(result)+'\n');
            for (const row of result) {
                assert.ok(Math.abs(row.width-width)<1,'The indicator does not span its available container.');
                assert.equal(row.tracks,row.count);
                assert.ok(row.items.every(item=>Math.abs(item.width-width/row.count)<1),'Long labels changed the equal track widths.');
                assert.ok(row.items.every(item=>item.height===row.items[0].height),'Segments must share a row height.');
                assert.ok(row.scroll<=Math.ceil(row.width),'The indicator introduced horizontal overflow.');
                assert.notEqual(row.currentColor,row.currentBackground,'The active segment lost its readable foreground.');
                assert.equal(row.interactive,0,'Read-only state gained an interactive element.');
            }
        }
    });
    await check('Shared NavigationTree stays vertical in NavigationSurface at wide and narrow widths with one unindented rounded child surface', async () => {
        const markup = `<div class="navigation-surface" style="--f-primary-width:58px;--f-secondary-width:300px"><header>Navigation fixture</header><div class="app-body has-secondary-navigation"><div class="f-primary-preview-slot"><aside class="primary-rail"><nav><a class="primary-nav-item" href="/">Home</a></nav></aside></div><aside class="secondary-rail"><nav aria-label="Pages"><ul class="f-secondary-list f-navigation-tree f-navigation-tree-hierarchical"><li class="f-navigation-node"><div class="f-split-button f-secondary-row"><a class="f-split-button-primary f-secondary-item is-selected" href="/orders/" aria-current="true"><span class="f-navigation-label">Orders</span></a><button class="f-split-button-secondary f-secondary-toggle is-selected" aria-expanded="true" aria-controls="tree-group" aria-label="Collapse Orders"><span class="f-expansion-indicator" data-expanded="true"></span></button></div><ul id="tree-group" class="f-third-navigation"><li class="f-navigation-node"><div class="f-secondary-row"><a id="tree-list" class="f-secondary-item f-third-item" href="/orders/list/"><span class="f-navigation-label">List</span></a></div></li><li class="f-navigation-node"><div class="f-secondary-row"><a id="tree-create" class="f-secondary-item f-third-item is-selected" aria-current="page" href="/orders/create/"><span class="f-navigation-label">Create</span></a></div></li></ul></li><li class="f-navigation-node" id="tree-next"><div class="f-secondary-row"><a class="f-secondary-item" href="/settings/">Settings</a></div></li></ul></nav></aside><main class="application-stage">Content</main></div></div>`;
        for (const width of [1280,600]) {
            const result = await browserFixture(markup, `const list=document.querySelector('.f-navigation-tree'),nav=list.parentElement,group=document.querySelector('#tree-group'),first=document.querySelector('#tree-list'),second=document.querySelector('#tree-create'),next=document.querySelector('#tree-next');const rect=element=>{const r=element.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width}};return {list:rect(list),group:rect(group),first:rect(first),second:rect(second),next:rect(next),listDisplay:getComputedStyle(list).display,navDisplay:getComputedStyle(nav).display,groupBackground:getComputedStyle(group).backgroundColor,groupRadius:getComputedStyle(group).borderRadius,groupPadding:getComputedStyle(group).paddingLeft,shared:first.parentElement.parentElement.parentElement===second.parentElement.parentElement.parentElement,overflowY:getComputedStyle(nav.parentElement).overflowY};`, {width,height:900});
            assert.equal(result.listDisplay,'block');
            assert.ok(Math.abs(result.group.left-result.list.left)<1,'Children gained a separate indented column.');
            assert.ok(Math.abs(result.group.width-result.list.width)<1,'The child group does not fill its existing rail.');
            assert.ok(result.second.top>=result.first.bottom && result.next.top>=result.group.bottom,'The hierarchical list turned into a horizontal strip.');
            assert.equal(result.groupPadding,'0px'); assert.ok(parseFloat(result.groupRadius)>0); assert.notEqual(result.groupBackground,'rgba(0, 0, 0, 0)'); assert.equal(result.shared,true);
            if(width===600){assert.equal(result.navDisplay,'block');assert.equal(result.overflowY,'auto');}
            process.stdout.write('MEASURE NavigationTree '+width+'px '+JSON.stringify(result)+'\n');
        }
    });
} else {
    browserChecksSkipped = 16;
    process.stdout.write(process.argv.includes('--dom-only') ? 'SKIP real-browser SSR geometry: explicitly requested DOM-only verification.\n' : 'SKIP real-browser SSR geometry: no installed Chromium browser found.\n');
}
process.stdout.write(`${checks}/${checks} ActionMenu current-controller DOM checks passed; ${browserChecksSkipped} real-browser checks skipped.\n`);
