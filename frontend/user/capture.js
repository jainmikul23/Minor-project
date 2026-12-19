let stream;

const gpsButton = document.getElementById('issue-gps');
const removeGps = document.getElementById('remove-gps');
const gpsStatus = document.getElementById('location-display');
const issueLat = document.getElementById('photo-lat');
const issueLng = document.getElementById('photo-lng');
let locationRequest = 0;

function clearIssueLocation() {
    locationRequest++;
    issueLat.value = issueLng.value = '';
    gpsButton.disabled = false;
    removeGps.hidden = true;
    gpsStatus.textContent = 'Use GPS at the issue site, or enter the address below.';
}

async function requestIssueLocation() {
    if (gpsButton.disabled) return;
    clearIssueLocation();
    const request = locationRequest;
    gpsButton.disabled = true;
    removeGps.hidden = false;
    gpsStatus.textContent = 'Finding your location…';
    try {
        const coords = await readDeviceLocation();
        if (request !== locationRequest) return;
        issueLat.value = coords.latitude.toFixed(6);
        issueLng.value = coords.longitude.toFixed(6);
        gpsStatus.textContent = locationSummary(coords) + '. Check the address below.';
    } catch (error) {
        if (request !== locationRequest) return;
        gpsStatus.textContent = error.message + ' You can still enter the address manually.';
        removeGps.hidden = true;
    } finally {
        if (request === locationRequest) gpsButton.disabled = false;
    }
}

gpsButton.onclick = requestIssueLocation;
removeGps.onclick = clearIssueLocation;
gpsButton.form.addEventListener('reset', clearIssueLocation);
gpsButton.form.addEventListener('submit', event => {
    if (!gpsButton.disabled) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    gpsStatus.textContent = 'Waiting for GPS. Select Remove location to continue without it.';
    removeGps.focus();
}, true);

// Keep the captured frame visible when the camera stops.
function stopPreview() {
    stream?.getTracks().forEach(track => track.stop());
    document.getElementById('cameraPreview').style.display = 'none';
    document.getElementById('captureBtn').style.display = 'none';
    document.getElementById('openCamBtn').disabled = false;
    document.getElementById('capturedImage').style.display =
        document.getElementById('issue-photo').value ? 'block' : 'none';
}
document.getElementById('report-issue-form').addEventListener('reset', () => {
    stopPreview();
    document.getElementById('capturedImage').style.display = 'none';
});
window.addEventListener('pagehide', stopPreview);

async function startCamera() {
    const video = document.getElementById("cameraPreview");
    const captureBtn = document.getElementById("captureBtn");
    try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (document.getElementById('report-issue-modal').style.display !== 'block') {
            stopPreview();
            return;
        }
        document.getElementById('capturedImage').style.display = 'none';
        document.getElementById('openCamBtn').disabled = true;
        video.srcObject = stream;
        video.style.display = "block";
        captureBtn.style.display = "inline-block";

        if (!document.getElementById('photo-lat').value) requestIssueLocation();
    } catch (err) {
        alert("Camera access denied or unavailable");
    }
}

// Capture photo
function capturePhoto() {
    const video = document.getElementById("cameraPreview");
    const canvas = document.getElementById("capturedImage");
    const hiddenInput = document.getElementById("issue-photo");

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0);

    const base64Image = canvas.toDataURL("image/jpeg");
    hiddenInput.value = base64Image;

    // Detect face in the captured image (if supported by browser)
    try {
        const faceInput = document.getElementById('photo-has-face');
        if ('FaceDetector' in window) {
            // Use the native FaceDetector API when available
            createImageBitmap(canvas).then(bitmap => {
                const detector = new FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
                detector.detect(bitmap).then(faces => {
                    const hasFace = Array.isArray(faces) && faces.length > 0;
                    if (faceInput) faceInput.value = hasFace ? 'true' : 'false';
                    console.log('FaceDetector result:', hasFace);
                }).catch(err => {
                    console.warn('FaceDetector detection failed:', err);
                    if (faceInput) faceInput.value = '';
                });
            }).catch(err => {
                console.warn('createImageBitmap failed:', err);
                if (faceInput) faceInput.value = '';
            });
        } else {
            // Fallback: not supported — leave value empty so backend can decide
            if (faceInput) faceInput.value = '';
            console.log('FaceDetector API not supported in this browser');
        }
    } catch (e) {
        console.warn('Face detection error:', e);
    }

    // stop camera
    stopPreview();

    alert("Photo Captured!");
}

