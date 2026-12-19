// State
let allDepartments = [];
let loadedComplaints = [];
let currentModalComplaintId = null;
let debounceTimer = null;

// Tab Navigation
function switchTab(tabName) {
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.left-rail .action-btn').forEach(b => b.classList.remove('active'));

    const panel = document.getElementById('panel' + capitalize(tabName));
    const btn = document.getElementById('btnTab' + capitalize(tabName));

    if (panel) panel.classList.add('active');
    if (btn) btn.classList.add('active');

    window.location.hash = tabName;

    // Trigger specific loaders
    if (tabName === 'complaints') loadComplaints();
    if (tabName === 'officials') loadOfficials();
    if (tabName === 'workers') loadWorkers();
    if (tabName === 'citizens') loadCitizens();
    if (tabName === 'departments') loadDepartments();
    if (tabName === 'appointments') loadAdminAppointments();
    if (tabName === 'equity') loadEquityAnalytics();
}

function capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}

// Initialize on DOM load
document.addEventListener('DOMContentLoaded', () => {
    loadInitialDepartments();
    loadOverviewStats();

    // Hash router
    const hash = window.location.hash.replace('#', '') || 'overview';
    switchTab(hash);
});

async function refreshAllData() {
    await loadOverviewStats();
    await loadInitialDepartments();
    showToast('Analytics and system data refreshed');
}

// 1. Overview Stats Loader
async function loadOverviewStats() {
    try {
        const res = await fetch('/admin/api/stats');
        if (res.ok) {
            const data = await res.json();
            if (data.success && data.overview) {
                const o = data.overview;
                document.getElementById('statTotalComplaints').textContent = o.total_complaints || 0;
                document.getElementById('statReported').textContent = o.reported || 0;
                document.getElementById('statInProgress').textContent = o.in_progress || 0;
                document.getElementById('statResolved').textContent = o.resolved || 0;
                document.getElementById('statRejected').textContent = o.rejected || 0;
                document.getElementById('statCitizens').textContent = o.total_citizens || 0;
                document.getElementById('statOfficials').textContent = o.total_officials || 0;
                document.getElementById('statWorkers').textContent = o.total_workers || 0;
            }

            // Render Department Breakdown Table
            if (data.departmentBreakdown) {
                const tbody = document.getElementById('deptBreakdownTbody');
                if (data.departmentBreakdown.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: #94a3b8;">No departments configured.</td></tr>';
                } else {
                    tbody.innerHTML = data.departmentBreakdown.map(dept => {
                        const total = parseInt(dept.complaint_count) || 0;
                        const resolved = parseInt(dept.resolved_count) || 0;
                        const pct = total > 0 ? Math.round((resolved / total) * 100) : 0;
                        return `
                            <tr>
                                <td style="font-weight: 600;">${escapeHtml(dept.department_name)}</td>
                                <td>${total}</td>
                                <td style="color: #047857; font-weight: 600;">${resolved}</td>
                                <td style="color: #b45309; font-weight: 600;">${dept.in_progress_count || 0}</td>
                                <td>
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <div style="flex: 1; height: 6px; background: #e2e8f0; overflow: hidden;">
                                            <div style="width: ${pct}%; height: 100%; background: #10b981;"></div>
                                        </div>
                                        <span style="font-size: 11px; font-weight: 700;">${pct}%</span>
                                    </div>
                                </td>
                            </tr>
                        `;
                    }).join('');
                }
            }

            // Render Recent Complaints List
            if (data.recentComplaints) {
                const list = document.getElementById('recentComplaintsList');
                if (data.recentComplaints.length === 0) {
                    list.innerHTML = '<div style="text-align: center; color: #94a3b8; padding: 24px;">No recent complaints.</div>';
                } else {
                    list.innerHTML = data.recentComplaints.map(c => `
                        <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px; background: #f8fafc; border: 1px solid #f1f5f9;">
                            <div style="max-width: 70%;">
                                <div style="font-weight: 600; font-size: 13.5px; color: var(--dark-gray); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                    #${c.complaint_id} - ${escapeHtml(c.description || 'No description')}
                                </div>
                                <div style="font-size: 11.5px; color: var(--gray); margin-top: 2px;">
                                    ${escapeHtml(c.department_name || 'General')} • By ${escapeHtml((c.citizen_first_name || '') + ' ' + (c.citizen_last_name || ''))}
                                </div>
                            </div>
                            <span class="status-pill status-pill-${c.status}">${c.status}</span>
                        </div>
                    `).join('');
                }
            }
        }
    } catch (err) {
        console.error('Error loading overview stats:', err);
    }
}

