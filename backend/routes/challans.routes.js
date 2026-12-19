const express = require('express');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const db = require('../database/dbConnect').promise();
const { isWorkerAuthenticated } = require('../middlewares/worker.auth');
const { isOfficialAuthenticated } = require('../middlewares/official.auth');
const { isAdminAuthenticated } = require('../middlewares/admin.auth');
const { isAuthenticated } = require('../middlewares/user.auth');

const router = express.Router();

// A deployment can use a different database from the migration workstation.
// Check once per process, sharing the first check across concurrent requests.
let tableReady;
async function ensureChallanTable() {
    try {
        await db.query('SELECT challan_id FROM Challan LIMIT 0');
    } catch (error) {
        if (error.code !== 'ER_NO_SUCH_TABLE') throw error;
        const sql = await readFile(path.join(__dirname, '../database/create_challan.sql'), 'utf8');
        await db.query(sql);
    }
}

const upload = multer({storage: multer.memoryStorage(), limits: {
    fileSize: 2 * 1024 * 1024, files: 1, fields: 3, fieldSize: 2000
}}).single('notice');

const roles = {
    worker: ['workerToken', isWorkerAuthenticated, '/worker/dashboard'],
    official: ['officialToken', isOfficialAuthenticated, '/official/profile'],
    admin: ['adminToken', isAdminAuthenticated, '/admin/dashboard'],
    citizen: ['token', isAuthenticated, '/user/profile']
};

// Bind each route to a signed session for that portal, even with several tabs signed in.
router.use('/:role', (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    const role = req.params.role;
    if (!Object.hasOwn(roles, role)) return res.sendStatus(404);
    const [cookie, authenticate] = roles[role];
    try {
        const claims = jwt.verify(req.cookies[cookie], process.env.JWT_SECRET);
        if (claims.role !== role) return res.sendStatus(403);
    } catch {
        if (req.path === '/' && req.method === 'GET') {
            return res.redirect('/' + (role === 'citizen' ? 'user' : role) + '/login');
        }
        return res.status(401).json({error:'Sign in again to view challans.'});
    }
    if (req.method === 'POST' && (req.get('X-Civic-Action') !== 'challan' ||
        (req.get('origin') && req.get('origin') !== 'https://' + req.get('host') &&
        req.get('origin') !== 'http://' + req.get('host')))) return res.sendStatus(403);
    authenticate(req, res, next);
});

router.get('/:role', (req, res) => {
    const role = req.params.role;
    res.render('ui/challans', {role, dashboard: roles[role][2]});
});

router.use(async (req, res, next) => {
    tableReady ??= ensureChallanTable().catch(error => {
        tableReady = undefined;
        throw error;
    });
    await tableReady;
    next();
});

function scope(req) {
    switch (req.params.role) {
        case 'worker': return ['worker_id = ?', [req.worker.worker_id]];
        case 'official': return ['department_id = ?', [req.user.department_id ?? null]];
        case 'citizen': return ['user_id = ?', [req.user.user_id]];
        case 'admin': return ['1=1', []];
        default: throw new Error('Invalid portal');
    }
}

const openWork = `FROM Complaint c JOIN assignment a ON a.complaint_id=c.complaint_id
    WHERE a.worker_id=? AND a.status='in-progress' AND c.status IN ('reported','in-progress')
    AND a.assignment_id=(SELECT MAX(x.assignment_id) FROM assignment x WHERE x.complaint_id=c.complaint_id)`;

router.get('/:role/list', async (req, res) => {
    const [where, values] = scope(req);
    const [notices] = await db.execute(`SELECT challan_id, complaint_id, amount, reason, status,
        created_at, reviewed_at, demo_paid_at FROM Challan WHERE ${where}
        ORDER BY status='pending' DESC, challan_id DESC`, values);
    let tasks = [];
    if (req.params.role === 'worker') {
        [tasks] = await db.execute(`SELECT c.complaint_id, c.description ${openWork}
            AND NOT EXISTS (SELECT 1 FROM Challan n WHERE n.complaint_id=c.complaint_id)`, [req.worker.worker_id]);
    }
    res.json({notices, tasks});
});

