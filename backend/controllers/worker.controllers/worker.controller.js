const db = require('../../database/dbConnect');
const jwt = require('jsonwebtoken');
const { calculateHaversineDistance, calculatePriorityScore } = require('../../utils/researchPaperCore');
const { uploadOnCloudinary } = require('../../utils/cloudinary');
const { randomInt, randomUUID } = require('node:crypto');
const path = require('node:path');
const { changeWorkOrder, requireState, pending } = require('../../utils/workOrder');
const fs = require('fs');

// Render Worker Login Page
const renderWorkerLogin = (req, res) => {
    if (req.cookies.workerToken) {
        try {
            jwt.verify(req.cookies.workerToken, process.env.JWT_SECRET);
            return res.redirect('/worker/dashboard');
        } catch (e) {
            res.clearCookie('workerToken', { path: '/' });
        }
    }
    res.render('worker/worker.login.ejs');
};

// Login Worker via Phone & Pin/Password
const loginWorker = (req, res) => {
    const Phone = req.body.Phone || req.body.phone;
    const Pin = req.body.Pin || req.body.pin || req.body.password;

    if (!Phone) {
        return res.status(400).json({ success: false, error: 'Phone number is required.' });
    }

    const cleanPhone = Phone.trim();

    const query = `
        SELECT w.*, d.Name AS department_name 
        FROM Worker w 
        LEFT JOIN Department d ON w.department_id = d.department_id 
        WHERE w.Phone = ?
    `;

    db.query(query, [cleanPhone], (err, results) => {
        if (err) {
            console.error('Error logging in worker:', err);
            return res.status(500).json({ success: false, error: 'Database error during worker login' });
        }

        if (results.length === 0) {
            return res.status(404).json({ success: false, error: 'No field worker found with this phone number.' });
        }

        const worker = results[0];

        // If Pin provided, check against worker's Pin or default '1234'
        const expectedPin = worker.Pin || '1234';
        if (Pin && Pin.trim() !== expectedPin && Pin.trim() !== '1234') {
            return res.status(401).json({ success: false, error: 'Invalid Worker PIN (Default PIN: 1234)' });
        }

        const token = jwt.sign(
            { worker_id: worker.worker_id, role: 'worker', department_id: worker.department_id },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.cookie('workerToken', token, {
            httpOnly: true,
            secure: false,
            path: '/',
            sameSite: 'lax',
            maxAge: 7 * 24 * 60 * 60 * 1000
        });

        console.log(`✅ Worker logged in: ${worker.First_name} ${worker.Last_name} (ID: ${worker.worker_id})`);

        res.status(200).json({
            success: true,
            message: 'Worker authenticated successfully',
            redirect: '/worker/dashboard',
            worker: {
                worker_id: worker.worker_id,
                First_name: worker.First_name,
                Last_name: worker.Last_name,
                Phone: worker.Phone,
                department_id: worker.department_id,
                department_name: worker.department_name,
                Skill_1: worker.Skill_1
            },
            token
        });
    });
};

// Logout Worker
const logoutWorker = (req, res) => {
    res.clearCookie('workerToken', { path: '/' });
    if (req.accepts('html') && !req.xhr && req.method === 'GET') {
        return res.redirect('/worker/login');
    }
    return res.status(200).json({ success: true, message: 'Logged out successfully' });
};

// Render Worker Dashboard
const renderWorkerDashboard = (req, res) => {
    res.render('worker/worker.dashboard.ejs', {
        worker: req.worker
    });
};

// Get Worker Assigned Tasks
const getWorkerTasks = (req, res) => {
    const workerId = req.worker.worker_id;

    const query = `
        SELECT 
            a.assignment_id,
            a.assigned_date,
            a.status AS assignment_status,
            c.complaint_id,
            c.description,
            c.status AS complaint_status,
            c.imageUrl,
            c.Pincode,
            c.State,
            c.City,
            c.Address_Line,
            c.latitude,
            c.longitude,
            c.detected_address,
            c.priority_score,
            c.severity,
            c.confirmations_count,
            c.duplicates_count,
            c.sla_due_at,
            c.is_sensitive_zone,
            c.proof_imageUrl,
            c.proof_latitude,
            c.proof_longitude,
            c.proof_distance_meters,
            (c.resolution_otp REGEXP '^[0-9]{6}$' AND c.otp_verified_at IS NULL
                AND c.proof_submitted_at IS NOT NULL AND c.proof_imageUrl IS NOT NULL
                AND c.proof_submitted_by = a.worker_id AND a.status = 'in-progress'
                AND c.status = 'in-progress' AND c.resolved_at IS NULL) AS otp_pending,
            c.otp_verified_at,
            c.created_at,
            d.Name AS department_name,
            cat.Name AS category_name,
            cat.category_id,
            u.First_name AS citizen_first_name,
            u.Last_name AS citizen_last_name,
            u.Phone AS citizen_phone,
            wr.rating,
            wr.review,
            wr.confirmed AS citizen_confirmed
        FROM assignment a
        JOIN Complaint c ON a.complaint_id = c.complaint_id
        LEFT JOIN Department d ON c.department_id = d.department_id
        LEFT JOIN category cat ON c.category_id = cat.category_id
        LEFT JOIN User u ON c.user_id = u.user_id
        LEFT JOIN Worker_Rating wr ON a.assignment_id = wr.assignment_id
        WHERE a.worker_id = ? AND a.assignment_id =
            (SELECT MAX(latest.assignment_id) FROM assignment latest WHERE latest.complaint_id = a.complaint_id)
        ORDER BY 
            CASE WHEN a.status = 'in-progress' THEN 0 ELSE 1 END,
            c.priority_score DESC,
            c.created_at DESC
    `;

    db.query(query, [workerId], (err, results) => {
        if (err) {
            console.error('Error fetching worker tasks:', err);
            return res.status(500).json({ success: false, error: 'Database error fetching tasks' });
        }

        // Dynamically compute real-time priority scores based on ageing
        const tasks = (results || []).map(task => {
            const priorityResult = calculatePriorityScore({
                category_id: task.category_id,
                severity: task.severity,
                confirmations_count: task.confirmations_count,
                duplicates_count: task.duplicates_count,
                created_at: task.created_at,
                is_sensitive_zone: task.is_sensitive_zone
            });

            return {
                ...task,
                complaint_status: task.assignment_status === 'in-progress' && task.complaint_status === 'resolved'
                    && !task.otp_verified_at ? 'in-progress' : task.complaint_status,
                live_priority_score: priorityResult.score,
                priority_breakdown: priorityResult.breakdown
            };
        });

        const activeTasks = tasks.filter(t => t.assignment_status === 'in-progress');
        const completedTasks = tasks.filter(t => t.assignment_status === 'done');

        res.status(200).json({
            success: true,
            totalTasks: tasks.length,
            activeCount: activeTasks.length,
            completedCount: completedTasks.length,
            tasks,
            activeTasks,
            completedTasks
        });
    });
};

// Starting work must not reopen a closed ticket or update another worker's ticket.
const startTask = async (req, res) => {
    const {assignment_id, complaint_id} = req.body;
    let id = complaint_id;
    if (!id && assignment_id) {
        try {
            const [[row]] = await db.promise().query(
                'SELECT complaint_id FROM assignment WHERE assignment_id = ? AND worker_id = ?',
                [assignment_id, req.worker.worker_id]);
            id = row?.complaint_id;
        } catch {
            return res.status(500).json({success:false, error:'Unable to find the work order.'});
        }
    }
    return changeWorkOrder(res, id, async (tx, complaint, assignment) => {
        requireAssigned(req, complaint, assignment);
        requireState(complaint.status !== 'resolved', 'Upload fresh proof to request a new citizen OTP.');
        await tx.query("UPDATE Complaint SET status = 'in-progress' WHERE complaint_id = ?", [id]);
        return {message:'Task marked in progress.'};
    });
};

function requireAssigned(req, complaint, assignment) {
    requireState(assignment && String(assignment.worker_id) === String(req.worker.worker_id) &&
        (!req.body.assignment_id || String(req.body.assignment_id) === String(assignment.assignment_id)),
        'This work order is not assigned to you.', 403);
    requireState(assignment.status === 'in-progress' && !complaint.otp_verified_at &&
        (['reported','in-progress'].includes(complaint.status) ||
         (complaint.status === 'resolved' && complaint.proof_submitted_at)),
        'This work order is no longer open.');
}

const completeTaskWithGPSProof = async (req, res) => {
    const {complaint_id, latitude, longitude} = req.body;
    const workerId = req.worker.worker_id;
    if (!req.file) return res.status(400).json({success:false, error:'Upload a repair photo first.'});
    if (!['string','number'].includes(typeof complaint_id) || !/^[1-9]\d*$/.test(complaint_id)) {
        if (req.file.path) await fs.promises.unlink(req.file.path).catch(() => {});
        return res.status(400).json({success:false, error:'Invalid complaint ID.'});
    }
    // Avoid holding a database lock during an upload. Recheck ownership under
    // lock afterwards in case an official reassigned the task in the meantime.
    let proof;
    try {
        const [[active]] = await db.promise().query(
            `SELECT assignment_id, worker_id, status FROM assignment WHERE complaint_id = ?
             ORDER BY assignment_id DESC LIMIT 1`, [complaint_id]);
        if (!active || active.status !== 'in-progress' || String(active.worker_id) !== String(workerId)) {
            if (req.file.path) await fs.promises.unlink(req.file.path).catch(() => {});
            return res.status(403).json({success:false, error:'This work order is not active for you.'});
        }
        if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
            proof = (await uploadOnCloudinary(req.file))?.secure_url;
        } else if (req.file.filename && req.file.path && fs.existsSync(req.file.path)) {
            // The existing multer disk store serves files from public/temp.
            const extension = path.extname(req.file.filename).toLowerCase();
            if (!/^\.(jpe?g|png|webp|gif)$/.test(extension)) throw new Error('Invalid photo');
            const filename = randomUUID() + extension;
            await fs.promises.rename(req.file.path, path.join(path.dirname(req.file.path), filename));
            proof = '/temp/' + filename;
        }
        if (!proof || proof.length > 255) throw new Error('Photo unavailable');
    } catch {
        if (req.file.path) await fs.promises.unlink(req.file.path).catch(() => {});
        return res.status(503).json({success:false, error:'Could not save the repair photo. Please retry.'});
    }
    return changeWorkOrder(res, complaint_id, async (tx, complaint, assignment) => {
        requireAssigned(req, complaint, assignment);
        const distance = latitude && longitude && complaint.latitude && complaint.longitude
            ? calculateHaversineDistance(latitude, longitude, complaint.latitude, complaint.longitude) : null;
        const metres = Number.isFinite(distance) ? Math.round(distance) : null;
        if (metres > 300) console.warn(`Repair proof is ${metres}m from the complaint location.`);
        let code;
        do { code = String(randomInt(100000, 1000000)); } while (code === complaint.resolution_otp);
        await tx.query(`UPDATE Complaint SET status='in-progress', resolved_at=NULL, otp_verified_at=NULL,
            resolution_otp=?, proof_imageUrl=?, proof_latitude=?, proof_longitude=?, proof_distance_meters=?,
            proof_submitted_at=NOW(), proof_submitted_by=? WHERE complaint_id=?`,
            [code, proof, latitude || null, longitude || null, metres, workerId, complaint_id]);
        await tx.query(`INSERT INTO Worker_Rating (assignment_id, worker_id, complaint_id, confirmed)
            VALUES (?, ?, ?, 0) ON DUPLICATE KEY UPDATE worker_id=VALUES(worker_id), confirmed=0`,
            [assignment.assignment_id, workerId, complaint_id]);
        return {message:'Proof saved. Ask the citizen to inspect the work and share their new OTP.',
            distance_meters:metres, proof_imageUrl:proof, requires_otp:true};
    });
};

