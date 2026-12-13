(() => {
    const root = document.documentElement;
    document.addEventListener('DOMContentLoaded', () => {
        root.classList.remove('starting');
        try { sessionStorage.setItem('civic-ready', '1'); } catch {}
    });

    const contrast = document.querySelector('#contrast');
    contrast.setAttribute('aria-pressed', root.classList.contains('contrast'));
    contrast.onclick = () => {
        const enabled = root.classList.toggle('contrast');
        contrast.setAttribute('aria-pressed', enabled);
        try { localStorage.setItem('civic-contrast', enabled); } catch {}
    };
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