// 2. Department Loader for Dropdowns
async function loadInitialDepartments() {
    try {
        const res = await fetch('/admin/api/departments');
        if (res.ok) {
            const data = await res.json();
            if (data.success && data.departments) {
                allDepartments = data.departments;

                // Populate Filter Select
                const filterSelect = document.getElementById('complaintDeptFilter');
                const inlineSelect = document.getElementById('regDeptSelect');
                const newWorkerDept = document.getElementById('newWorkerDept');

                if (filterSelect) {
                    filterSelect.innerHTML = '<option value="all">All Departments</option>';
                    allDepartments.forEach(d => {
                        filterSelect.innerHTML += `<option value="${d.department_id}">${escapeHtml(d.Name)}</option>`;
                    });
                }

                if (inlineSelect) {
                    inlineSelect.innerHTML = '<option value="">-- Choose Department --</option>';
                    allDepartments.forEach(d => {
                        inlineSelect.innerHTML += `<option value="${d.department_id}">${d.department_id} - ${escapeHtml(d.Name)}</option>`;
                    });
                }

                if (newWorkerDept) {
                    newWorkerDept.innerHTML = '';
                    allDepartments.forEach(d => {
                        newWorkerDept.innerHTML += `<option value="${d.department_id}">${escapeHtml(d.Name)}</option>`;
                    });
                }
            }
        }
    } catch (e) {
        console.warn('Error loading departments:', e);
    }
}

// 3. Complaints Loader
function debounceComplaintsLoad() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(loadComplaints, 300);
}

window.watchWorkOrders?.(() => {
    if (document.querySelector('#panelComplaints.active')) return loadComplaints(true);
    if (document.querySelector('#panelOverview.active')) return loadOverviewStats();
});

async function loadComplaints(background = false) {
    const status = document.getElementById('complaintStatusFilter')?.value || 'all';
    const dept = document.getElementById('complaintDeptFilter')?.value || 'all';
    const search = document.getElementById('complaintSearchInput')?.value || '';

    const params = new URLSearchParams({ status, department_id: dept, search });
    const tbody = document.getElementById('complaintsTableBody');
    if (background !== true) tbody.innerHTML = '<tr><td colspan="10" style="text-align: center; padding: 24px; color: #94a3b8;"><i class="fas fa-spinner fa-spin"></i> Filtering complaints...</td></tr>';

    try {
        const res = await fetch(`/admin/api/complaints?${params.toString()}`);
        if (res.ok) {
            const data = await res.json();
            if (background === true && JSON.stringify(data.complaints) === JSON.stringify(loadedComplaints)) return;
            loadedComplaints = data.complaints || [];
            document.getElementById('complaintsCountBadge').textContent = `${loadedComplaints.length} Complaints Found`;

            if (loadedComplaints.length === 0) {
                tbody.innerHTML = '<tr><td colspan="10" style="text-align: center; padding: 32px; color: #94a3b8;">No complaints matching current filters.</td></tr>';
                return;
            }

            tbody.innerHTML = loadedComplaints.map(c => {
                const dateStr = c.created_at ? new Date(c.created_at).toLocaleDateString('en-IN') : 'N/A';
                const citizenName = `${escapeHtml(c.user_first_name || '')} ${escapeHtml(c.user_last_name || '')}`.trim() || 'Anonymous';
                const workerName = c.worker_first_name ? `${escapeHtml(c.worker_first_name)} ${escapeHtml(c.worker_last_name || '')}` : '<span style="color:#94a3b8;">Unassigned</span>';

                const pScore = (c.priority_score !== undefined && c.priority_score !== null) ? Number(c.priority_score).toFixed(0) : '—';
                const sev = c.severity || 'Unspecified';
                let pBadgeClass = 'pill-p-med';
                if (pScore >= 75) pBadgeClass = 'pill-p-critical';
                else if (pScore >= 55) pBadgeClass = 'pill-p-high';
                else if (pScore < 40) pBadgeClass = 'pill-p-low';

                const otpBadge = c.otp_verified_at ? `
                    <div style="font-size: 11px; color: #047857; font-weight: 700; margin-top: 4px; display: flex; align-items: center; gap: 4px;">
                        <i class="fas fa-check-double"></i> OTP Verified
                    </div>
                ` : c.otp_pending ? `
                    <div style="font-size: 11px; color: #b45309; font-weight: 700; margin-top: 4px; display: flex; align-items: center; gap: 4px;">
                        <i class="fas fa-key"></i> Awaiting citizen OTP
                    </div>
                ` : '';

                return `
                    <tr>
                        <td style="font-weight: 700;">#${c.complaint_id}</td>
                        <td><span style="font-weight: 600; color: var(--primary-blue);">${escapeHtml(c.department_name || 'General')}</span></td>
                        <td style="max-width: 200px;">
                            <div style="font-weight: 600; font-size: 13px;">${escapeHtml(c.category_name || 'Civic Issue')}</div>
                            <div style="font-size: 12px; color: var(--gray); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                ${escapeHtml(c.description || 'No description provided')}
                            </div>
                        </td>
                        <td>
                            <span class="priority-score-badge ${pBadgeClass}">
                                <i class="fas fa-fire"></i> ${pScore} (${sev})
                            </span>
                            ${c.duplicates_count ? `<div style="font-size: 10.5px; color: #10365c; margin-top: 2px;"><i class="fas fa-copy"></i> ${c.duplicates_count} similar</div>` : ''}
                        </td>
                        <td>
                            <div style="font-weight: 600;">${citizenName}</div>
                            <div style="font-size: 11px; color: var(--gray);">${escapeHtml(c.user_phone || '')}</div>
                        </td>
                        <td style="font-size: 12px; max-width: 140px;">
                            ${escapeHtml(c.City || 'Indore')}, ${escapeHtml(c.Pincode || '')}
                            <div style="font-size: 10.5px; color: var(--gray);">Ward ${escapeHtml(c.ward_no ?? '—')}</div>
                        </td>
                        <td>
                            <span class="status-pill status-pill-${c.status}">${c.status}</span>
                            ${otpBadge}
                        </td>
                        <td>${workerName}</td>
                        <td style="font-size: 12px; color: var(--gray);">${dateStr}</td>
                        <td>
                            <button class="btn-action-sm btn-action-primary" onclick="inspectComplaint(${c.complaint_id})" title="Inspect and take action">
                                <i class="fas fa-eye"></i> Manage
                            </button>
                        </td>
                    </tr>
                `;
            }).join('');
        }
    } catch (err) {
        console.error('Error loading complaints:', err);
        tbody.innerHTML = '<tr><td colspan="10" style="text-align: center; color: #ef4444; padding: 24px;">Failed to load complaints from database.</td></tr>';
    }
}

