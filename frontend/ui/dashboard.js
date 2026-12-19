(() => {
    // Retain the table structure and expose each column heading on compact rows.
    document.querySelectorAll('table').forEach(table => {
        table.parentElement.classList.add('table-space');
        const labelCells = () => {
            const headings = [...table.querySelectorAll('thead th')].map(cell => cell.textContent.trim());
            table.querySelectorAll('tbody tr').forEach(row => {
                [...row.cells].forEach((cell, i) => {
                    if (cell.colSpan === 1 && headings[i]) cell.dataset.heading = headings[i];
                });
            });
        };
        labelCells();
        new MutationObserver(labelCells).observe(table, {childList: true, subtree: true});
    });

    const menu = document.querySelector('#workspace-menu');
    const actions = document.querySelector('#workspace-actions');
    const compact = matchMedia('(max-width: 959px)');
    function setExpanded(expanded) {
        menu.setAttribute('aria-expanded', expanded);
        actions.inert = compact.matches && !expanded;
    }
    menu.onclick = () => setExpanded(menu.getAttribute('aria-expanded') !== 'true');
    compact.addEventListener('change', () => setExpanded(false));
    setExpanded(false);
    const shortcut = document.querySelector('.bottom-bar a[href="#content"]');
    shortcut?.addEventListener('click', event => {
        event.preventDefault();
        setExpanded(true);
        menu.focus({preventScroll:true});
        menu.scrollIntoView({block:'start'});
    });
    actions.addEventListener('click', event => {
        if (!compact.matches || !event.target.closest('[id^="btnTab"], [onclick^="switchNavTab"]')) return;
        setExpanded(false);
        document.querySelector('#workspace').focus({preventScroll:true});
        menu.scrollIntoView({block:'start'});
    });
    actions.addEventListener('keydown', event => {
        if (event.key === 'Escape' && compact.matches) {
            setExpanded(false);
            menu.focus();
        }
    });
    document.querySelectorAll('.otp-digit-input').forEach((field, i) => field.setAttribute('aria-label', 'Digit ' + (i + 1)));
    document.querySelectorAll('input,textarea,select').forEach(field => {
        if (field.labels?.length || field.hasAttribute('aria-label') || field.type === 'hidden') return;
        const label = field.previousElementSibling;
        if (label?.tagName === 'LABEL' && field.id) label.htmlFor = field.id;
        else if (field.placeholder) field.setAttribute('aria-label', field.placeholder);
        else if (field.tagName === 'SELECT') field.setAttribute('aria-label', field.options[0]?.text || field.id);
    });
})();