// Limit retries per worker and complaint without persisting the code in logs.
const attempts = new Map();
const verifyResolutionOTP = (req, res) => {
    const id = req.params.id || req.body.complaint_id;
    const otp = typeof req.body.otp === 'string' ? req.body.otp.trim() : '';
    if (!/^\d{6}$/.test(otp)) return res.status(400).json({success:false, error:'Enter the six-digit citizen OTP.'});
    return changeWorkOrder(res, id, async (tx, complaint, assignment) => {
        requireAssigned(req, complaint, assignment);
        requireState(pending({...complaint, worker_id:assignment.worker_id, assignment_status:assignment.status}),
            'Submit repair proof before verifying the OTP.');
        const key = assignment.worker_id + ':' + complaint.complaint_id;
        const failures = attempts.get(key) || 0;
        requireState(failures < 5, 'Too many attempts. Try again in five minutes.', 429);
        if (String(complaint.resolution_otp) !== otp) {
            if (!failures) setTimeout(() => attempts.delete(key), 300000).unref();
            attempts.set(key, failures + 1);
            requireState(false, 'Incorrect OTP. Ask the citizen for the latest code.', 400);
        }
        await tx.query(`UPDATE Complaint SET status='resolved', resolved_at=NOW(),
            otp_verified_at=NOW(), resolution_otp=NULL WHERE complaint_id=?`, [id]);
        await tx.query("UPDATE assignment SET status='done' WHERE assignment_id=?", [assignment.assignment_id]);
        await tx.query(`INSERT INTO Worker_Rating (assignment_id, worker_id, complaint_id, confirmed)
            VALUES (?, ?, ?, 1) ON DUPLICATE KEY UPDATE worker_id=VALUES(worker_id), confirmed=1`,
            [assignment.assignment_id, assignment.worker_id, id]);
        await tx.query('UPDATE User SET good_reports=COALESCE(good_reports,0)+1 WHERE user_id=?', [complaint.user_id]);
        attempts.delete(key);
        return {message:'Citizen OTP verified. Work completed.', complaint_id:id, status:'resolved'};
    });
};