// 4. Modal Inspection & Management
function inspectComplaint(id) {
    const complaint = loadedComplaints.find(c => c.complaint_id === id);
    if (!complaint) return;

    currentModalComplaintId = id;
    document.getElementById('modalComplaintTitle').innerHTML = `<i class="fas fa-file-invoice" style="color: var(--primary-blue); margin-right: 8px;"></i>Complaint #${id} - ${escapeHtml(complaint.department_name || 'Municipal Service')}`;

    const imgHtml = complaint.imageUrl ? `
        <div style="margin-bottom: 16px; overflow: hidden; max-height: 220px; background: #000; text-align: center;">
            <img loading="lazy" width="640" height="400" src="${complaint.imageUrl}" style="max-height: 220px; max-width: 100%; object-fit: contain;" alt="Complaint photo">
        </div>
    ` : '';

    const dateStr = complaint.created_at ? new Date(complaint.created_at).toLocaleDateString('en-IN') : 'N/A';
    const slaDateStr = complaint.sla_due_at ? new Date(complaint.sla_due_at).toLocaleString('en-IN') : 'Standard 24h SLA';
    const workerFull = complaint.worker_first_name ? `${escapeHtml(complaint.worker_first_name)} ${escapeHtml(complaint.worker_last_name || '')} (${escapeHtml(complaint.worker_phone || 'N/A')})` : '<span style="color:#94a3b8;">Unassigned</span>';

    const proofPhotoHtml = complaint.proof_imageUrl ? `
        <div style="margin-top: 10px; padding: 10px; background: #f8fafc; border: 1px solid #e2e8f0; display: flex; align-items: center; gap: 12px;">
            <img loading="lazy" width="640" height="400" src="${complaint.proof_imageUrl}" style="width: 70px; height: 70px; object-fit: cover; cursor: pointer;" onclick="window.open('${complaint.proof_imageUrl}', '_blank')" alt="Complaint photo">
            <div>
                <div style="font-weight: 700; font-size: 13px; color: #047857;"><i class="fas fa-camera"></i> Field Worker Resolution Proof Photo</div>
                <div style="font-size: 12px; color: #64748b;">GPS Distance: <strong>${complaint.proof_distance_meters != null ? complaint.proof_distance_meters + 'm from incident' : 'Unavailable'}</strong></div>
            </div>
        </div>
    ` : '';

    document.getElementById('modalComplaintBody').innerHTML = `
        ${imgHtml}
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px;">
            <div>
                <div style="font-size: 11px; text-transform: uppercase; color: var(--gray); font-weight: 700;">Citizen</div>
                <div style="font-weight: 600; font-size: 14px;">${escapeHtml(complaint.user_first_name || '')} ${escapeHtml(complaint.user_last_name || '')}</div>
                <div style="font-size: 12px; color: var(--gray);">${escapeHtml(complaint.user_email || '')} • ${escapeHtml(complaint.user_phone || '')}</div>
            </div>
            <div>
                <div style="font-size: 11px; text-transform: uppercase; color: var(--gray); font-weight: 700;">Location & Date</div>
                <div style="font-size: 13.5px; font-weight: 600;">${escapeHtml(complaint.Address_Line || '')}, ${escapeHtml(complaint.City || 'Indore')}</div>
                ${complaint.latitude != null && complaint.longitude != null
                    ? `<div>Reported GPS · ${Number(complaint.latitude).toFixed(6)}, ${Number(complaint.longitude).toFixed(6)}</div>` : ''}
                ${complaint.proof_latitude != null && complaint.proof_longitude != null
                    ? `<div>Repair GPS · ${Number(complaint.proof_latitude).toFixed(6)}, ${Number(complaint.proof_longitude).toFixed(6)}</div>` : ''}
                <div style="font-size: 12px; color: var(--gray);">Ward ${escapeHtml(complaint.ward_no || 'N/A')} • PIN: ${escapeHtml(complaint.Pincode || '')} • ${dateStr}</div>
            </div>
        </div>

        <!-- Research Paper Analytics Card -->
        <div style="background: var(--navy); border: 1px solid rgba(59,130,246,0.25); padding: 12px 16px; margin-bottom: 16px;">
            <div style="font-size: 11px; font-weight: 800; color: #1e3a8a; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
                <i class="fas fa-brain" style="color: #3b82f6;"></i> Research Paper Algorithmic Prioritisation P(i)
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; font-size: 12.5px;">
                <div>
                    <span style="color: #64748b; font-size: 11px; display: block;">Priority Score:</span>
                    <strong style="color: #1e293b; font-size: 14px;">${complaint.priority_score ?? '—'} / 100</strong> (${escapeHtml(complaint.severity || 'Unspecified')})
                </div>
                <div>
                    <span style="color: #64748b; font-size: 11px; display: block;">SLA Target:</span>
                    <strong style="color: #b45309;">${slaDateStr}</strong>
                </div>
                <div>
                    <span style="color: #64748b; font-size: 11px; display: block;">Similar Reports (D_i):</span>
                    <strong style="color: #10365c;">${complaint.duplicates_count || 0} duplicates</strong>
                </div>
                <div>
                    <span style="color: #64748b; font-size: 11px; display: block;">Sensitive Zone (Z_i):</span>
                    <strong style="color: ${complaint.is_sensitive_zone ? '#ef4444' : '#10b981'};">${complaint.is_sensitive_zone ? 'Yes' : 'No'}</strong>
                </div>
            </div>
        </div>

        <!-- Resolution Verification & Field Worker -->
        <div style="background: #f1f5f9; padding: 12px 16px; margin-bottom: 16px; border: 1px solid #e2e8f0;">
            <div style="font-size: 11px; font-weight: 800; color: #334155; text-transform: uppercase; margin-bottom: 8px;">
                <i class="fas fa-hard-hat" style="color: #10b981;"></i> Field Operations & OTP Verification (Section V-E)
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 12.5px;">
                <div>
                    <span style="color: #64748b; font-size: 11px; display: block;">Assigned Worker:</span>
                    <strong>${workerFull}</strong>
                </div>
                <div>
                    <span style="color: #64748b; font-size: 11px; display: block;">Resident OTP Status:</span>
                    ${complaint.otp_verified_at
                        ? `<strong style="color: #047857;"><i class="fas fa-check-double"></i> Verified</strong>`
                        : complaint.otp_pending
                            ? `<strong style="color: #b45309;"><i class="fas fa-key"></i> Awaiting citizen OTP</strong>`
                            : '<span style="color: #94a3b8;">Pending GPS Proof</span>'
                    }
                </div>
            </div>
            ${proofPhotoHtml}
        </div>

        <div style="margin-bottom: 16px;">
            <div style="font-size: 11px; text-transform: uppercase; color: var(--gray); font-weight: 700; margin-bottom: 4px;">Grievance Description</div>
            <div style="padding: 12px; background: #f8fafc; border: 1px solid var(--border-color); font-size: 13.5px; color: var(--dark-gray); line-height: 1.5;">
                ${escapeHtml(complaint.description || 'No description provided')}
            </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 14px;">
            <div>
                <label style="display: block; font-size: 12px; font-weight: 700; color: var(--dark-gray); margin-bottom: 6px;">Status Action</label>
                <select id="modalStatusSelect" class="filter-select" style="width: 100%;" onchange="toggleRejectionBox()">
                    <option value="reported" ${complaint.status === 'reported' ? 'selected' : ''}>Reported (Pending)</option>
                    <option value="in-progress" ${complaint.status === 'in-progress' ? 'selected' : ''}>In Progress</option>
                    <option value="resolved" ${complaint.assignment_id && complaint.status !== 'resolved' ? 'disabled' : ''} ${complaint.status === 'resolved' ? 'selected' : ''}>Resolved</option>
                    <option value="rejected" ${complaint.status === 'rejected' ? 'selected' : ''}>Rejected</option>
                </select>
            </div>
            <div>
                <label style="display: block; font-size: 12px; font-weight: 700; color: var(--dark-gray); margin-bottom: 6px;">Transfer Department</label>
                <select id="modalDeptSelect" class="filter-select" style="width: 100%;">
                    ${allDepartments.map(d => `
                        <option value="${d.department_id}" ${complaint.department_id === d.department_id ? 'selected' : ''}>${escapeHtml(d.Name)}</option>
                    `).join('')}
                </select>
            </div>
        </div>

        <div id="modalRejectionGroup" style="display: ${complaint.status === 'rejected' ? 'block' : 'none'}; margin-bottom: 14px;">
            <label style="display: block; font-size: 12px; font-weight: 700; color: #b91c1c; margin-bottom: 6px;">Rejection Reason</label>
            <textarea id="modalRejectionReason" class="filter-input" style="width: 100%; min-height: 70px;" placeholder="Provide specific reason for rejection...">${escapeHtml(complaint.rejection_reason || '')}</textarea>
        </div>
    `;

    document.getElementById('complaintModal').classList.add('open');
}