// ═══ DUPLICATE DETECTION & COMMUNITY VALIDATION ═══
let _duplicateComplaintId = null;
let _userLat = null, _userLng = null;
let _pendingSubmitCallback = null;

// Hook into the submit-complaint-btn to check for duplicates first
(function hookDuplicateCheck() {
    function tryHook() {
        const submitBtn = document.getElementById('submit-complaint-btn');
        if (!submitBtn) return;

        // Store original onclick
        const originalOnClick = submitBtn.onclick;

        submitBtn.onclick = async function(e) {
            if (submitBtn.disabled || _pendingSubmitCallback) return;
            const latEl = document.getElementById('photo-lat');
            const lngEl = document.getElementById('photo-lng');
            const catEl = document.getElementById('issue-category');

            if (latEl && lngEl && latEl.value && lngEl.value) {
                e.preventDefault();
                e.stopImmediatePropagation();
                _userLat = parseFloat(latEl.value);
                _userLng = parseFloat(lngEl.value);
                const category = catEl ? catEl.value : '';
                // Store the original action to call after modal decision
                _pendingSubmitCallback = function() {
                    if (originalOnClick) originalOnClick.call(submitBtn, e);
                };
                submitBtn.disabled = true;
                submitBtn.setAttribute('aria-busy', 'true');
                try {
                    await checkForDuplicates(_userLat, _userLng, category);
                } finally {
                    if (!submitBtn.form.hasAttribute('aria-busy')) {
                        submitBtn.disabled = false;
                        submitBtn.removeAttribute('aria-busy');
                    }
                }
            } else {
                // No lat/lng — just proceed normally
                if (originalOnClick) originalOnClick.call(submitBtn, e);
            }
        };
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', tryHook);
    } else {
        tryHook();
    }
})();

async function checkForDuplicates(lat, lng, category) {
    try {
        const res = await fetch('/complaints/check-duplicates', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ latitude: lat, longitude: lng, category })
        });

        if (!res.ok) {
            if (_pendingSubmitCallback) { _pendingSubmitCallback(); _pendingSubmitCallback = null; }
            return;
        }

        const data = await res.json();

        if (data.duplicates && data.duplicates.length > 0) {
            const dup = data.duplicates[0];
            _duplicateComplaintId = dup.complaint_id || dup.id;

            const detailsDiv = document.getElementById('duplicateDetails');
            if (detailsDiv) {
                detailsDiv.innerHTML = `
                    <div style="margin-bottom:0.5rem;"><strong>Issue:</strong> ${dup.description ? dup.description.substring(0, 100) + '...' : 'Similar civic issue'}</div>
                    <div style="margin-bottom:0.5rem;"><strong>Category:</strong> ${dup.category || category}</div>
                    <div style="margin-bottom:0.5rem;"><strong>Filed:</strong> ${dup.created_at ? new Date(dup.created_at).toLocaleDateString('en-IN') : 'Recently'}</div>
                    <div style="margin-bottom:0.5rem;"><strong>Status:</strong> <span style="color:#f59e0b;font-weight:600;">${dup.status || 'Pending'}</span></div>
                    <div style="margin-bottom:0.5rem;"><strong>Community confirmations:</strong> ${dup.confirmations_count || 0}</div>
                    <div><strong>Distance:</strong> ~${Math.round((dup.distance_meters || 0))} metres away</div>
                `;
            }

            const modal = document.getElementById('duplicateModal');
            if (modal) {
                modal.classList.remove('hidden');
                modal.style.display = 'flex';
            }
        } else {
            // No duplicates — proceed with original submit
            if (_pendingSubmitCallback) { _pendingSubmitCallback(); _pendingSubmitCallback = null; }
        }
    } catch (err) {
        console.warn('Duplicate check failed, submitting normally:', err);
        if (_pendingSubmitCallback) { _pendingSubmitCallback(); _pendingSubmitCallback = null; }
    }
}

