(() => {
    const role = document.getElementById('content').dataset.role;
    const base = '/challans/' + role;
    const form = document.getElementById('new-notice');
    const list = document.getElementById('notices');
    const result = document.getElementById('notice-result');
    const refresh = document.getElementById('refresh');
    const dialog = document.getElementById('confirm-action');
    const uploadPanel = document.getElementById('upload-panel');
    const taskHint = document.getElementById('task-hint');
    const labels = {pending:'Under review', approved:'Demo payment due', waived:'Waived · Nothing due', demo_paid:'Demo paid'};
    const actions = {approved:'Approve amount', waived:'Waive challan', demo_paid:'Make demo payment'};
    const money = new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'});
    const date = value => new Date(value).toLocaleString('en-IN', {dateStyle:'medium', timeStyle:'short'});

    function element(tag, text) {
        const node = document.createElement(tag);
        node.textContent = text;
        return node;
    }

    function message(text, error = false) {
        result.classList.toggle('error', error);
        result.textContent = text;
        if (text) result.focus();
    }

    async function request(path, body) {
        const response = await fetch(base + path, {
            method: body ? 'POST' : 'GET',
            headers: {Accept:'application/json', 'X-Civic-Action':'challan'},
            body
        });
        if (!response.headers.get('content-type')?.includes('application/json')) {
            throw new Error('The portal could not process the request. Refresh the page and try again.');
        }
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Please refresh and retry.');
        return data;
    }

    function showNotice(item) {
        const card = document.createElement('article');
        const bar = document.createElement('div');
        bar.className = 'notice-bar';
        const amount = money.format(item.amount);
        const badge = element('span', labels[item.status]);
        if (['waived','demo_paid'].includes(item.status)) badge.className = 'settled';
        bar.append(element('h3', 'Challan #' + item.challan_id + ' · ' + amount), badge);
        card.append(bar, element('p', item.reason), element('small', 'Complaint #' + item.complaint_id + ' · Submitted ' + date(item.created_at)));
        if (item.reviewed_at) card.append(element('small', 'Reviewed ' + date(item.reviewed_at)));
        if (item.demo_paid_at) card.append(element('small', 'Demo receipt #' + item.challan_id + ' · ' + date(item.demo_paid_at)));
        const controls = document.createElement('div');
        controls.className = 'notice-bar';
        const link = element('a', 'Download notice');
        link.href = base + '/document/' + item.challan_id;
        controls.append(link);
        function addAction(action) {
            const button = element('button', actions[action]);
            button.className = action === 'waived' ? 'secondary' : 'primary';
            button.onclick = () => {
                dialog.querySelector('h2').textContent = actions[action] + '?';
                const detail = action === 'waived' ? 'The citizen will owe nothing.' :
                    action === 'approved' ? 'The citizen will see a demo payment option.' : 'No money will be transferred.';
                dialog.querySelector('p').textContent = 'Challan #' + item.challan_id + ' · ' + amount + '. ' + detail;
                dialog.querySelector('.primary').textContent = actions[action];
                dialog.returnValue = '';
                dialog.onclose = () => {
                    if (dialog.returnValue === 'confirm') save('/decision/' + item.challan_id, new URLSearchParams({action}), labels[action]);
                };
                dialog.showModal();
            };
            controls.append(button);
        }
        if (role === 'citizen' && item.status === 'approved') addAction('demo_paid');
        if (['official','admin'].includes(role) && item.status === 'pending') {
            addAction('waived');
            addAction('approved');
        }
        card.append(controls);
        return card;
    }

    async function load() {
        const {notices, tasks} = await request('/list');
        list.replaceChildren(...notices.map(showNotice));
        if (!notices.length) list.append(element('p', 'No challans to display.'));
        if (!form) return;
        const select = form.elements.complaint_id;
        const selected = select.value || new URLSearchParams(location.search).get('complaint');
        select.replaceChildren(new Option('Select a complaint', ''));
        for (const task of tasks) select.add(new Option('#' + task.complaint_id + ' · ' + task.description, task.complaint_id));
        if (selected && tasks.some(task => String(task.complaint_id) === selected)) select.value = selected;
        form.hidden = !tasks.length;
        taskHint.textContent = tasks.length
            ? 'Use sample documents only. Each complaint can have one notice. The reporting citizen will see it.'
            : 'No assigned work orders are available for a new notice.';
        uploadPanel.open = true;
    }

    async function save(path, body, success) {
        if (refresh.disabled) return;
        refresh.disabled = true;
        list.inert = true;
        if (form) form.inert = true;
        if (path === '/upload') form.querySelector('button').textContent = 'Uploading…';
        if (!body && form?.hidden) {
            uploadPanel.open = true;
            taskHint.textContent = 'Loading assigned work orders…';
        }
        let saved = false;
        try {
            if (body) {
                await request(path, body);
                saved = true;
                form?.reset();
            }
            await load();
            message(success);
        } catch (error) {
            if (form?.hidden) taskHint.textContent = 'Could not load work orders. Select Refresh to retry.';
            message(saved ? 'Saved. Refresh to see the new status.' : error.message, true);
        } finally {
            refresh.disabled = false;
            list.inert = false;
            if (form) form.inert = false;
            if (path === '/upload') form.querySelector('button').textContent = 'Send for review';
        }
    }

    if (form) form.onsubmit = event => {
        event.preventDefault();
        if (form.elements.notice.files[0].size > 2097152) return message('Choose a file up to 2 MB.', true);
        save('/upload', new FormData(form), 'Challan sent for review.');
    };
    refresh.onclick = () => save(null, null, '');
    refresh.click();
})();