function toggleRejectionBox() {
    const status = document.getElementById('modalStatusSelect').value;
    const group = document.getElementById('modalRejectionGroup');
    if (group) group.style.display = (status === 'rejected') ? 'block' : 'none';
}

function closeComplaintModal() {
    document.getElementById('complaintModal').classList.remove('open');
    currentModalComplaintId = null;
}

async function saveComplaintChanges() {
    if (!currentModalComplaintId) return;

    const status = document.getElementById('modalStatusSelect').value;
    const department_id = document.getElementById('modalDeptSelect').value;
    const rejection_reason = document.getElementById('modalRejectionReason')?.value || '';

    const saveBtn = document.getElementById('modalSaveBtn');
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';

    try {
        const res = await fetch(`/admin/api/complaints/${currentModalComplaintId}/status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ status, department_id, rejection_reason })
        });
        const result = await res.json();
        if (res.ok) {
            showToast('Complaint updated successfully!');
            closeComplaintModal();
            loadComplaints();
            loadOverviewStats();
        } else {
            alert('Error: ' + (result.error || 'Failed to update'));
        }
    } catch (err) {
        console.error('Error saving complaint:', err);
        alert('An error occurred while updating the complaint.');
    } finally {
        saveBtn.disabled = false;
        saveBtn.innerHTML = '<i class="fas fa-save"></i> Save Changes';
    }
}

async function deleteComplaintCurrent() {
    if (!currentModalComplaintId) return;
    if (!confirm(`Are you sure you want to permanently delete Complaint #${currentModalComplaintId}?`)) return;

    try {
        const res = await fetch(`/admin/api/complaints/${currentModalComplaintId}`, {
            method: 'DELETE',
            credentials: 'include'
        });
        const result = await res.json();
        if (res.ok) {
            showToast('Complaint removed successfully');
            closeComplaintModal();
            loadComplaints();
            loadOverviewStats();
        } else {
            alert('Error: ' + (result.error || 'Failed to delete'));
        }
    } catch (err) {
        console.error('Error deleting complaint:', err);
    }
}

// 5. Officials Loader
async function loadOfficials() {
    const tbody = document.getElementById('officialsTableBody');
    tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; padding: 24px; color: #94a3b8;"><i class="fas fa-spinner fa-spin"></i> Loading officials...</td></tr>';

    try {
        const res = await fetch('/admin/api/officials');
        if (res.ok) {
            const data = await res.json();
            const officials = data.officials || [];

            if (officials.length === 0) {
                tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; padding: 32px; color: #94a3b8;">No officials found. Register one above!</td></tr>';
                return;
            }

            tbody.innerHTML = officials.map(o => `
                <tr>
                    <td style="font-weight: 700;">#${o.official_id}</td>
                    <td style="font-weight: 600;">${escapeHtml(o.First_name)} ${escapeHtml(o.Last_name)}</td>
                    <td><code>${escapeHtml(o.Login_credentials)}</code></td>
                    <td><span style="font-weight: 600; color: var(--primary-blue);">${escapeHtml(o.department_name || 'General')}</span></td>
                    <td>${escapeHtml(o.Email)}</td>
                    <td>${escapeHtml(o.Phone)}</td>
                    <td><span style="font-weight: 700; color: #0284c7;">${o.total_assignments || 0}</span> tasks (${o.active_assignments || 0} active)</td>
                    <td>
                        <button class="btn-action-sm btn-action-danger" onclick="deleteOfficial(${o.official_id}, '${escapeHtml(o.First_name)} ${escapeHtml(o.Last_name)}')">
                            <i class="fas fa-trash"></i> Remove
                        </button>
                    </td>
                </tr>
            `).join('');
        }
    } catch (err) {
        console.error('Error loading officials:', err);
    }
}

async function deleteOfficial(id, name) {
    if (!confirm(`Are you sure you want to remove official ${name}?`)) return;
    try {
        const res = await fetch(`/admin/api/officials/${id}`, { method: 'DELETE', credentials: 'include' });
        if (res.ok) {
            showToast(`Official ${name} removed`);
            loadOfficials();
            loadOverviewStats();
        } else {
            const d = await res.json();
            alert(d.error || 'Failed to delete official');
        }
    } catch (e) {
        console.error('Error removing official:', e);
    }
}

// Inline Official Registration
async function submitInlineOfficial() {
    const firstName = document.getElementById('regFirstName').value.trim();
    const lastName = document.getElementById('regLastName').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const phone = document.getElementById('regPhone').value.trim();
    const loginCredentials = document.getElementById('regLoginCreds').value.trim();
    const departmentId = document.getElementById('regDeptSelect').value;
    const password = document.getElementById('regPassword').value.trim();

    if (password.length < 6) {
        alert('Password must be at least 6 characters.');
        return;
    }

    const btn = document.getElementById('btnSubmitInlineOfficial');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Provisioning Official...';

    try {
        const res = await fetch('/admin/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                First_name: firstName,
                Last_name: lastName,
                Email: email,
                Phone: phone,
                Login_credentials: loginCredentials,
                department_id: departmentId,
                Password: password
            })
        });
        const result = await res.json();
        if (res.ok) {
            showToast(`Official ${firstName} registered successfully!`);
            document.getElementById('inlineRegisterForm').reset();
            switchTab('officials');
            loadOverviewStats();
        } else {
            alert('Registration failed: ' + (result.error || 'Unknown error'));
        }
    } catch (e) {
        console.error('Error registering official:', e);
        alert('An error occurred during registration.');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-check-circle"></i> Provision & Create Official Account';
    }
}

