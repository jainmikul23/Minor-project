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

    document.querySelectorAll('.left-rail [id^="btnTab"], .rail-nav-item').forEach(link => {
        link.addEventListener('click', () => {
            if (matchMedia('(max-width: 959px)').matches && !link.getAttribute('onclick').includes('Modal')) {
                document.getElementById('workspace').focus();
            }
        });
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