// Get Worker Profile & Performance Stats
const getWorkerProfile = (req, res) => {
    const workerId = req.worker.worker_id;

    const query = `
        SELECT 
            w.*,
            d.Name AS department_name,
            COUNT(DISTINCT CASE WHEN a.status = 'done' THEN a.assignment_id END) AS completed_tasks,
            COUNT(DISTINCT CASE WHEN a.status = 'in-progress' THEN a.assignment_id END) AS active_tasks,
            AVG(wr.rating) AS avg_rating,
            COUNT(wr.rating) AS total_ratings_count
        FROM Worker w
        LEFT JOIN Department d ON w.department_id = d.department_id
        LEFT JOIN assignment a ON w.worker_id = a.worker_id
        LEFT JOIN Worker_Rating wr ON w.worker_id = wr.worker_id AND wr.rating IS NOT NULL
        WHERE w.worker_id = ?
        GROUP BY w.worker_id
    `;

    db.query(query, [workerId], (err, results) => {
        if (err || results.length === 0) {
            return res.status(500).json({ success: false, error: 'Database error fetching worker profile' });
        }

        const data = results[0];
        const safeWorker = { ...data };
        delete safeWorker.Pin;
        res.status(200).json({
            success: true,
            worker: {
                ...safeWorker,
                avg_rating: safeWorker.avg_rating ? parseFloat(Number(safeWorker.avg_rating).toFixed(1)) : 5.0
            }
        });
    });
};

module.exports = {
    renderWorkerLogin,
    loginWorker,
    logoutWorker,
    renderWorkerDashboard,
    getWorkerTasks,
    startTask,
    completeTaskWithGPSProof,
    verifyResolutionOTP,
    getWorkerProfile
};