async function confirmExistingComplaint() {
    if (!_duplicateComplaintId) return;

    try {
        const {latitude: userLat, longitude: userLng} = await readDeviceLocation();
        const res = await fetch(`/complaints/${_duplicateComplaintId}/confirm`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ user_latitude: userLat, user_longitude: userLng })
        });

        const data = await res.json();

        if (res.ok) {
            // Close modal WITHOUT triggering pending form submit
            const modal = document.getElementById('duplicateModal');
            if (modal) {
                modal.style.display = 'none';
                modal.classList.add('hidden');
            }
            _pendingSubmitCallback = null;
            _duplicateComplaintId = null;

            const toast = document.createElement('div');
            toast.style.cssText = 'position:fixed;bottom:2rem;right:2rem;z-index:99999;background:var(--navy);color:#fff;padding:1rem 1.5rem;font-weight:600;';
            toast.innerHTML = '<i class="fas fa-check-circle"></i> Issue confirmed! This helps prioritise the fix.';
            document.body.appendChild(toast);
            setTimeout(() => portalMotion.dismiss(toast), 4000);
        } else {
            alert(data.message || 'Could not confirm. You may be too far from the issue location.');
        }
    } catch (err) {
        alert(err.message || 'Confirmation failed. Please try again.');
        console.error(err);
    }
}

function closeDuplicateModal() {
    const modal = document.getElementById('duplicateModal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.add('hidden');
    }
    // User chose "File New Complaint" — invoke the pending submit
    if (_pendingSubmitCallback) {
        const cb = _pendingSubmitCallback;
        _pendingSubmitCallback = null;
        cb();
    }
}

function showToast(message, type) {
    const colors = {
        success: 'var(--navy)',
        error: 'var(--navy)',
        info: 'var(--navy)'
    };
    const toast = document.createElement('div');
    toast.style.cssText = `position:fixed;bottom:2rem;right:2rem;z-index:99999;background:${colors[type] || colors.info};color:#fff;padding:1rem 1.5rem;font-weight:600;`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => portalMotion.dismiss(toast), 4000);
}

async function quickConfirm(complaintId) {
    try {
        const {latitude: lat, longitude: lng} = await readDeviceLocation();
        const res = await fetch(`/complaints/${complaintId}/confirm`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ user_latitude: lat, user_longitude: lng })
        });
        const data = await res.json();
        if (res.ok) {
            showToast('Issue confirmed! This helps prioritise the fix.', 'success');
        } else {
            showToast(data.message || 'Could not confirm issue.', 'error');
        }
    } catch (err) {
        showToast(err.message || 'Confirmation failed. Please try again.', 'error');
    }
}

// Check for complaint submission success in URL
(function checkComplaintSubmissionURL() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('complaintSuccess') === '1') {
        const complaintId = urlParams.get('complaintId');
        setTimeout(() => {
            const msg = `Complaint #${complaintId || ''} successfully filed and routed to Municipal Field Team! Priority Score calculated.`;
            if (typeof showToast === 'function') {
                showToast(msg, 'success');
            } else if (typeof showNotification === 'function') {
                showNotification(msg, 'success');
            }
            const newUrl = window.location.pathname;
            window.history.replaceState({}, document.title, newUrl);
            if (typeof loadUserComplaints === 'function') loadUserComplaints();
            const el = document.getElementById('all-complaints-container');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 400);
    }
})();
