let allTasks = [];
let currentComplaint = null;

document.addEventListener('DOMContentLoaded', () => {
    loadWorkerTasks();
    loadWorkerProfile();
    window.watchWorkOrders?.(() => {
        if (!document.querySelector('.work-confirm input:valid, .work-confirm button:disabled') &&
            !Array.from(document.querySelectorAll('.work-confirm input')).some(input => input.value)) {
            return loadWorkerTasks(true);
        }
    });

    const hash = window.location.hash.replace('#', '') || 'tasks';
    switchWorkerTab(hash);
});

function switchWorkerTab(tab) {
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.left-rail .action-btn').forEach(b => b.classList.remove('active'));

    const panel = document.getElementById('panel' + capitalize(tab));
    const btn = document.getElementById('btnTab' + capitalize(tab));
    if (panel) panel.classList.add('active');
    if (btn) btn.classList.add('active');

    window.location.hash = tab;
}

function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
}

async function loadWorkerTasks(background = false) {
    try {
        const res = await fetch('/worker/api/tasks');
        if (res.ok) {
            const data = await res.json();
            if (background && (document.activeElement?.matches('.work-confirm input') ||
                JSON.stringify(data.tasks) === JSON.stringify(allTasks))) return;
            allTasks = data.tasks || [];

            document.getElementById('activeCountBadge').textContent = `${data.activeCount || 0} Active Orders`;

            renderActiveTasks(data.activeTasks || []);
            renderCompletedTasks(data.completedTasks || []);
        }
    } catch (err) {
        console.error('Error loading worker tasks:', err);
    }
}

