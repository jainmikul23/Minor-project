(() => {
    const dialog = document.getElementById('signout');
    if (!dialog) return;
    const stay = dialog.querySelector('[autofocus]');
    const confirm = dialog.querySelector('[data-confirm]');
    let trigger;
    let leaving = false;

    function signOut() {
        if (leaving) return;
        leaving = true;
        confirm.textContent = 'Signing out…';
        confirm.disabled = stay.disabled = true;
        if (trigger.pathname === '/user/logout' && typeof window.logout === 'function') {
            return window.logout();
        }
        if (trigger.pathname === '/user/logout') {
            try {
                localStorage.removeItem('currentUser');
                localStorage.removeItem('token');
            } catch {}
        }
        window.location.assign(trigger.href);
    }

    for (const link of document.querySelectorAll('a[aria-controls="signout"]')) {
        link.addEventListener('click', event => {
            event.preventDefault();
            if (dialog.open || leaving) return;
            trigger = link;
            if (!dialog.showModal) {
                if (window.confirm('Sign out of your account? Unsaved changes will be lost.')) signOut();
                return;
            }
            dialog.showModal();
        });
    }

    function dismiss() {
        if (leaving || !dialog.open || dialog.classList.contains('closing')) return;
        dialog.classList.add('closing');
        const finish = () => {
            dialog.close();
            dialog.classList.remove('closing');
            if (trigger.getClientRects().length) trigger.focus({preventScroll: true});
        };
        const exit = dialog.getAnimations?.().find(animation => animation.animationName === 'signout-hide');
        if (exit) exit.finished.then(finish, finish);
        else finish();
    }

    stay.addEventListener('click', dismiss);
    confirm.addEventListener('click', () => {
        if (!dialog.classList.contains('closing')) signOut();
    });
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        dismiss();
    });
    dialog.addEventListener('click', event => {
        if (event.target === dialog) dismiss();
    });
    window.addEventListener('pageshow', event => {
        if (!event.persisted) return;
        leaving = false;
        confirm.disabled = stay.disabled = false;
        confirm.textContent = 'Sign out';
        dialog.close();
    });
})();
