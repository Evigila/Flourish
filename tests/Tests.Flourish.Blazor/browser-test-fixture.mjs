import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function waitForBrowserEndpoint(activePortPath, launchError, {
    readFile = fs.readFile, now = Date.now,
    pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
} = {}) {
    const deadline = now() + 10000;
    while (now() < deadline) {
        const error = launchError();
        if (error) throw error;
        try {
            const [port, route] = (await readFile(activePortPath, 'utf8')).trim().split(/\r?\n/);
            if (port && route) return `ws://127.0.0.1:${port}${route}`;
        } catch (error) {
            // Edge briefly locks this file while publishing its isolated endpoint on Windows.
            // Other filesystem errors remain failures, and the original deadline is unchanged.
            if (error.code !== 'ENOENT' && error.code !== 'EBUSY') throw error;
        }
        await pause(50);
    }
    assert.fail('The installed browser did not expose its isolated test session within 10000ms.');
}
export async function withBrowserDocument(browserPath, html, verify, { width=1280, height=900, args=[], emulateViewport=false } = {}) {
    const fixtureRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'flourish-browser-test-'));
    const profile = path.join(fixtureRoot, 'profile');
    let child, socket;
    const pending = new Map();
    try {
        const fixturePath = path.join(fixtureRoot, 'fixture.html');
        // A file URL has no HTTP charset. Mark the fixture as UTF-8 before any inlined styles.
        await fs.writeFile(fixturePath, '\uFEFF' + html, 'utf8');
        let launchError;
        child = spawn(browserPath, ['--headless', '--disable-gpu', '--no-sandbox', '--no-first-run', '--no-default-browser-check',
            '--disable-extensions', '--disable-background-mode', '--allow-file-access-from-files', '--remote-debugging-port=0', ...args, `--window-size=${width},${height}`, '--user-data-dir=' + profile, 'about:blank'],
            { stdio:'ignore', windowsHide:true });
        child.on('error', error => { launchError = error; });
        const endpoint = await waitForBrowserEndpoint(path.join(profile, 'DevToolsActivePort'), () => launchError);
        socket = new WebSocket(endpoint);
        await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('Browser test browser connection timed out.')), 5000);
            socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once:true });
            socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Native-select browser connection failed.')); }, { once:true });
        });
        let nextId = 0;
        socket.addEventListener('message', event => {
            const message = JSON.parse(event.data);
            const request = pending.get(message.id);
            if (!request) return;
            pending.delete(message.id); clearTimeout(request.timer);
            if (message.error) request.reject(new Error(message.error.message));
            else request.resolve(message.result);
        });
        const command = (method, params={}, sessionId) => new Promise((resolve, reject) => {
            const id = ++nextId;
            const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out.`)); }, 5000);
            pending.set(id, { resolve, reject, timer });
            socket.send(JSON.stringify({ id, method, params, ...(sessionId ? {sessionId} : {}) }));
        });
        const { targetId } = await command('Target.createTarget', { url:'about:blank' });
        const { sessionId } = await command('Target.attachToTarget', { targetId, flatten:true });
        const send = (method, params={}) => command(method, params, sessionId);
        const evaluate = async (expression, userGesture=false) => {
            const result = await send('Runtime.evaluate', { expression, awaitPromise:true, returnByValue:true, userGesture });
            assert.equal(result.exceptionDetails, undefined, result.exceptionDetails?.text);
            return result.result.value;
        };
        if (emulateViewport) {
            await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor:1, mobile:false });
        }
        await send('Page.navigate', {url:pathToFileURL(fixturePath).href});
        const readyDeadline = Date.now() + 5000;
        while (await evaluate(`document.readyState === 'complete' && location.href === ${JSON.stringify(pathToFileURL(fixturePath).href)}`) !== true) {
            assert.ok(Date.now() < readyDeadline, 'Browser fixture did not finish loading.');
            await new Promise(resolve => setTimeout(resolve, 25));
        }
        assert.equal(await evaluate('document.characterSet'), 'UTF-8');
        if (emulateViewport) {
            assert.deepEqual(await evaluate('({width:innerWidth,height:innerHeight})'), { width, height });
        }
        return await verify({ evaluate, send });
    } finally {
        if (socket?.readyState === WebSocket.OPEN) {
            // Wait for the DevTools server, which may outlive the Edge launcher.
            const disconnected = eventOrTimeout(socket, 'close', 3000);
            socket.send(JSON.stringify({ id:2147483647, method:'Browser.close' }));
            await disconnected;
            if (socket.readyState !== WebSocket.CLOSED) socket.close();
        }
        for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error('Browser test fixture was released.')); }
        if (child && child.exitCode === null && child.signalCode === null && child.pid) {
            await eventOrTimeout(child, 'exit', 1000);
            if (child.exitCode === null && child.signalCode === null) {
                const exited = eventOrTimeout(child, 'exit', 1000);
                child.kill();
                await exited;
            }
        }
        assert.equal(path.dirname(path.resolve(fixtureRoot)), path.resolve(os.tmpdir()));
        assert.match(path.basename(fixtureRoot), /^flourish-browser-test-/);
        // The browser can close before Windows releases its temporary profile handles.
        for (let attempt = 0; ; attempt++) {
            try { await fs.rm(fixtureRoot, { recursive:true, force:true }); break; }
            catch (error) {
                if (error.code !== 'EBUSY' && error.code !== 'ENOTEMPTY' && error.code !== 'EPERM') throw error;
                if (attempt === 20) {
                    if (process.platform !== 'win32') throw error;
                    process.emitWarning(`Windows retained a closed browser test profile: ${fixtureRoot}`);
                    break;
                }
                await new Promise(resolve => setTimeout(resolve, 250));
            }
        }
    }
}

function eventOrTimeout(target, event, milliseconds) {
    return new Promise(resolve => {
        const subscribed = typeof target.addEventListener === 'function';
        const done = () => {
            clearTimeout(timeout);
            if (subscribed) target.removeEventListener(event, done);
            else target.off(event, done);
            resolve();
        };
        const timeout = setTimeout(done, milliseconds);
        if (subscribed) target.addEventListener(event, done, { once:true });
        else target.once(event, done);
    });
}

export async function measureBrowserOutput(browserPath, html, { outputId='result', ...options } = {}) {
    return withBrowserDocument(browserPath, html, async ({evaluate}) => {
        const deadline = Date.now() + 5000;
        for (;;) {
            const output = await evaluate(`document.getElementById(${JSON.stringify(outputId)})?.textContent`);
            if (output) return JSON.parse(output);
            assert.ok(Date.now() < deadline, `The browser fixture did not write #${outputId}.`);
            await new Promise(resolve => setTimeout(resolve, 25));
        }
    }, options);
}
