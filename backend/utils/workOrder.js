const db = require('../database/dbConnect');

class WorkOrderError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function requireState(condition, message, status = 409) {
    if (!condition) throw new WorkOrderError(status, message);
}

// Always lock the complaint first. Verification, proof replacement and
// reassignment must agree on the current worker and commit together.
async function changeWorkOrder(res, id, change) {
    let connection;
    try {
        requireState(['number', 'string'].includes(typeof id) && /^[1-9]\d*$/.test(id), 'Invalid complaint ID.', 400);
        connection = await db.promise().getConnection();
        await connection.beginTransaction();
        const [[complaint]] = await connection.query(
            'SELECT * FROM Complaint WHERE complaint_id = ? FOR UPDATE', [id]);
        requireState(complaint, 'Complaint not found.', 404);
        const [[assignment]] = await connection.query(
            'SELECT * FROM assignment WHERE complaint_id = ? ORDER BY assignment_id DESC LIMIT 1 FOR UPDATE', [id]);
        const result = await change(connection, complaint, assignment);
        await connection.commit();
        return res.status(200).json({success:true, ...result});
    } catch (err) {
        if (connection) await connection.rollback().catch(() => {});
        const expected = err instanceof WorkOrderError;
        if (!expected) console.error('Work order update failed', err.code);
        const message = expected ? err.message : 'Could not update this work order. Please try again.';
        return res.status(expected ? err.status : 500).json({success:false, error:message, message});
    } finally {
        connection?.release();
    }
}

const resetProof = `resolution_otp = NULL, otp_verified_at = NULL, resolved_at = NULL,
    proof_submitted_at = NULL, proof_submitted_by = NULL, proof_imageUrl = NULL,
    proof_latitude = NULL, proof_longitude = NULL, proof_distance_meters = NULL`;

function pending(row) {
    return Boolean(/^\d{6}$/.test(row.resolution_otp) && !row.otp_verified_at && row.proof_submitted_at &&
        row.proof_imageUrl && row.proof_submitted_by && row.assignment_status === 'in-progress' &&
        String(row.worker_id) === String(row.proof_submitted_by) &&
        row.status === 'in-progress' && !row.resolved_at);
}

// Only call ownerView on rows constrained to the authenticated citizen.
function staffView(row) {
    const {resolution_otp, ...safe} = row;
    safe.otp_pending = pending(row);
    // Legacy uploads disclosed the code to the worker. Require fresh proof
    // instead of accepting those codes as evidence of citizen consent.
    if (row.status === 'resolved' && row.assignment_status === 'in-progress' &&
        row.proof_submitted_at && !row.otp_verified_at) {
        safe.status = 'in-progress';
        safe.resolved_at = null;
    }
    return safe;
}

function ownerView(row) {
    const safe = staffView(row);
    if (safe.otp_pending) safe.resolution_otp = row.resolution_otp;
    return safe;
}

module.exports = {changeWorkOrder, requireState, resetProof, staffView, ownerView, pending};
