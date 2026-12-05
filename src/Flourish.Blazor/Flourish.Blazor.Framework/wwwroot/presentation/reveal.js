const scopeSelector = '.f-presentation-reveal';
const cardSelector = '.f-presentation-card';
const targetSelector = [
    '.f-presentation-band > .f-content-container > *',
    '.f-presentation-hero-content > *',
    '.f-presentation-hero-side',
    cardSelector,
    '[data-f-reveal]'
].join(',');
const scopes = new Map();
const pendingAttribute = 'data-f-reveal-pending';
const entryDelay = 350;
const entryDuration = 700;
const edgeDwell = 1500;

export function initializePresentationReveals(document) {
    for (const [scope, reveal] of scopes) {
        if (scope.isConnected && scope.matches(scopeSelector)) continue;
        reveal.dispose();
        scopes.delete(scope);
    }

    for (const scope of document.querySelectorAll(scopeSelector)) {
        let reveal = scopes.get(scope);
        if (!reveal) {
            reveal = attach(scope);
            if (!reveal) continue;
            scopes.set(scope, reveal);
        }
        reveal.update();
    }
}

function findTargets(scope) {
    const candidates = [...scope.querySelectorAll(targetSelector)].filter(target => {
        const card = target.closest(cardSelector);
        return target.closest(scopeSelector) === scope && (!card || card === target);
    });
    const containers = new Set();
    for (const target of candidates) {
        for (let parent = target.parentElement; parent !== scope; parent = parent.parentElement)
            containers.add(parent);
    }
    return candidates.filter(target => !containers.has(target));
}

function attach(scope) {
    const view = scope.ownerDocument.defaultView;
    if (!view?.IntersectionObserver || typeof view.matchMedia !== 'function') return null;

    const motion = view.matchMedia('(prefers-reduced-motion: reduce)');
    if (typeof motion.addEventListener !== 'function') return null;
    const targets = new Map();
    const visibility = new view.IntersectionObserver(onVisibility);
    let trigger, rootMargin;

    function updateTriggerZone() {
        // Observer percentages resolve against width, including for the vertical margins.
        const vertical = Math.round(view.innerHeight * .19);
        const horizontal = Math.round(view.innerWidth * .06);
        const nextMargin = `-${vertical}px -${horizontal}px`;
        if (nextMargin === rootMargin) return;
        trigger?.disconnect();
        trigger?.takeRecords();
        rootMargin = nextMargin;
        const observer = new view.IntersectionObserver(entries => {
            if (trigger === observer) onTrigger(entries);
        }, { rootMargin });
        trigger = observer;
        for (const target of targets.keys()) trigger.observe(target);
    }

    function onVisibility(entries) {
        for (const { target, isIntersecting } of entries) {
            const state = targets.get(target);
            if (!state) continue;
            const firstObservation = state.visible === null;
            state.visible = isIntersecting;
            if (!isIntersecting) {
                state.inTrigger = false;
                restore(target, state);
                target.setAttribute(pendingAttribute, '');
            } else if (firstObservation || target.matches(':focus-within')) {
                restore(target, state);
            } else if (state.inTrigger) {
                schedule(target, state);
            } else if (target.hasAttribute(pendingAttribute) && state.fallback === null) {
                // A partially clipped card or an anchor near the edge may never reach the trigger zone.
                state.fallback = view.setTimeout(() => restore(target, state), edgeDwell);
            }
        }
    }

    function onTrigger(entries) {
        for (const { target, isIntersecting } of entries) {
            const state = targets.get(target);
            if (!state) continue;
            state.inTrigger = isIntersecting;
            if (!state.visible) continue;
            if (isIntersecting) schedule(target, state);
            // A fast pass can leave the trigger zone before the delay, while still partly visible.
            else if (state.timer !== null) restore(target, state);
        }
    }

    function schedule(target, state) {
        if (state.timer !== null || !target.hasAttribute(pendingAttribute)) return;
        if (target.matches(':focus-within')) {
            restore(target, state);
            return;
        }
        if (state.fallback !== null) view.clearTimeout(state.fallback);
        state.fallback = null;
        state.timer = view.setTimeout(() => {
            state.timer = null;
            if (!state.visible || !state.inTrigger || motion.matches || !scope.contains(target)) return;
            target.removeAttribute(pendingAttribute);
            if (target.matches(':focus-within')) return;

            const animation = target.animate([
                { opacity: 0, translate: '0 18px' },
                { opacity: 1, translate: 'none' }
            ], { duration: entryDuration, easing: 'cubic-bezier(.2,.75,.25,1)' });
            state.animation = animation;
            const discard = () => {
                if (state.animation === animation) state.animation = null;
            };
            animation.finished.then(discard, discard);
        }, entryDelay);
    }

    function restore(target, state) {
        if (state.timer !== null) view.clearTimeout(state.timer);
        if (state.fallback !== null) view.clearTimeout(state.fallback);
        state.timer = null;
        state.fallback = null;
        state.animation?.cancel();
        state.animation = null;
        target.removeAttribute(pendingAttribute);
    }

    function update() {
        if (motion.matches) return;
        const candidates = new Set(findTargets(scope));
        for (const [target, state] of targets) {
            if (candidates.has(target)) continue;
            visibility.unobserve(target);
            trigger.unobserve(target);
            restore(target, state);
            targets.delete(target);
        }
        for (const target of candidates) {
            if (targets.has(target) || typeof target.animate !== 'function') continue;
            targets.set(target, { visible: null, inTrigger: false, timer: null, fallback: null, animation: null });
            visibility.observe(target);
            trigger.observe(target);
        }
    }

    function stopMotion() {
        visibility.disconnect();
        visibility.takeRecords();
        trigger.disconnect();
        trigger.takeRecords();
        for (const [target, state] of targets) restore(target, state);
        targets.clear();
    }

    function onMotionChange() {
        if (motion.matches) stopMotion();
        else update();
    }

    function onFocus(event) {
        for (const [target, state] of targets) {
            if (target.contains(event.target) && state.visible !== false) restore(target, state);
        }
    }

    updateTriggerZone();
    view.addEventListener('resize', updateTriggerZone);
    motion.addEventListener('change', onMotionChange);
    scope.addEventListener('focusin', onFocus);
    return {
        update,
        dispose() {
            stopMotion();
            view.removeEventListener('resize', updateTriggerZone);
            motion.removeEventListener('change', onMotionChange);
            scope.removeEventListener('focusin', onFocus);
        }
    };
}
