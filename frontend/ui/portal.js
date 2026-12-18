(() => {
    const root = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const style = getComputedStyle(root);
    const duration = key => parseFloat(style.getPropertyValue('--' + key));
    const running = new WeakMap();
    function interrupt(element) {
        const active = running.get(element);
        if (!active) return;
        const current = getComputedStyle(element);
        const frame = { translate: current.translate, scale: current.scale, opacity: current.opacity };
        active.cancel();
        running.delete(element);
        return frame;
    }
    function play(element, frames, exit = false, timing = 'panel-time') {
        if (!element?.animate) return;
        const keyframes = reduced.matches ? [{opacity: 0}, {opacity: 1}] : [...frames];
        if (exit) keyframes.reverse();
        const current = interrupt(element);
        if (current) keyframes[0] = reduced.matches ? {opacity: current.opacity} : current;
        const animation = element.animate(keyframes, {
            duration: duration(timing) * (exit ? .7 : 1),
            easing: style.getPropertyValue(exit ? '--out' : '--in').trim()
        });
        running.set(element, animation);
        animation.onfinish = animation.oncancel = () => {
            if (running.get(element) === animation) running.delete(element);
        };
        return animation;
    }
    window.portalMotion = {
        play, interrupt,
        dismiss(element) {
            if (!element || element.inert) return;
            element.inert = true;
            const exit = play(element, [{opacity: 0, translate: '0 6px'}, {opacity: 1, translate: '0 0'}], true);
            if (exit) exit.finished.then(() => element.remove(), () => element.remove());
            else element.remove();
        }
    };

    document.addEventListener('DOMContentLoaded', () => {
        if (root.classList.contains('starting')) {
            const emblem = document.querySelector('.identity img');
            const from = document.querySelector('.startup img').getBoundingClientRect();
            const to = emblem.getBoundingClientRect();
            // The pin occupies the leading 88 of the wordmark’s 508 design units.
            if (!reduced.matches && emblem.animate && to.width) {
                const mark = document.querySelector('.startup img').cloneNode();
                Object.assign(mark.style, {
                    position: 'fixed', top: from.y + 'px', left: from.x + 'px',
                    zIndex: 1000000, pointerEvents: 'none'
                });
                document.body.append(mark);
                const x = to.left + to.width * 44 / 508 - from.left - from.width / 2;
                const y = to.top + to.height / 2 - from.top - from.height / 2;
                play(mark, [
                    { transform: 'none', opacity: 1 },
                    { opacity: 1, offset: .55 },
                    { transform: 'translate(' + x + 'px,' + y + 'px) scale(' + to.height / from.height + ')', opacity: 0 }
                ], false, 'page-time').finished.then(() => mark.remove(), () => mark.remove());
                play(emblem, [{opacity: 0}, {opacity: 1}], false, 'page-time');
            }
        }
        root.classList.remove('starting');
        try { sessionStorage.setItem('civic-ready', '1'); } catch {}
    });

    // Warm only public assets. Never cache pages, account data, uploads or API calls.
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
        window.addEventListener('load', () => navigator.serviceWorker.register('/civic-sw.js').catch(() => {}));
    }
    if (document.querySelector('.intro') && !navigator.connection?.saveData) {
        const hint = document.createElement('link');
        hint.rel = 'prefetch';
        hint.href = '/styles/common.css';
        document.head.appendChild(hint);
    }
    // Ignore a second tap on the same submission, including keyboard submits.
    const lastRequest = new WeakMap();
    function preventRepeat(event) {
        const control = event.type === 'submit' ? event.target : event.target.closest('button[onclick]');
        if (!control || (event.type === 'click' && !/^(submit|confirm|delete|save|assignWorker|update.*Appointment|completeTask)/.test(control.getAttribute('onclick')))) return;
        const time = performance.now();
        if (time - lastRequest.get(control) < 400) {
            event.preventDefault();
            event.stopImmediatePropagation();
        } else {
            lastRequest.set(control, time);
        }
    }
    document.addEventListener('submit', preventRepeat, true);
    document.addEventListener('click', preventRepeat, true);

    const theme = document.querySelector('#theme');
    const contrast = document.querySelector('#contrast');
    const system = matchMedia('(prefers-color-scheme: dark)');
    let previous = system.matches ? 'dark' : 'light';
    function displayTheme(mode, save = false) {
        root.classList.toggle('contrast', mode === 'contrast');
        root.classList.toggle('dark', mode === 'dark');
        theme.value = mode;
        if (mode !== 'contrast') previous = mode;
        contrast?.setAttribute('aria-pressed', mode === 'contrast');
        document.querySelector('meta[name="theme-color"]').content = style.getPropertyValue('--mast').trim();
        if (save) {
            try { localStorage.setItem('civic-theme', mode); } catch {}
        }
    }
    displayTheme(root.classList.contains('contrast') ? 'contrast' : root.classList.contains('dark') ? 'dark' : 'light');
    theme.onchange = () => displayTheme(theme.value, true);
    if (contrast) contrast.onclick = () => displayTheme(theme.value === 'contrast' ? previous : 'contrast', true);
    window.addEventListener('storage', event => {
        if (event.key === 'civic-theme' && ['dark', 'light', 'contrast'].includes(event.newValue)) {
            displayTheme(event.newValue);
        }
    });

    for (const control of document.querySelectorAll('[data-size-step]')) {
        control.onclick = () => {
            const step = Number(control.dataset.sizeStep);
            const next = (Number(root.dataset.size) || 0) + step;
            root.dataset.size = step ? Math.min(3, Math.max(-1, next)) : 0;
            try { localStorage.setItem('civic-size', root.dataset.size); } catch {}
        };
    }

    const menu = document.querySelector('#menu-button');
    const nav = document.querySelector('#navigation');
    const login = nav.querySelector('details');
    function showMenu(open) {
        menu.setAttribute('aria-expanded', open);
        nav.classList.toggle('expanded', open);
    }
    menu.onclick = () => showMenu(!nav.classList.contains('expanded'));
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        if (login?.open) {
            login.open = false;
            login.querySelector('summary').focus();
        } else if (nav.classList.contains('expanded')) {
            showMenu(false);
            menu.focus();
        }
    });
    document.addEventListener('click', event => {
        if (login && !login.contains(event.target)) login.open = false;
        if (!event.target.closest('.mast')) showMenu(false);
    });

    // Preserve the selected action across the existing citizen login redirect.
    try {
        const task = sessionStorage.getItem('civic-task');
        if (!document.body.matches('.citizen-login')) sessionStorage.removeItem('civic-task');
        if (document.body.matches('.citizen-login') && task) {
            document.querySelector('.auth-header p').textContent = task === 'report'
                ? 'Sign in to report an issue.' : 'Sign in to track your complaints.';
        }
        if (document.body.matches('.citizen-dashboard') && task) {
            window.addEventListener('load', () => {
                if (task === 'report') openReportIssue();
                if (task === 'track') openTrackComplaint();
            });
        }
        for (const link of document.querySelectorAll('[data-task]')) {
            link.addEventListener('click', () => sessionStorage.setItem('civic-task', link.dataset.task));
        }
    } catch { /* Links still lead to the login screen when storage is disabled. */ }

    for (const button of document.querySelectorAll('.password-toggle-btn')) {
        const updateLabel = () => {
            button.textContent = button.closest('div').querySelector('input').type === 'password' ? 'Show' : 'Hide';
        };
        button.onclick = () => {
            const field = button.closest('div').querySelector('input');
            field.type = field.type === 'password' ? 'text' : 'password';
            updateLabel();
        };
        updateLabel();
    }
})();