// 6. Field Workers Loader
async function loadWorkers() {
    const tbody = document.getElementById('workersTableBody');
    tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; padding: 24px; color: #94a3b8;"><i class="fas fa-spinner fa-spin"></i> Loading field workers...</td></tr>';

    try {
        const res = await fetch('/admin/api/workers');
        if (res.ok) {
            const data = await res.json();
            const workers = data.workers || [];

            if (workers.length === 0) {
                tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; padding: 32px; color: #94a3b8;">No field workers found. Add one above!</td></tr>';
                return;
            }

            tbody.innerHTML = workers.map(w => {
                const isBusy = (w.status === 'busy');
                const statusPill = isBusy
                    ? '<span class="status-pill status-pill-in-progress"><i class="fas fa-hammer"></i> Active Task</span>'
                    : '<span class="status-pill status-pill-resolved"><i class="fas fa-check"></i> Available</span>';

                const skills = [w.Skill_1, w.Skill_2, w.Skill_3, w.Skill_4].filter(Boolean).join(', ');

                return `
                    <tr>
                        <td style="font-weight: 700;">#${w.worker_id}</td>
                        <td style="font-weight: 600;">${escapeHtml(w.First_name)} ${escapeHtml(w.Last_name)}</td>
                        <td><span style="font-weight: 600; color: var(--primary-blue);">${escapeHtml(w.department_name || 'General')}</span></td>
                        <td>${escapeHtml(w.Phone)}</td>
                        <td style="font-size: 12.5px;">${escapeHtml(skills || 'General Maintenance')}</td>
                        <td>${statusPill}</td>
                        <td>${w.active_complaint_id ? `<span style="font-weight: 600;">Complaint #${w.active_complaint_id}</span>` : '<span style="color:#94a3b8;">None</span>'}</td>
                        <td>
                            <button class="btn-action-sm btn-action-danger" onclick="deleteWorker(${w.worker_id}, '${escapeHtml(w.First_name)}')">
                                <i class="fas fa-trash"></i> Remove
                            </button>
                        </td>
                    </tr>
                `;
            }).join('');
        }
    } catch (err) {
        console.error('Error loading workers:', err);
    }
}

function openAddWorkerModal() {
    document.getElementById('workerModal').classList.add('open');
}
function closeAddWorkerModal() {
    document.getElementById('workerModal').classList.remove('open');
}

async function submitAddWorker() {
    const firstName = document.getElementById('newWorkerFirstName').value.trim();
    const lastName = document.getElementById('newWorkerLastName').value.trim();
    const phone = document.getElementById('newWorkerPhone').value.trim();
    const department_id = document.getElementById('newWorkerDept').value;
    const skill1 = document.getElementById('newWorkerSkill1').value.trim();
    const skill2 = document.getElementById('newWorkerSkill2').value.trim();

    try {
        const res = await fetch('/admin/api/workers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                First_name: firstName,
                Last_name: lastName,
                Phone: phone,
                department_id: department_id,
                Skill_1: skill1,
                Skill_2: skill2
            })
        });
        const result = await res.json();
        if (res.ok) {
            showToast('Worker added successfully!');
            closeAddWorkerModal();
            loadWorkers();
            loadOverviewStats();
        } else {
            alert('Error: ' + (result.error || 'Failed to add worker'));
        }
    } catch (e) {
        console.error('Error adding worker:', e);
    }
}

async function deleteWorker(id, name) {
    if (!confirm(`Are you sure you want to remove worker ${name}?`)) return;
    try {
        const res = await fetch(`/admin/api/workers/${id}`, { method: 'DELETE', credentials: 'include' });
        if (res.ok) {
            showToast(`Worker ${name} removed`);
            loadWorkers();
            loadOverviewStats();
        }
    } catch (e) {
        console.error('Error removing worker:', e);
    }
}

// 7. Citizens Loader
async function loadCitizens() {
    const tbody = document.getElementById('citizensTableBody');
    tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 24px; color: #94a3b8;"><i class="fas fa-spinner fa-spin"></i> Loading citizens...</td></tr>';

    try {
        const res = await fetch('/admin/api/citizens');
        if (res.ok) {
            const data = await res.json();
            const citizens = data.citizens || [];
            document.getElementById('citizensCountBadge').textContent = `${citizens.length} Citizens Registered`;

            if (citizens.length === 0) {
                tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 32px; color: #94a3b8;">No citizens registered yet.</td></tr>';
                return;
            }

            tbody.innerHTML = citizens.map(c => {
                const dateStr = c.created_at ? new Date(c.created_at).toLocaleDateString('en-IN') : 'N/A';
                return `
                    <tr>
                        <td style="font-weight: 700;">#${c.user_id}</td>
                        <td style="font-weight: 600;">${escapeHtml(c.First_name)} ${escapeHtml(c.Last_name)}</td>
                        <td>${escapeHtml(c.Email)}</td>
                        <td>${escapeHtml(c.Phone)}</td>
                        <td>${escapeHtml(c.City || 'Indore')}, ${escapeHtml(c.State || 'MP')}</td>
                        <td><code>${escapeHtml(c.Pincode || '')}</code></td>
                        <td><span style="font-weight: 700; color: var(--primary-blue);">${c.total_complaints || 0}</span></td>
                        <td><span style="font-weight: 700; color: #047857;">${c.resolved_complaints || 0}</span></td>
                        <td style="font-size: 12px; color: var(--gray);">${dateStr}</td>
                    </tr>
                `;
            }).join('');
        }
    } catch (err) {
        console.error('Error loading citizens:', err);
    }
}

// 8. Departments & Categories Loader
async function loadDepartments() {
    const grid = document.getElementById('departmentsGrid');
    try {
        const res = await fetch('/admin/api/departments');
        if (res.ok) {
            const data = await res.json();
            const depts = data.departments || [];

            grid.innerHTML = depts.map(d => {
                const cats = (d.categories || []).map(cat => `
                    <span style="display: inline-block; padding: 3px 8px; background: #f1f5f9; font-size: 12px; color: var(--dark-gray); margin-right: 4px; margin-bottom: 4px;">
                        ${escapeHtml(cat.Name)}
                    </span>
                `).join('') || '<span style="color:#94a3b8; font-size: 12px;">No sub-categories</span>';

                return `
                    <div class="admin-card">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px;">
                            <div>
                                <span style="font-size: 11px; font-weight: 700; color: var(--gray); text-transform: uppercase;">ID: #${d.department_id}</span>
                                <h3 style="font-size: 17px; font-weight: 700; color: var(--primary-blue); margin-top: 2px;">${escapeHtml(d.Name)}</h3>
                            </div>

                        </div>
                        <div style="font-size: 12.5px; color: var(--gray); margin-bottom: 12px; line-height: 1.4;">
                            <i class="fas fa-phone-alt" style="margin-right: 6px; color: #10b981;"></i>${escapeHtml(d.Contact_info || 'Municipal Helpdesk')}
                        </div>
                        <div style="font-size: 12px; font-weight: 700; color: var(--dark-gray); margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px;">Grievance Categories</div>
                        <div>${cats}</div>
                    </div>
                `;
            }).join('');
        }
    } catch (err) {
        console.error('Error loading departments:', err);
    }
}

// 9. Citywide Appointments Loader for Admin
async function loadAdminAppointments() {
    const tbody = document.getElementById('adminAppointmentsBody');
    try {
        const res = await fetch('/admin/api/appointments');
        if (res.ok) {
            const data = await res.json();
            const appointments = data.appointments || [];

            // Update KPIs
            const total = appointments.length;
            const confirmed = appointments.filter(a => a.status === 'confirmed').length;
            const completed = appointments.filter(a => a.status === 'completed').length;
            const cancelled = appointments.filter(a => a.status === 'cancelled').length;

            document.getElementById('aptTotalKpi').textContent = total;
            document.getElementById('aptConfirmedKpi').textContent = confirmed;
            document.getElementById('aptCompletedKpi').textContent = completed;
            document.getElementById('aptCancelledKpi').textContent = cancelled;

            if (appointments.length === 0) {
                tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: #94a3b8; padding: 32px;">No citizen appointments booked yet.</td></tr>';
                return;
            }

            tbody.innerHTML = appointments.map(a => {
                const dateStr = new Date(a.appointment_date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
                const isCompleted = a.status === 'completed';
                const isCancelled = a.status === 'cancelled';
                const statusColor = isCompleted ? '#047857' : isCancelled ? '#b91c1c' : '#1d4ed8';
                const statusBg = isCompleted ? '#dcfce7' : isCancelled ? '#fee2e2' : '#dbeafe';

                return `
                    <tr>
                        <td>
                            <span style="font-family: monospace; font-weight: 700; background: #f1f5f9; padding: 2px 8px; border: 1px solid #cbd5e1; color: var(--primary-blue); font-size: 12px;">
                                ${escapeHtml(a.token_number)}
                            </span>
                        </td>
                        <td>
                            <div style="font-weight: 700; color: var(--dark-gray); font-size: 13.5px;">
                                ${escapeHtml(a.First_name)} ${escapeHtml(a.Last_name)}
                            </div>
                            <div style="font-size: 12px; color: var(--gray); margin-top: 2px;">
                                <i class="fas fa-phone-alt" style="margin-right: 4px;"></i>${escapeHtml(a.Phone || 'N/A')}
                            </div>
                        </td>
                        <td>
                            <span class="badge" style="background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; font-size: 12px;">
                                <i class="fas fa-building" style="margin-right: 4px;"></i>${escapeHtml(a.department_name)}
                            </span>
                        </td>
                        <td>
                            <div style="font-weight: 600; font-size: 13px; color: var(--dark-gray);">${dateStr}</div>
                            <div style="font-size: 11.5px; color: var(--gray);"><i class="fas fa-clock" style="margin-right: 4px;"></i>${escapeHtml(a.time_slot)}</div>
                        </td>
                        <td>
                            <div style="max-width: 240px; font-size: 12.5px; color: #334155; line-height: 1.4;">
                                ${escapeHtml(a.purpose || 'General Consultation')}
                            </div>
                        </td>
                        <td>
                            <span class="badge" style="background: ${statusBg}; color: ${statusColor}; font-weight: 700; text-transform: uppercase; font-size: 11px;">
                                ${escapeHtml(a.status)}
                            </span>
                        </td>
                        <td>
                            ${!isCompleted && !isCancelled ? `
                                <div style="display: flex; gap: 6px;">
                                    <button class="btn-action-sm btn-action-success" onclick="updateAdminAppointmentStatus(${a.appointment_id}, 'completed')" title="Mark Consultation Completed">Complete</button>
                                    <button class="btn-action-sm btn-action-danger" onclick="updateAdminAppointmentStatus(${a.appointment_id}, 'cancelled')" title="Cancel Appointment">Cancel</button>
                                </div>
                            ` : `
                                <span style="font-size: 12px; color: var(--gray);">No action</span>
                            `}
                        </td>
                    </tr>
                `;
            }).join('');
        } else {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: #ef4444; padding: 24px;">Failed to fetch appointments.</td></tr>';
        }
    } catch (err) {
        console.error('Error loading admin appointments:', err);
        tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: #ef4444; padding: 24px;">Error loading appointments.</td></tr>';
    }
}

async function updateAdminAppointmentStatus(id, status) {
    try {
        const res = await fetch(`/admin/api/appointments/${id}/status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status })
        });
        if (res.ok) {
            showToast(`Appointment status updated to ${status}`);
            loadAdminAppointments();
        } else {
            alert('Failed to update status');
        }
    } catch (e) {
        console.error(e);
        alert('Network error updating status');
    }
}

