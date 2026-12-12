import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { measureBrowserOutput } from "./browser-test-fixture.mjs";
import test from "node:test";

const browser = [
    process.env.FLOURISH_CHROMIUM,
    process.env["ProgramFiles(x86)"] && join(process.env["ProgramFiles(x86)"], "Microsoft/Edge/Application/msedge.exe"),
    process.env.ProgramFiles && join(process.env.ProgramFiles, "Google/Chrome/Application/chrome.exe"),
    "/usr/bin/chromium", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].find(candidate => candidate && existsSync(candidate));
const assets = new URL("../../src/Flourish.Blazor/", import.meta.url);
const style = path => `<link rel="stylesheet" href="${new URL(path, assets).href}">`;
const title = '<header class="f-page-heading"><h1>Page title</h1></header>';
const section = (id, actions = "", content = "") => `<section id="${id}" class="f-section">
    <header class="f-section-heading"><h2>${id}</h2>${actions}</header><p>Content</p>${content}</section>`;
const page = (id, blocks, surface = "application-stage") =>
    `<main class="${surface}"><div id="${id}" class="f-page-body f-page-centered f-page-centered-large">${title}${blocks}</div></main>`;

test("Listed leading avatar keeps its photo picker and help target usable at desktop and phone widths", {
    skip: !browser && "Set FLOURISH_CHROMIUM to a Chromium-based browser"
}, async () => {
    const html = `<!doctype html><meta charset="utf-8">
        ${style("Flourish.Blazor.Framework/wwwroot/framework.css")}
        ${style("Flourish.Blazor.Design/wwwroot/foundation.css")}
        ${style("Flourish.Blazor.Design/wwwroot/uniform-grid.css")}
        <body class="f-root f-theme-light"><main style="max-width:720px">
            <div class="f-uniform-grid f-uniform-grid-listed">
                <div class="f-uniform-cell f-uniform-information f-uniform-listed-cell">
                    <div class="f-uniform-listed-row">
                        <div class="f-uniform-listed-leading">
                            <div class="f-avatar" style="--f-avatar-size:160px">
                                <div class="f-avatar-portrait">
                                    <span class="f-avatar-image"><span class="f-avatar-initials">AM</span></span>
                                    <input class="f-avatar-picker" type="file" aria-label="Change photo">
                                    <span class="f-avatar-help"><button class="f-avatar-help-trigger">?</button></span>
                                </div>
                            </div>
                        </div>
                        <div class="f-uniform-listed-copy">
                            <strong class="f-uniform-information-label">Account name</strong>
                            <div class="f-uniform-information-value">account@example.test</div>
                        </div>
                        <div class="f-uniform-listed-trailing"><button class="f-button f-button-quiet" aria-label="Remove photo">×</button></div>
                    </div>
                </div>
            </div>
        </main>
        <output id="avatar-result"></output>
        <script>
            function measure(doc) {
                const picker = doc.querySelector(".f-avatar-picker");
                const help = doc.querySelector(".f-avatar-help-trigger");
                const rect = node => node.getBoundingClientRect();
                const hit = node => {
                    const box = rect(node);
                    return doc.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === node;
                };
                const name = doc.querySelector(".f-uniform-information-label");
                return {
                    portrait: rect(doc.querySelector(".f-avatar-portrait")).width,
                    pickerWidth: rect(picker).width, pickerHeight: rect(picker).height,
                    pickerHit: hit(picker), helpHit: hit(help),
                    copyGap: rect(name).left - rect(help).right,
                    rowFits: rect(doc.querySelector(".f-uniform-listed-row")).right <= doc.documentElement.clientWidth
                };
            }
            if (window === window.top) {
                const phone = document.createElement("iframe");
                phone.style.cssText = "width:320px;height:300px;border:0";
                phone.onload = () => document.getElementById("avatar-result").textContent =
                    JSON.stringify([measure(document), measure(phone.contentDocument)]);
                phone.src = location.href;
                document.body.append(phone);
            }
        </script>`;
    const [desktop, phone] = await measureBrowserOutput(browser, html, {height:800,outputId:"avatar-result"});
    for (const [layout, diameter] of [[desktop, 160], [phone, 96]]) {
        assert.equal(layout.portrait, diameter);
        assert.equal(layout.pickerWidth, diameter);
        assert.equal(layout.pickerHeight, diameter);
        assert.ok(layout.pickerHit && layout.helpHit && layout.copyGap > 0 && layout.rowFits, JSON.stringify(layout));
    }
});

