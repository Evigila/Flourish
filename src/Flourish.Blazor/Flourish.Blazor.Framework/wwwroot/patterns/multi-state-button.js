const documents = new WeakMap();
const stateAttribute = 'data-f-multi-state';
const motionAttribute = 'data-f-multi-state-animating';
const focusAttribute = 'data-f-multi-state-focus';
const availableButton = '.f-button:is(button:not(:disabled), a[href]):not([aria-disabled=true]):not([tabindex="-1"])';

export function attachMultiStateButton(root) {
    if (!root?.isConnected) return;
    const document = root.ownerDocument;
    const view = document.defaultView;
    let lifetime = documents.get(document);
    if (lifetime?.controls.has(root)) return;

    if (!lifetime) {
        const controls = new Map();
        const removal = new view.MutationObserver(() => {
            for (const element of controls.keys())
                if (!element.isConnected) detachMultiStateButton(element);
        });
        removal.observe(document.documentElement, { childList: true, subtree: true });
        lifetime = { controls, removal };
        documents.set(document, lifetime);
    }

    const motionPreference = view.matchMedia?.('(prefers-reduced-motion: reduce)');
    const measure = () => root.getBoundingClientRect().width;
    let width = measure();
    let stage = root.getAttribute(stateAttribute);
    let focused = root.contains(document.activeElement) ? document.activeElement : null;
    let motion = null;

    function clearMotion() {
        if (!motion) return;
        const { animation, content } = motion;
        motion = null;
        animation.onfinish = null;
        animation.cancel();
        root.removeAttribute(motionAttribute);
        content.style.removeProperty('inline-size');
    }

    function resize() {
        if (!motion) width = measure();
    }

    function synchronize() {
        const nextStage = root.getAttribute(stateAttribute);
        if (stage === nextStage) return;
        stage = nextStage;

        // An interrupted action starts from the frame actually visible at the time of the new render.
        const from = motion ? measure() : width;
        clearMotion();
        const to = width = measure();
        const content = root.firstElementChild;
        if (content && from > 0 && to > 0 && Math.abs(from - to) >= .5 && root.animate && !motionPreference?.matches) {
            content.style.inlineSize = `${to}px`;
            root.setAttribute(motionAttribute, '');
            const animation = root.animate([{ inlineSize: `${from}px` }, { inlineSize: `${to}px` }],
                { duration: 180, easing: 'ease-out' });
            motion = { animation, content };
            animation.onfinish = () => { clearMotion(); resize(); };
        }

        const active = document.activeElement;
        // Changing a stage may remove the browser's focused element. Do not steal focus from other controls.
        if (active !== root && !(focused && !focused.isConnected && (active === document.body || active === document.documentElement)))
            return;
        const actions = Array.from(content?.children ?? []).filter(element => element.matches(availableButton));
        const next = actions.find(action => action.hasAttribute(focusAttribute)) ?? actions[0] ?? root;
        next.focus({ preventScroll: true });
    }

    const observeState = new view.MutationObserver(synchronize);
    observeState.observe(root, { attributes: true, attributeFilter: [stateAttribute] });
    const observeSize = typeof view.ResizeObserver === 'function' ? new view.ResizeObserver(resize) : null;
    observeSize?.observe(root);
    const onMotionChange = () => { if (motionPreference.matches) { clearMotion(); resize(); } };
    motionPreference?.addEventListener?.('change', onMotionChange);
    const onFocusIn = event => { focused = event.target; };
    const onFocusOut = event => {
        // A normal blur clears ownership, while a detached stage transfers it.
        const previous = event.target;
        queueMicrotask(() => {
            if (focused === previous && previous.isConnected && !root.contains(document.activeElement)) focused = null;
        });
    };
    root.addEventListener('focusin', onFocusIn);
    root.addEventListener('focusout', onFocusOut);

    lifetime.controls.set(root, () => {
        clearMotion();
        observeState.disconnect();
        observeSize?.disconnect();
        motionPreference?.removeEventListener?.('change', onMotionChange);
        root.removeEventListener('focusin', onFocusIn);
        root.removeEventListener('focusout', onFocusOut);
    });
}

export function detachMultiStateButton(root) {
    const document = root?.ownerDocument;
    if (!document) return;
    const lifetime = documents.get(document);
    const release = lifetime?.controls.get(root);
    if (!release) return;
    lifetime.controls.delete(root);
    release();
    if (lifetime.controls.size === 0) {
        lifetime.removal.disconnect();
        documents.delete(document);
    }
}