// Utility: Toast notification
function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'notification success';
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => portalMotion.dismiss(toast), 3500);
}

// Safe HTML escape helper
function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// ═══ EQUITY ANALYTICS ═══
async function loadEquityAnalytics() {
    try {
        const tbody = document.getElementById('equityTableBody');
        const alertsDiv = document.getElementById('silentWardAlerts');
        if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:2rem;"><i class="fas fa-spinner fa-spin"></i> Loading ward analytics...</td></tr>';

        const res = await fetch('/admin/api/equity-analytics', { credentials: 'include' });
        if (!res.ok) throw new Error('Failed to fetch equity analytics');
        const data = await res.json();

        const wards = data.wards || [];
        const silentWards = wards.filter(w => w.z_score < -1.0);
        const avgRI = wards.length ? (wards.reduce((s, w) => s + (w.reporting_intensity || 0), 0) / wards.length).toFixed(2) : '0';
        const maxRI = wards.length ? Math.max(...wards.map(w => w.reporting_intensity || 0)).toFixed(2) : '0';

        // Update KPIs
        const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
        setEl('eq-totalWards', wards.length);
        setEl('eq-silentWards', silentWards.length);
        setEl('eq-avgRI', avgRI);
        setEl('eq-maxRI', maxRI);

        // Silent ward alerts
        if (alertsDiv) {
            if (silentWards.length === 0) {
                alertsDiv.innerHTML = '<div style="background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);padding:1rem;color:#10b981;"><i class="fas fa-check-circle"></i> No silent wards detected. All wards have adequate reporting activity.</div>';
            } else {
                const alertHTML = silentWards.map(w => `
                    <div style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);padding:0.8rem 1rem;margin-bottom:0.5rem;display:flex;align-items:center;gap:1rem;">
                        <i class="fas fa-exclamation-triangle" style="color:#ef4444;font-size:1.2rem;"></i>
                        <div>
                            <strong>Ward ${w.ward_no} \u2014 Silent Ward Alert</strong><br>
                            <span style="font-size:0.82rem;color:var(--gray);">RI = ${(w.reporting_intensity||0).toFixed(2)} | Z-score = ${(w.z_score||0).toFixed(2)} | ${w.total_complaints || 0} complaints total</span>
                        </div>
                        <span class="status-pill status-pill-reported" style="margin-left:auto;">Proactive Inspection Needed</span>
                    </div>`).join('');
                alertsDiv.innerHTML = `<div style="margin-bottom:0.5rem;font-weight:600;color:#ef4444;"><i class="fas fa-bell"></i> ${silentWards.length} Silent Ward(s) Detected</div>${alertHTML}`;
            }
        }

        // Build table
        if (tbody) {
            if (wards.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:2rem;color:var(--gray);">No ward data available. Add ward_no to complaints.</td></tr>';
            } else {
                tbody.innerHTML = wards.sort((a, b) => (a.z_score || 0) - (b.z_score || 0)).map(w => {
                    const z = (w.z_score || 0).toFixed(2);
                    const ri = (w.reporting_intensity || 0).toFixed(2);
                    const isSilent = w.z_score < -1.0;
                    const isHot = w.z_score > 1.5;
                    const pillClass = isSilent ? 'status-pill-reported' : isHot ? 'status-pill-resolved' : 'status-pill-in-progress';
                    const statusText = isSilent ? '\uD83D\uDD34 Silent Ward' : isHot ? '\uD83D\uDFE2 High Activity' : '\uD83D\uDFE1 Normal';
                    return `<tr>
                        <td><strong>Ward ${w.ward_no}</strong></td>
                        <td>${w.total_complaints || 0}</td>
                        <td>${ri}</td>
                        <td><strong style="color:${isSilent?'#ef4444':isHot?'#10b981':'var(--dark-gray)'}">${z}</strong></td>
                        <td><span class="status-pill ${pillClass}">${statusText}</span></td>
                        <td><button class="btn-action-sm btn-action-primary" onclick="alert('Dispatch inspection team to Ward ${w.ward_no}')"><i class="fas fa-hard-hat"></i> Dispatch</button></td>
                    </tr>`;
                }).join('');
            }
        }
    } catch (err) {
        console.error('Equity analytics error:', err);
        const tbody = document.getElementById('equityTableBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:2rem;color:#ef4444;"><i class="fas fa-exclamation-circle"></i> Failed to load ward analytics. Ensure /admin/api/equity-analytics is working.</td></tr>';
    }
}
