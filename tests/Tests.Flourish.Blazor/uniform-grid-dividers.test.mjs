import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { measureBrowserOutput } from "./browser-test-fixture.mjs";
import test from "node:test";

const root = new URL("../../src/Flourish.Blazor/", import.meta.url);
const framework = new URL("Flourish.Blazor.Framework/wwwroot/", root);
const design = new URL("Flourish.Blazor.Design/wwwroot/", root);
const browser = [
    process.env.FLOURISH_CHROMIUM,
    process.env["ProgramFiles(x86)"] && join(process.env["ProgramFiles(x86)"], "Microsoft/Edge/Application/msedge.exe"),
    process.env.ProgramFiles && join(process.env.ProgramFiles, "Google/Chrome/Application/chrome.exe"),
    "/usr/bin/chromium", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].find(candidate => candidate && existsSync(candidate));

test("UniformGrid and FormActions share the same CSS gap without a divider painter", async () => {
    const [layout, skin, startup] = await Promise.all([
        readFile(new URL("uniform-grid.css", framework), "utf8"),
        readFile(new URL("uniform-grid.css", design), "utf8"),
        readFile(new URL("primitives/input-behaviors.js", framework), "utf8")
    ]);
    assert.match(layout, /\.f-uniform-grid,\.f-form-actions\s*\{[^}]*gap:var\(--f-grid-gap,4px\)/);
    assert.doesNotMatch(layout + skin, /data-f-grid-dividers|--f-grid-divider-/);
    assert.doesNotMatch(startup, /uniform-grid-dividers|initializeGridDividers/);
});

const cell = (tag, content) => `<${tag} class="f-uniform-cell ${tag === "button" ? "f-button f-uniform-grid-button" : "f-uniform-grid-item"}">${content}</${tag}>`;
const listed = (content, trailing = "") => `<div class="f-uniform-cell f-uniform-grid-item f-uniform-listed-cell">
    <div class="f-uniform-listed-row">
        <span class="f-uniform-listed-icon"><span class="f-icon">A</span></span>
        <span class="f-uniform-listed-copy">${content}</span>
        ${trailing}
    </div>
</div>`;
const grid = (shape, content, sizing = "") => `<div id="${shape}" class="f-uniform-grid f-uniform-grid-${shape} f-uniform-grid-variant-elevated ${sizing}"
    style="--f-grid-columns:2;--f-grid-narrow-columns:1;--f-grid-cell-max:112px">${content}</div>`;

test("UniformGrid shapes and FormActions round only the group corners across real gaps at wide and narrow widths", {
    skip: !browser && "Set FLOURISH_CHROMIUM to a Chromium-based browser"
}, async () => {
    const tiles = [cell("div", "First"), cell("button", "Second"), cell("div", "Third"), cell("div", "Fourth")].join("");
    const actions = Array.from({length:6}, () => cell("button", "Action")).join("");
    const columns = "f-uniform-grid-columns f-uniform-grid-narrow-columns";
    const html = `<!doctype html><meta charset="utf-8">
        <link rel="stylesheet" href="${new URL("framework.css",framework)}">
        <link rel="stylesheet" href="${new URL("foundation.css",design)}">
        <link rel="stylesheet" href="${new URL("controls.css",design)}">
        <link rel="stylesheet" href="${new URL("uniform-grid.css",design)}">
        <body class="f-root f-theme-light">
          ${grid("rectangle",tiles,columns)}
          ${grid("square",tiles,columns)}
          ${grid("listed",listed("Short text") + listed("Taller content",
                '<span class="f-uniform-listed-trailing" style="height:100px">Detail</span>'))}
          <div id="actions" class="f-form-actions" style="--f-action-columns:3;--f-action-narrow-columns:2">${actions}</div>
          <output id="result"></output>
          <script>
            onload = () => {
                const bounds = item => {
                    const {left,right,top,bottom,width,height} = item.getBoundingClientRect();
                    return {left,right,top,bottom,width,height,radius:getComputedStyle(item).borderTopLeftRadius};
                };
                const collect = direction => Object.fromEntries(
                    ["rectangle","square","listed","actions"].map(id => {
                        const grid = document.getElementById(id);
                        grid.scrollIntoView({block:"center"});
                        const {left,right,top,bottom,radius} = bounds(grid);
                        const hit = (x,y) => [...grid.children].some(cell => cell.contains(document.elementFromPoint(x,y)));
                        const corners = inset => [[left+inset,top+inset],[right-inset,top+inset],
                            [left+inset,bottom-inset],[right-inset,bottom-inset]].map(([x,y]) => hit(x,y));
                        const cells = [...grid.children].map(bounds);
                        const interior = hit(direction === "rtl" ? cells[1].right-1 : cells[1].left+1, cells[1].top+1);
                        return [id,{cells,radius,interior,outerHits:corners(1),insetHits:corners(17),gap:getComputedStyle(grid).gap,
                            after:getComputedStyle(grid,"::after").content}];
                    }));
                const ltr = collect("ltr");
                document.body.dir = "rtl";
                const rtl = collect("rtl");
                const icon = document.querySelector(".f-uniform-listed-icon").getBoundingClientRect().width;
                const glyph = document.querySelector(".f-uniform-listed-icon .f-icon").getBoundingClientRect().width;
                document.getElementById("result").textContent = JSON.stringify({ltr,rtl,icon,glyph,viewport:innerWidth});
            };
          </script>
        </body>`;
    for (const width of [1000,500]) {
        const data = await measureBrowserOutput(browser, html, {width,height:800});
        assert.equal(data.icon,26);
        assert.equal(data.glyph,26);
        for (const groups of [data.ltr,data.rtl]) {
            for (const group of Object.values(groups)) {
                assert.equal(group.gap,"4px");
                assert.equal(group.after,"none");
                assert.ok(Number.parseFloat(group.radius) > 0);
                assert.ok(group.cells.every(cell => cell.radius === "0px"));
                assert.equal(group.interior,true,"Adjacent cells must paint all the way to the square inside corners.");
                assert.deepEqual(group.outerHits,[false,false,false,false]);
                assert.deepEqual(group.insetHits,[true,true,true,true]);
            }
            const closeToGap = difference => assert.ok(Math.abs(difference - 4) < 0.05, `Expected 4px gap, got ${difference}`);
            const horizontalGap = (first,second) => Math.max(first.left,second.left) - Math.min(first.right,second.right);
            const verticalGap = (first,second) => second.top - first.bottom;
            for (const shape of ["rectangle","square"]) {
                const [first,second,third] = groups[shape].cells;
                closeToGap(data.viewport > 760 ? horizontalGap(first,second) : verticalGap(first,second));
                closeToGap(verticalGap(second,third));
            }
            const [normal,tall] = groups.listed.cells;
            assert.equal(normal.height,72);
            assert.ok(tall.height >= 124);
            closeToGap(verticalGap(normal,tall));
            const [first,second,third] = groups.actions.cells;
            closeToGap(horizontalGap(first,second));
            if (data.viewport <= 760) closeToGap(verticalGap(first,third));
        }
    }
});