(() => {
    const sheets = '.modal,.tracking-modal-card,.worker-modal-box,.admin-modal-box';
    const hosts = '.modal,#tracking-modal-overlay,.worker-modal-backdrop,.admin-modal-backdrop';
    const open = new Map();
    const swipeOffsets = new WeakMap();
    let trigger, trackingSource;
    const mobile = matchMedia('(max-width: 699px)');
    const closeControl = sheet => sheet.querySelector('.close-btn,.modal-close-btn,[onclick^="closeProof"],[onclick^="closeComplaint"],[onclick^="closeAddWorker"]');

    function addGrip(sheet) {
        if (sheet.querySelector('.sheet-grip') || !closeControl(sheet)) return;
        const grip = document.createElement('div');
        grip.className = 'sheet-grip';
        grip.setAttribute('aria-hidden', 'true');
        sheet.prepend(grip);
        grip.onpointerdown = event => {
            if (!event.isPrimary || event.button !== 0) return;
            const start = event.clientY;
            const threshold = Math.min(110, sheet.offsetHeight / 5);
            const current = portalMotion.interrupt(sheet);
            const offset = parseFloat(current?.translate?.split(' ')[1]) || 0;
            if (offset) sheet.style.translate = '0 ' + offset + 'px';
            let distance = offset;
            let cancelled = false;
            grip.setPointerCapture(event.pointerId);
            grip.onpointermove = move => {
                if (move.pointerId !== event.pointerId) return;
                distance = Math.max(0, offset + move.clientY - start);
                sheet.style.translate = '0 ' + distance + 'px';
            };
            grip.onpointercancel = () => { cancelled = true; };
            grip.onlostpointercapture = () => {
                grip.onpointermove = grip.onpointercancel = grip.onlostpointercapture = null;
                sheet.style.translate = '';
                if (!cancelled && distance - offset > threshold) {
                    swipeOffsets.set(sheet, distance);
                    closeControl(sheet).click();
                } else if (distance > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
                    portalMotion.play(sheet, [{translate: '0 ' + distance + 'px'}, {translate: '0 0'}]);
                }
            };
        };
    }

    function animateSheet(sheet, origin, exit) {
        // Continue a swipe from the release point, without resetting to the top.
        const dragged = swipeOffsets.get(sheet);
        swipeOffsets.delete(sheet);
        if (exit && dragged) {
            portalMotion.play(sheet, [
                { translate: '0 ' + (dragged + 48) + 'px', opacity: 0 },
                { translate: '0 ' + dragged + 'px', opacity: 1 }
            ], true);
            return;
        }
        const end = sheet.getBoundingClientRect();
        const start = origin?.getBoundingClientRect();
        const expand = start?.width && start.height && start.bottom > 0 && start.top < innerHeight && end.width && end.height;
        const initial = expand ? {
            translate: (start.x - end.x + (start.width - end.width) / 2) + 'px ' +
                (start.y - end.y + (start.height - end.height) / 2) + 'px',
            scale: Math.min(1, start.width / end.width, start.height / end.height), opacity: .25
        } : {translate: mobile.matches ? '0 48px' : '0 12px', scale: 1, opacity: 0};
        portalMotion.play(sheet, [initial, {translate: '0 0', scale: 1, opacity: 1}], exit);
    }

    function update(host) {
        const sheet = host.matches(sheets) ? host : host.querySelector(sheets);
        if (!sheet) return;
        const visible = !host.inert && (host.matches('.modal') ? host.style.display === 'block'
            : host.matches('#tracking-modal-overlay') || host.classList.contains('open') ||
              host.style.display === 'flex' || (host.matches('.official-dashboard .admin-modal-backdrop') && !host.style.display));
        if (visible === open.has(host)) return;
        if (visible) {
            if (host.dataset.refresh) trigger = trackingSource;
            if (host.id === "tracking-modal-overlay") trackingSource = trigger;
            const source = trigger?.closest('.complaint-card,.complaint-item-card,.admin-table tr');
            open.set(host, {sheet, source, trigger});
            addGrip(sheet);
            const close = closeControl(sheet);
            if (close) close.setAttribute('aria-label','Close');
            sheet.setAttribute('role','dialog');
            sheet.setAttribute('aria-modal','true');
            const heading = sheet.querySelector('h2,h3,h4');
            if (heading) sheet.setAttribute('aria-label', heading.textContent.trim());
            if (!host.dataset.refresh) {
                animateSheet(sheet, source);
                close?.focus({preventScroll:true});
            } else if (document.activeElement === document.body) {
                close?.focus({preventScroll:true});
            }
        } else {
            const entry = open.get(host);
            open.delete(host);
            animateSheet(sheet, entry.source, true);
            entry.trigger?.focus({preventScroll:true});
        }
    }
    // Keep the originating card when fresh complaint data replaces the open dialog.
    const watch = host => {
        const observer = new MutationObserver(() => update(host));
        observer.observe(host, {attributes:true, attributeFilter:['style','class','inert']});
        update(host);
    };
    document.querySelectorAll(hosts).forEach(watch);
    new MutationObserver(changes => {
        for (const change of changes) {
            for (const removed of change.removedNodes) open.delete(removed);
            for (const node of change.addedNodes) if (node.matches?.(hosts)) watch(node);
        }
    }).observe(document.body, {childList:true});
    document.addEventListener('click', e => {
        trigger = e.target.closest('button,a,[role=button]');
    }, true);
    document.addEventListener('keydown', event => {
        const top = [...open.values()].at(-1);
        if (!top || document.querySelector('dialog[open]') || document.querySelector('#duplicateModal[style*="display: flex"]')) return;
        if (event.key === 'Escape') closeControl(top.sheet)?.click();
        if (event.key !== 'Tab') return;
        const items = [...top.sheet.querySelectorAll('a,button,input,select,textarea')].filter(el => !el.disabled && el.offsetWidth);
        const first = items[0], last = items.at(-1);
        if (first && (event.shiftKey ? first : last) === document.activeElement) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        }
    });
})();

// Notify other open portals without sending the OTP or any complaint data.
// Different devices refresh while visible, and immediately on returning.
(() => {
    const channel = window.BroadcastChannel && new BroadcastChannel('civic-work-orders');
    window.workOrderChanged = () => channel?.postMessage('refresh');
    window.watchWorkOrders = refresh => {
        let busy = false;
        async function check() {
            if (busy || document.hidden || document.querySelector('.admin-modal-backdrop.open, .worker-modal-backdrop.open, .modal.open') ||
                document.activeElement?.matches('input,textarea,select,[contenteditable]')) return;
            busy = true;
            try { await refresh(); } finally { busy = false; }
        }
        channel?.addEventListener('message', check);
        document.addEventListener('visibilitychange', check);
        setInterval(check, 20000);
    };
})();

// A fresh device fix can fail indoors. Retry once with the browser's
// standard provider, still requiring a fresh reading for field evidence.
window.readDeviceLocation = async function () {
    if (!window.isSecureContext) throw new Error('Open this portal over HTTPS or localhost to use location.');
    if (!navigator.geolocation) throw new Error('Open this page in a browser that supports location access.');
    function locate(highAccuracy) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject({code: 3}), highAccuracy ? 16000 : 11000);
            navigator.geolocation.getCurrentPosition(
                position => { clearTimeout(timer); resolve(position.coords); },
                error => { clearTimeout(timer); reject(error); },
                {enableHighAccuracy: highAccuracy, timeout: highAccuracy ? 12000 : 8000, maximumAge: 0}
            );
        });
    }
    for (const precise of [true, false]) {
        try {
            const coords = await locate(precise);
            if (Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude) &&
                Math.abs(coords.latitude) <= 90 && Math.abs(coords.longitude) <= 180) return coords;
        } catch (error) {
            if (error.code === 1 || error.name === 'SecurityError') {
                throw new Error('Location blocked. Allow location in site settings and enable Location Services for this browser, then retry.');
            }
        }
    }
    throw new Error('Location unavailable. Check device location settings, move near a window and retry.');
};

window.locationSummary = function ({latitude, longitude, accuracy}) {
    const precision = Number.isFinite(accuracy) ? ' (±' + Math.ceil(accuracy) + ' m)' : '';
    return latitude.toFixed(6) + ', ' + longitude.toFixed(6) + precision;
};