test("workspace first content shares its page gap across sections, forms and tables at both viewport sizes", {
    skip: !browser && "Set FLOURISH_CHROMIUM to a Chromium-based browser"
}, async () => {
    const toolbar = '<div class="f-heading-actions"><button>Save</button></div>';
    const html = `<!doctype html><meta charset="utf-8">
        ${style("Flourish.Blazor.Framework/wwwroot/framework.css")}
        ${style("Flourish.Blazor.Design/wwwroot/foundation.css")}
        ${page("sections", section("intro") + section("second"))}
        ${page("editing", '<div class="f-floating-notice"></div><form><input type="hidden"><fieldset class="f-form-group"><div class="f-form-layout">' +
            section("first-field", toolbar, section("nested")) + section("next-field") + '</div></fieldset></form>')}
        ${page("records", '<div class="f-data">Table</div>' + section("after-table"))}
        ${page("notices", '<div class="f-notice">Notice</div>' + section("after-notice"))}
        ${page("marketing", section("public-section"), "content-stage")}
        <output id="result"></output>
        <script>
            onload = () => {
                const positions = Object.fromEntries([...document.querySelectorAll("section")].map(section =>
                    [section.id, getComputedStyle(section.querySelector("h2")).position]));
                const measure = (page, selector) => {
                    const node = document.getElementById(page);
                    const first = node.querySelector(selector).getBoundingClientRect();
                    return { inset: first.left - node.getBoundingClientRect().left,
                             gap: first.top - node.querySelector("header").getBoundingClientRect().bottom };
                };
                document.getElementById("result").textContent = JSON.stringify({
                    positions, sections:measure("sections","#intro"), form:measure("editing","form"),
                    table:measure("records",".f-data"), notice:measure("notices",".f-notice"),
                    publicBody:measure("marketing","#public-section"),
                    firstPadding:getComputedStyle(document.getElementById("intro")).paddingTop,
                    tablePadding:getComputedStyle(document.querySelector("#records .f-data")).paddingTop,
                    actionWidth:document.querySelector("#first-field button").getBoundingClientRect().width
                });
            };
        </script>`;
    for (const width of [1280, 500]) {
        const data = await measureBrowserOutput(browser, html, {width,height:800});
        assert.deepEqual(data.positions, {
            intro:"absolute", second:"static", "first-field":"absolute", nested:"static",
            "next-field":"static", "after-table":"static", "after-notice":"static", "public-section":"static"
        });
        for (const block of [data.sections, data.table, data.form, data.notice]) {
            assert.equal(block.gap, width === 1280 ? 84 : 44);
            assert.ok(width === 1280 ? block.inset >= 32 && block.inset <= 40 : block.inset === 20);
        }
        assert.equal(data.firstPadding, "0px");
        assert.equal(data.tablePadding, "0px");
        assert.ok(data.actionWidth > 0);
        assert.ok(data.publicBody.inset < data.sections.inset);
    }
});

