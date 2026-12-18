const test = require('node:test');
const assert = require('node:assert/strict');

// Stub dependencies before loading the handlers. No network or database is needed.
const pool = {};
for (const [name, exports] of [
    ['../database/dbConnect', {promise: () => pool}],
    ['../utils/cloudinary', {}]
]) {
    const id = require.resolve(name);
    require.cache[id] = {id, loaded:true, exports};
}
const {ownerView, staffView} = require('../utils/workOrder');
const {verifyResolutionOTP} = require('../controllers/worker.controllers/worker.controller');

const complaint = {
    complaint_id: 7, user_id: 42, status: 'in-progress', resolution_otp: '384251',
    proof_submitted_at: new Date(), proof_imageUrl: '/temp/repair.jpg', proof_submitted_by: 5
};
const assignment = {assignment_id: 9, worker_id: 5, status: 'in-progress'};
const row = {...complaint, worker_id: 5, assignment_status: assignment.status};

test('only the owner receives the pending code', () => {
    assert.equal(ownerView(row).resolution_otp, complaint.resolution_otp);
    assert.equal(staffView(row).otp_pending, true);
    assert.equal('resolution_otp' in staffView(row), false);
});

test('stale, unproven, reassigned and closed cases never display a code', () => {
    for (const change of [
        {status:'resolved'}, {resolved_at:new Date()}, {otp_verified_at:new Date()},
        {worker_id:3}, {assignment_status:'done'}, {proof_imageUrl:null},
        {proof_submitted_at:null}, {resolution_otp:null}
    ]) {
        const view = ownerView({...row, ...change});
        assert.equal(view.otp_pending, false);
        assert.equal('resolution_otp' in view, false);
    }
});

async function verify({worker = 5, code = complaint.resolution_otp, changes = {}} = {}) {
    const calls = [];
    pool.getConnection = async () => ({
        beginTransaction: async () => calls.push('begin'),
        query: async sql => {
            if (/^SELECT/.test(sql)) {
                assert.match(sql, /FOR UPDATE/);
                return [[sql.includes('FROM Complaint') ? {...complaint, ...changes} : assignment]];
            }
            calls.push(sql);
        },
        commit: async () => calls.push('commit'),
        rollback: async () => calls.push('rollback'),
        release: () => calls.push('release')
    });
    const req = {params:{id:7}, body:{otp:code}, worker:{worker_id:worker}};
    const res = {status(n) { this.code = n; return this; }, json(data) { this.data = data; }};
    await verifyResolutionOTP(req, res);
    assert(!JSON.stringify(res.data).includes(complaint.resolution_otp));
    return {status:res.code, calls};
}

test('unauthorised workers, old codes and replayed codes cannot write', async () => {
    for (const [args, status] of [
        [{worker:6}, 403], [{code:'000000'}, 400], [{changes:{status:'resolved'}}, 409],
        [{changes:{proof_imageUrl:null}}, 409], [{changes:{otp_verified_at:new Date()}}, 409]
    ]) {
        assert.deepEqual(await verify(args), {status, calls:['begin','rollback','release']});
    }
});

test('the assigned worker consumes the code and closes both records in one transaction', async () => {
    const {status, calls} = await verify();
    assert.equal(status, 200);
    assert.match(calls[1], /status='resolved'[\s\S]*resolution_otp=NULL/);
    assert.match(calls[2], /UPDATE assignment SET status='done'/);
    assert.deepEqual(calls.slice(-2), ['commit','release']);
});

test('five wrong codes trigger a cooldown', async () => {
    const changes = {complaint_id:8};
    for (let i=0; i<5; i++) assert.equal((await verify({changes, code:'000000'})).status, 400);
    assert.equal((await verify({changes})).status, 429);
});