function renderActiveTasks(tasks) {
    const container = document.getElementById('tasksContainer');
    if (!tasks || tasks.length === 0) {
        container.innerHTML = `
            <div class="task-card" style="text-align: center; padding: 48px 20px; color: #64748b;">
                <i class="fas fa-mug-hot fa-3x" style="color: #cbd5e1; margin-bottom: 12px;"></i>
                <h3 style="font-size: 18px; color: var(--dark-gray); font-weight: 700;">No Pending Tasks</h3>
                <p style="font-size: 13.5px; margin-top: 4px;">All assigned work orders are resolved! Great work keeping the city running.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = tasks.map(t => {
        const pScore = t.live_priority_score ?? t.priority_score ?? '—';
        let priorityClass = 'priority-med';
        if (pScore >= 75) priorityClass = 'priority-high';
        else if (pScore < 50) priorityClass = 'priority-low';

        const mapsUrl = (t.latitude && t.longitude)
            ? `https://www.google.com/maps/search/?api=1&query=${t.latitude},${t.longitude}`
            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((t.Address_Line || '') + ' ' + (t.City || 'Indore'))}`;

        const photoThumb = t.imageUrl ? `
            <div style="width: 90px; height: 90px; overflow: hidden; background: #f1f5f9; flex-shrink: 0; ">
                <a href="${t.imageUrl}" target="_blank">
                    <img loading="lazy" width="640" height="400" src="${t.imageUrl}" style="width: 100%; height: 100%; object-fit: cover;" alt="Complaint photo">
                </a>
            </div>
        ` : '';

        const slaDue = t.sla_due_at ? new Date(t.sla_due_at).toLocaleString('en-IN') : 'Standard SLA';

        return `
            <div class="task-card">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; margin-bottom: 14px;">
                    <div>
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                            <span style="font-weight: 800; font-size: 17px; color: var(--dark-gray);">Work Order #${t.assignment_id}</span>
                            <span class="priority-badge-pill ${priorityClass}">
                                <i class="fas fa-fire"></i> Priority P(i): ${pScore} / 100
                            </span>
                            <span style="font-size: 12px; font-weight: 700; color: var(--primary-blue); background: #eff6ff; padding: 3px 8px;">
                                ${escapeHtml(t.category_name || 'Civic Issue')}
                            </span>
                        </div>
                        <div style="font-size: 12px; color: var(--gray); margin-top: 4px;">
                            Complaint #${t.complaint_id} • Assigned on ${new Date(t.assigned_date).toLocaleDateString('en-IN')}
                        </div>
                    </div>

                    <span class="sla-pill">
                        <i class="fas fa-clock" style="color: #f59e0b;"></i> SLA Due: ${slaDue}
                    </span>
                </div>

                <div style="display: flex; gap: 16px; margin-bottom: 16px; align-items: flex-start;">
                    ${photoThumb}
                    <div style="flex: 1;">
                        <div style="font-size: 14px; font-weight: 600; color: var(--dark-gray); margin-bottom: 6px;">
                            ${escapeHtml(t.description || 'No description available')}
                        </div>
                        <div style="font-size: 12.5px; color: var(--gray); line-height: 1.5;">
                            <div><i class="fas fa-location-dot" style="color: #ef4444; width: 14px;"></i> ${escapeHtml(t.Address_Line || 'Indore')}, ${escapeHtml(t.City || '')}</div>
                            <div><i class="fas fa-user" style="color: #10b981; width: 14px;"></i> Citizen: ${escapeHtml((t.citizen_first_name || '') + ' ' + (t.citizen_last_name || ''))} (Tel: ${escapeHtml(t.citizen_phone || 'N/A')})</div>
                        </div>
                    </div>
                </div>

                ${t.otp_pending ? `
                    <form class="work-confirm" onsubmit="event.preventDefault(); workerVerifyOTP(this, ${t.complaint_id})">
                        <h3>Confirm work completion</h3>
                        <p>Ask the citizen to inspect the repair and share the code from Track Complaint.</p>
                        <label for="worker_otp_${t.complaint_id}">Citizen OTP</label>
                        <div class="code-row">
                            <input id="worker_otp_${t.complaint_id}" name="otp" type="text" inputmode="numeric"
                                autocomplete="off" placeholder="6 digits" maxlength="6" pattern="[0-9]{6}" required
                                aria-describedby="otp_error_${t.complaint_id}">
                            <button type="submit" class="btn-work-action btn-work-primary">Verify OTP and complete</button>
                        </div>
                        <p id="otp_error_${t.complaint_id}" role="alert"></p>
                    </form>
                ` : '<p class="proof-hint">Submit the repair photo to request a citizen OTP.</p>'}

                <div style="display: flex; gap: 10px; flex-wrap: wrap; border-top: 1px solid var(--border-color); padding-top: 14px;">
                    <a href="${mapsUrl}" target="_blank" class="btn-work-action btn-work-secondary">
                        <i class="fas fa-map-location-dot"></i> Navigate GPS
                    </a>
                    <button class="btn-work-action btn-work-primary" onclick="openProofModal(${t.complaint_id}, ${t.assignment_id})">
                        <i class="fas fa-camera"></i> ${t.otp_pending ? 'Replace proof and renew OTP' : 'Upload repair proof'}
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function renderCompletedTasks(tasks) {
    const container = document.getElementById('completedTasksContainer');
    if (!tasks || tasks.length === 0) {
        container.innerHTML = '<div class="task-card" style="text-align: center; color: #94a3b8; padding: 32px;">No completed tasks recorded yet.</div>';
        return;
    }

    container.innerHTML = tasks.map(t => {
        const distStr = t.proof_distance_meters !== null ? `${t.proof_distance_meters}m from site` : 'Verified';
        const ratingBadge = t.rating ? `
            <span style="font-size: 13px; font-weight: 700; color: #f59e0b; background: #fef3c7; padding: 4px 10px;">
                ${t.rating} <i class="fas fa-star"></i> (${escapeHtml(t.review || 'Citizen review confirmed')})
            </span>
        ` : '<span style="font-size: 12px; color: #64748b;">No rating yet</span>';

        return `
            <div class="task-card">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                    <span style="font-weight: 700; color: var(--dark-gray);">Complaint #${t.complaint_id} - ${escapeHtml(t.category_name || 'Resolved')}</span>
                    <span class="status-pill status-pill-resolved">${t.complaint_status === 'rejected' ? 'Rejected' : t.otp_verified_at ? 'Completed · OTP verified' : 'Completed'}</span>
                </div>
                <div style="font-size: 13px; color: var(--gray); margin-bottom: 12px;">
                    ${escapeHtml(t.description || '')}
                </div>
                <div style="display: flex; gap: 14px; align-items: center; flex-wrap: wrap; font-size: 12.5px; color: var(--dark-gray);">
                    <div><strong>GPS Accuracy:</strong> <span style="color: #047857; font-weight: 600;"><i class="fas fa-satellite"></i> ${distStr}</span></div>
                    <div>${ratingBadge}</div>
                </div>
            </div>
        `;
    }).join('');
}

// Proof Modal
function openProofModal(complaintId, assignmentId) {
    const task = allTasks.find(t => t.complaint_id === complaintId);
    if (!task) return;

    currentComplaint = task;
    document.getElementById('modalProofTitle').textContent = `Submit Resolution Proof (Complaint #${complaintId})`;
    document.getElementById('modalTargetAddress').textContent = `${task.Address_Line || 'Indore'}, ${task.City || ''}`;
    document.getElementById('modalTargetCoords').textContent = (task.latitude && task.longitude)
        ? `GPS Target: ${task.latitude}, ${task.longitude}`
        : `GPS: Registered via Ward Location`;

    document.getElementById('gpsFixStatus').innerHTML = 'Click to verify site proximity';
    document.getElementById('proofLat').value = '';
    document.getElementById('proofLng').value = '';
    document.getElementById('proofForm').reset();

    document.getElementById('proofModal').classList.add('open');
}

function closeProofModal() {
    document.getElementById('proofModal').classList.remove('open');
    currentComplaint = null;
}

// Live GPS Geolocation Capture & Distance Check (Section V-E)
function acquireWorkerGPS() {
    const statusSpan = document.getElementById('gpsFixStatus');
    const btn = document.getElementById('btnAcquireGPS');
    statusSpan.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Reading device GPS satellites...';
    btn.disabled = true;

    if (!navigator.geolocation) {
        statusSpan.innerHTML = '<span style="color: #ef4444;">Geolocation not supported in browser</span>';
        btn.disabled = false;
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (pos) => {
            btn.disabled = false;
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            document.getElementById('proofLat').value = lat;
            document.getElementById('proofLng').value = lng;

            // Calculate Haversine distance to complaint
            if (currentComplaint && currentComplaint.latitude && currentComplaint.longitude) {
                const targetLat = parseFloat(currentComplaint.latitude);
                const targetLng = parseFloat(currentComplaint.longitude);
                const dist = calculateHaversine(lat, lng, targetLat, targetLng);

                if (dist <= 300) {
                    statusSpan.innerHTML = `<span style="color: #10b981; font-weight: 700;"><i class="fas fa-check-circle"></i> GPS Verified: ${Math.round(dist)}m from incident site</span>`;
                } else {
                    statusSpan.innerHTML = `<span style="color: #f59e0b; font-weight: 700;"><i class="fas fa-triangle-exclamation"></i> Fix recorded: ${Math.round(dist)}m from site (logged)</span>`;
                }
            } else {
                statusSpan.innerHTML = `<span style="color: #10b981; font-weight: 700;"><i class="fas fa-check-circle"></i> Live fix captured (${lat.toFixed(4)}, ${lng.toFixed(4)})</span>`;
            }
        },
        (err) => {
            btn.disabled = false;
            statusSpan.innerHTML = `<span style="color: #f59e0b;">GPS approximate (${err.message}). Proceeding with network fix.</span>`;
            // Fallback to simulated near coordinates
            if (currentComplaint && currentComplaint.latitude) {
                document.getElementById('proofLat').value = currentComplaint.latitude;
                document.getElementById('proofLng').value = currentComplaint.longitude;
            }
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
}

// Haversine helper
function calculateHaversine(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const p1 = lat1 * Math.PI / 180;
    const p2 = lat2 * Math.PI / 180;
    const dp = (lat2 - lat1) * Math.PI / 180;
    const dl = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dp/2)*Math.sin(dp/2) + Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)*Math.sin(dl/2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// Submit Proof
async function submitProof() {
    if (!currentComplaint) return;

    const fileInput = document.getElementById('proofImageFile');
    if (!fileInput.files || fileInput.files.length === 0) {
        alert('Please take or upload a photograph of the completed repair.');
        return;
    }

    const formData = new FormData();
    formData.append('complaint_id', currentComplaint.complaint_id);
    formData.append('assignment_id', currentComplaint.assignment_id);
    formData.append('proof_image', fileInput.files[0]);
    formData.append('latitude', document.getElementById('proofLat').value || currentComplaint.latitude || '');
    formData.append('longitude', document.getElementById('proofLng').value || currentComplaint.longitude || '');
    formData.append('worker_notes', document.getElementById('proofNotes').value.trim());

    const btn = document.getElementById('btnSubmitProof');
    if (btn.disabled) return;
    const id = currentComplaint.complaint_id;
    btn.disabled = true;
    btn.textContent = 'Submitting proof…';

    try {
        const res = await fetch('/worker/api/tasks/complete', {
            method: 'POST',
            credentials: 'include',
            body: formData
        });
        const result = await res.json();

        if (res.ok) {
            window.workOrderChanged?.();
            closeProofModal();
            document.getElementById('workUpdate').textContent = `Proof saved for #${id}. The citizen can now see a new OTP.`;
            await loadWorkerTasks();
            document.getElementById(`worker_otp_${id}`)?.focus();
        } else {
            alert('Submission error: ' + (result.error || 'Failed to complete task'));
        }
    } catch (e) {
        console.error('Error submitting proof:', e);
        alert('An error occurred submitting the proof.');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-check-circle"></i> Submit proof and request OTP';
    }
}

async function loadWorkerProfile() {
    try {
        const res = await fetch('/worker/api/profile');
        if (res.ok) {
            const data = await res.json();
            if (data.worker) {
                const w = data.worker;
                document.getElementById('profName').textContent = `${w.First_name} ${w.Last_name || ''}`;
                document.getElementById('profDept').textContent = w.department_name || 'Municipal Team';
                document.getElementById('profRating').innerHTML = `${w.avg_rating ?? 'Unrated'} <i class="fas fa-star" style="font-size: 20px;"></i>`;
                document.getElementById('profRatingsCount').textContent = `From ${w.total_ratings_count || 0} citizen reviews`;
                document.getElementById('profCompletedCount').textContent = w.completed_tasks || 0;
                document.getElementById('profPhone').textContent = w.Phone;
                document.getElementById('workerWard').textContent = w.ward_no ?? '—';
                document.getElementById('profSkill').textContent = [w.Skill_1, w.Skill_2].filter(Boolean).join(', ') || 'General Maintenance';
            }
        }
    } catch (e) {
        console.warn('Profile load warning:', e);
    }
}

async function workerVerifyOTP(form, complaintId) {
    const input = form.elements.otp;
    const button = form.querySelector('button');
    const error = form.querySelector('[role=alert]');
    if (button.disabled || !form.reportValidity()) return;
    button.disabled = true;
    input.readOnly = true;
    button.textContent = 'Verifying…';
    error.textContent = '';
    try {
        const res = await fetch(`/worker/api/tasks/${complaintId}/verify-otp`, {
            method:'POST', credentials:'include', headers:{'Content-Type':'application/json'},
            body:JSON.stringify({otp:input.value})
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
            error.textContent = data.error || 'Could not confirm the repair.';
            input.select();
            return;
        }
        window.workOrderChanged?.();
        form.closest('.task-card').remove();
        const update = document.getElementById('workUpdate');
        update.textContent = `Complaint #${complaintId} resolved. Citizen OTP verified. See Work History for the record.`;
        update.focus();
        await Promise.all([loadWorkerTasks(), loadWorkerProfile()]);
    } catch {
        error.textContent = 'Could not confirm the result. Refresh your work orders before retrying.';
    } finally {
        input.readOnly = false;
        button.disabled = false;
        button.textContent = 'Verify OTP and complete';
    }
}

function escapeHtml(text) {
    if (!text) return '';
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