router.get('/:role/document/:id', async (req, res) => {
    const [where, values] = scope(req);
    if (!/^[1-9]\d*$/.test(req.params.id)) return res.sendStatus(404);
    const [[notice]] = await db.execute(`SELECT document_data, file_type FROM Challan
        WHERE challan_id=? AND ${where}`, [req.params.id, ...values]);
    if (!notice) return res.sendStatus(404);
    const extension = notice.file_type.split('/')[1];
    res.set('X-Content-Type-Options','nosniff');
    res.attachment(`challan-${req.params.id}.${extension}`).type(notice.file_type).send(notice.document_data);
});

function fileType(bytes) {
    if (!bytes || bytes.length < 16) return null;
    if (bytes.subarray(0, 5).toString() === '%PDF-' && bytes.subarray(-1024).includes('%%EOF')) return 'application/pdf';
    if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff' && bytes.subarray(-2).toString('hex') === 'ffd9') return 'image/jpeg';
    if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' && bytes.subarray(-12).includes('IEND')) return 'image/png';
    return null;
}

router.post('/worker/upload', (req, res, next) => {
    upload(req, res, error => {
        if (error) return res.status(400).json({error:'Attach one PDF, JPG or PNG up to 2 MB.'});
        next();
    });
}, async (req, res) => {
    const {complaint_id, amount, reason} = req.body || {};
    const type = fileType(req.file?.buffer);
    if (!type || type !== req.file.mimetype) return res.status(400).json({error:'Attach a valid PDF, JPG or PNG.'});
    if (typeof complaint_id !== 'string' || !/^[1-9]\d*$/.test(complaint_id) ||
        typeof amount !== 'string' || !/^\d{1,8}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 ||
        typeof reason !== 'string' || !reason.trim() || reason.length > 400) {
        return res.status(400).json({error:'Choose a work order, enter a reason and a positive amount in rupees.'});
    }
    // Take ownership and department from the current assignment in the same statement.
    const [result] = await db.execute(`INSERT INTO Challan
        (complaint_id, assignment_id, worker_id, department_id, user_id, reason, amount, file_type, document_data)
        SELECT c.complaint_id, a.assignment_id, a.worker_id, c.department_id, c.user_id, ?, ?, ?, ?
        ${openWork} AND c.complaint_id=?`,
        [reason.trim(), amount, type, req.file.buffer, req.worker.worker_id, complaint_id]);
    if (!result.affectedRows) return res.status(403).json({error:'Choose an active work order assigned to you.'});
    res.status(201).json({id:result.insertId});
});

router.post('/:role/decision/:id', async (req, res) => {
    const {role, id} = req.params;
    const action = req.body?.action;
    if (!/^[1-9]\d*$/.test(id)) return res.sendStatus(400);
    const [where, values] = scope(req);
    let result;
    if (role === 'citizen' && action === 'demo_paid') {
        [result] = await db.execute(`UPDATE Challan SET status='demo_paid', demo_paid_at=NOW()
            WHERE challan_id=? AND status='approved' AND ${where}`, [id, ...values]);
    } else if (['official','admin'].includes(role) && ['approved','waived'].includes(action)) {
        const reviewer = role === 'official' ? 'official:' + req.user.official_id : 'admin:' + req.admin.username;
        [result] = await db.execute(`UPDATE Challan SET status=?, reviewed_by=?, reviewed_at=NOW()
            WHERE challan_id=? AND status='pending' AND ${where}`, [action, reviewer, id, ...values]);
    } else {
        return res.status(403).json({error:'That action is unavailable for this portal.'});
    }
    if (!result.affectedRows) return res.status(409).json({error:'This notice is unavailable or has already changed. Refresh the list.'});
    res.json({status:action});
});

router.use((error, req, res, next) => {
    if (error.code === 'ER_NO_SUCH_TABLE') tableReady = undefined;
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({error:'This complaint already has a challan.'});
    console.error('Challan operation failed', error.code);
    res.status(500).json({error:'Could not process the challan. Please retry.'});
});
module.exports = router;
