const connectedGroups = new WeakSet();

export function initializeDisclosureGroups(scope) {
    for (const group of scope.querySelectorAll('[data-f-disclosure-group]')) {
        const actions = group.querySelector(':scope > .f-disclosure-group-actions');
        if (!actions) continue;
        actions.hidden = false;

        if (connectedGroups.has(group)) continue;
        connectedGroups.add(group);
        group.addEventListener('click', activateBulkAction);
    }
}

function activateBulkAction(event) {
    const group = event.currentTarget;
    const action = event.target.closest?.('[data-f-disclosure-action]');
    if (!action || action.closest('.f-disclosure-group-actions')?.parentElement !== group) return;

    const open = action.dataset.fDisclosureAction === 'expand';
    for (const disclosure of group.querySelectorAll(':scope > .f-disclosure-group-items > .f-disclosure')) {
        disclosure.open = open;
    }
}