test("Listed keeps passive summaries and native buttons stacked, with end actions and a content-height editor", {
    skip: !browser && "Set FLOURISH_CHROMIUM to a Chromium-based browser"
}, async () => {
    const html = `<!doctype html><meta charset="utf-8">
        ${style("Flourish.Blazor.Framework/wwwroot/framework.css")}
        ${style("Flourish.Blazor.Design/wwwroot/foundation.css")}
        ${style("Flourish.Blazor.Design/wwwroot/uniform-grid.css")}
        <style>body { font-family:sans-serif; } form { width:min(320px,100%); padding:8px; box-sizing:border-box; }</style>
        <body class="f-root f-theme-light"><form>
        <div class="f-uniform-grid f-uniform-grid-listed">
            <div id="profile" class="f-uniform-cell f-uniform-information f-uniform-listed-cell">
                <div id="summary" class="f-uniform-listed-row">
                    <span id="leading" class="f-uniform-listed-icon">I</span>
                    <div id="copy" class="f-uniform-listed-copy"><dl class="f-uniform-information-pair">
                        <dt class="f-uniform-information-label">Email address</dt>
                        <dd class="f-uniform-information-value">${"longaccountname".repeat(6)}@example.test</dd>
                    </dl></div>
                    <div class="f-uniform-listed-trailing"><button id="action" type="button" aria-label="Edit">E</button></div>
                </div>
                <template id="editor-template"><div id="drawer" class="f-uniform-listed-editor" data-expanded="true">
                    <div class="f-uniform-listed-editor-content"><label>Email <input value="old@example.test"></label></div>
                </div></template>
            </div>
            <button id="independent" type="button" class="f-button f-uniform-cell f-uniform-grid-button f-uniform-listed-cell">
                <span class="f-button-text"><span class="f-uniform-listed-row"><span class="f-uniform-listed-icon">I</span>
                    <span class="f-uniform-listed-copy">Independent operation</span>
                    <span class="f-uniform-listed-trailing">Open</span>
                </span></span>
            </button>
        </div>
        </form><output id="result"></output>
        <script>
            onload = () => {
                const bounds = id => {
                    const {left,right,top,bottom,width,height} = document.getElementById(id).getBoundingClientRect();
                    return {left,right,top,bottom,width,height};
                };
                const layout = () => Object.fromEntries(["profile","summary","leading","copy","action","drawer","independent"].map(id => [id,bounds(id)]));
                const template = document.getElementById("editor-template");
                template.after(template.content.cloneNode(true));
                const drawer = document.getElementById("drawer");
                const sampleTransition = () => {
                    bounds("drawer");
                    const transitions = drawer.getAnimations();
                    if (!transitions.length) return [];
                    transitions.forEach(transition=>transition.pause());
                    const heights = [0,75,200].map(time => {
                        transitions.forEach(transition=>transition.currentTime=time);
                        return bounds("drawer").height;
                    });
                    transitions.forEach(transition=>transition.finish());
                    return heights;
                };
                const opening = sampleTransition();
                const ltr = layout();
                document.querySelector("form").dir = "rtl";
                const rtl = layout();
                const labelFontSize = getComputedStyle(document.querySelector("dd")).fontSize;
                drawer.inert = true;
                drawer.dataset.expanded = "false";
                const closing = sampleTransition();
                drawer.querySelector("input").focus();
                document.getElementById("result").textContent = JSON.stringify({ltr,rtl,
                    labelFontSize, opening, closing, reduced:matchMedia("(prefers-reduced-motion: reduce)").matches,
                    editorFocused:drawer.contains(document.activeElement), closed:bounds("drawer").height});
            };
        </script>`;
    for (const reduced of [false,true]) {
        const data = await measureBrowserOutput(browser, html, {args:reduced ? ["--force-prefers-reduced-motion"] : []});
        for (const {profile,summary,copy,action,drawer,independent} of [data.ltr,data.rtl]) {
            assert.ok(profile.width > 280 && profile.width === independent.width);
            assert.ok(summary.width >= profile.width - 1 && drawer.top >= summary.bottom && independent.top >= drawer.bottom);
            assert.ok(copy.width > profile.width / 2 && action.width > 0);
        }
        assert.ok(data.ltr.leading.left < data.ltr.copy.left && data.ltr.copy.right <= data.ltr.action.left);
        assert.ok(data.rtl.leading.right > data.rtl.copy.right && data.rtl.copy.left >= data.rtl.action.right);
        assert.equal(data.labelFontSize,"14px");
        assert.equal(data.reduced,reduced);
        assert.equal(data.closed,0);
        assert.equal(data.editorFocused,false);
        if (reduced) {
            assert.deepEqual(data.opening,[]);
            assert.deepEqual(data.closing,[]);
        }
        else {
            const height = data.ltr.drawer.height;
            assert.equal(data.opening[0],0);
            assert.ok(data.opening[1] > 0 && data.opening[1] < height);
            assert.equal(data.opening[2],height);
            assert.equal(data.closing[0],height);
            assert.ok(data.closing[1] > 0 && data.closing[1] < height);
            assert.equal(data.closing[2],0);
        }
    }
});
