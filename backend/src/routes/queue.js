const express = require('express');
const { getPool } = require('../config/db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const {
  classifyArrivalStatus,
  computePriorityScore,
  selectBestResource,
  calculateResourceQueueETAs
} = require('../services/queueEngine');
const {
  getResourceLoadsMap,
  unlockDependentSteps,
  getLiveQueueSnapshot
} = require('../services/queueManager');

const router = express.Router();

// Get all test types
router.get('/test-types', async (req, res) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query('SELECT * FROM test_types ORDER BY resource_type DESC, name ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load test types', details: err.message });
  }
});

// Create a new test type or consultation (ADMIN only)
router.post('/test-types', authenticateToken, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const {
      code,
      name,
      category,
      resourceType,
      defaultDurationMins = 15,
      requiresPrerequisiteResults = false
    } = req.body;

    if (!code || !name || !category || !['DOCTOR', 'STATION'].includes(resourceType)) {
      return res.status(400).json({
        error: 'Code, name, category, and resourceType (DOCTOR/STATION) are required.'
      });
    }

    const pool = getPool();
    const cleanCode = code.trim().toUpperCase();
    const [existing] = await pool.query('SELECT id FROM test_types WHERE code = ?', [cleanCode]);
    if (existing.length > 0) {
      return res.status(409).json({ error: `Test code "${cleanCode}" already exists.` });
    }

    const [result] = await pool.query(
      `INSERT INTO test_types (code, name, category, resource_type, default_duration_mins, requires_prerequisite_results)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        cleanCode,
        name.trim(),
        category.trim(),
        resourceType,
        Number(defaultDurationMins) || 15,
        Boolean(requiresPrerequisiteResults)
      ]
    );

    res.status(201).json({
      message: `Test / Consultation "${name.trim()}" added.`,
      id: result.insertId
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create test type', details: err.message });
  }
});

// Live queue board (authenticated staff)
router.get('/live', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    const snapshot = await getLiveQueueSnapshot(pool);
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch live queue', details: err.message });
  }
});

// Public Patient Self-Tracker by Token Code (e.g., TK-104)
router.get('/track/:tokenCode', async (req, res) => {
  try {
    const pool = getPool();
    const tokenCode = req.params.tokenCode.trim().toUpperCase();

    const [visitRows] = await pool.query(
      `SELECT v.*, p.full_name, p.mrn
       FROM visits v
       JOIN patients p ON p.id = v.patient_id
       WHERE v.token_code = ?`,
      [tokenCode]
    );

    if (visitRows.length === 0) {
      return res.status(404).json({ error: `No active or recent visit found for token "${tokenCode}".` });
    }

    const visit = visitRows[0];
    const snapshot = await getLiveQueueSnapshot(pool);
    const [allSteps] = await pool.query(
      `SELECT vs.*, tt.name AS test_name, tt.code AS test_code, tt.category,
              r.name AS resource_name, r.room_number, r.status AS resource_status, r.delay_minutes
       FROM visit_steps vs
       JOIN test_types tt ON tt.id = vs.test_type_id
       LEFT JOIN resources r ON r.id = vs.assigned_resource_id
       WHERE vs.visit_id = ?
       ORDER BY vs.step_order ASC`,
      [visit.id]
    );

    const enriched = allSteps.map((s) => {
      const liveMatch = snapshot.steps.find((ls) => ls.id === s.id);
      return {
        ...s,
        queue_position: liveMatch?.queue_position || null,
        eta_minutes: liveMatch?.eta_minutes ?? null,
        wait_minutes: liveMatch?.wait_minutes ?? 0
      };
    });

    res.json({ visit, steps: enriched });
  } catch (err) {
    res.status(500).json({ error: 'Failed to track token', details: err.message });
  }
});

// Check in a new patient (single or multi-test with automatic dependency DAG)
router.post(
  '/check-in',
  authenticateToken,
  authorizeRoles('ADMIN', 'RECEPTIONIST', 'CLINICAL_STAFF'),
  async (req, res) => {
    try {
      const {
        fullName,
        age = 35,
        gender = 'M',
        phone = '9999999999',
        visitType = 'WALK_IN',
        scheduledTime = null,
        urgencyLevel = 'NORMAL',
        testTypeIds = [],
        notes = ''
      } = req.body;

      if (!fullName || !Array.isArray(testTypeIds) || testTypeIds.length === 0) {
        return res.status(400).json({ error: 'Patient name and at least one test/consultation are required.' });
      }

      const pool = getPool();
      const safeUrgency =
        urgencyLevel === 'URGENT' && ['ADMIN', 'CLINICAL_STAFF'].includes(req.user.role)
          ? 'URGENT'
          : 'NORMAL';

      const mrn = `MRN-${Math.floor(10000 + Math.random() * 90000)}`;
      const [patientRes] = await pool.query(
        'INSERT INTO patients (mrn, full_name, age, gender, phone) VALUES (?, ?, ?, ?, ?)',
        [mrn, fullName, Number(age), gender, phone]
      );

      const tokenCode = `TK-${Math.floor(100 + Math.random() * 900)}`;
      const now = new Date();
      const arrivalStatus = classifyArrivalStatus(visitType, scheduledTime, now);

      const [visitRes] = await pool.query(
        `INSERT INTO visits (token_code, patient_id, visit_type, urgency_level, urgency_authorized_by, scheduled_time, checked_in_at, arrival_status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tokenCode,
          patientRes.insertId,
          visitType,
          safeUrgency,
          safeUrgency === 'URGENT' ? req.user.name : null,
          scheduledTime ? new Date(scheduledTime) : null,
          now,
          arrivalStatus,
          notes
        ]
      );

      const visitId = visitRes.insertId;
      const [testTypes] = await pool.query('SELECT * FROM test_types WHERE id IN (?)', [testTypeIds]);
      const testMap = new Map(testTypes.map((t) => [t.id, t]));
      const [resources] = await pool.query('SELECT * FROM resources');
      const loadsMap = await getResourceLoadsMap(pool);

      // Separate diagnostic tests from consultations that require prerequisite results
      const createdStepIds = [];
      const diagnosticStepIds = [];

      let order = 1;
      // First pass: diagnostic stations
      for (const ttId of testTypeIds) {
        const tt = testMap.get(Number(ttId));
        if (!tt || tt.requires_prerequisite_results) continue;

        const best = selectBestResource(resources, tt.category, tt.resource_type, loadsMap);
        const { score, reason } = computePriorityScore({
          urgencyLevel: safeUrgency,
          arrivalStatus,
          waitMinutes: 0
        });

        const [stepRes] = await pool.query(
          `INSERT INTO visit_steps (visit_id, test_type_id, step_order, depends_on_step_ids, assigned_resource_id, status, estimated_duration_mins, priority_score, priority_reason, queued_at)
           VALUES (?, ?, ?, NULL, ?, 'QUEUED', ?, ?, ?, ?)`,
          [visitId, tt.id, order++, best ? best.id : null, tt.default_duration_mins, score, reason, now]
        );
        if (best) loadsMap[best.id] = (loadsMap[best.id] || 0) + tt.default_duration_mins;
        createdStepIds.push(stepRes.insertId);
        diagnosticStepIds.push(stepRes.insertId);
      }

      // Second pass: consultations (blocked if diagnostic tests exist in the same visit)
      for (const ttId of testTypeIds) {
        const tt = testMap.get(Number(ttId));
        if (!tt || !tt.requires_prerequisite_results) continue;

        const hasPrereqs = diagnosticStepIds.length > 0;
        const status = hasPrereqs ? 'BLOCKED' : 'QUEUED';
        const best = hasPrereqs ? null : selectBestResource(resources, tt.category, tt.resource_type, loadsMap);
        const { score, reason } = computePriorityScore({
          urgencyLevel: safeUrgency,
          arrivalStatus,
          waitMinutes: 0
        });

        const [stepRes] = await pool.query(
          `INSERT INTO visit_steps (visit_id, test_type_id, step_order, depends_on_step_ids, assigned_resource_id, status, estimated_duration_mins, priority_score, priority_reason, queued_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            visitId,
            tt.id,
            order++,
            hasPrereqs ? JSON.stringify(diagnosticStepIds) : null,
            best ? best.id : null,
            status,
            tt.default_duration_mins,
            score,
            hasPrereqs ? 'Waiting for diagnostic test results' : reason,
            hasPrereqs ? null : now
          ]
        );
        if (best) loadsMap[best.id] = (loadsMap[best.id] || 0) + tt.default_duration_mins;
        createdStepIds.push(stepRes.insertId);
      }

      await pool.query(
        `INSERT INTO incident_logs (event_type, severity, title, details, actor_name)
         VALUES (?, ?, ?, ?, ?)`,
        [
          safeUrgency === 'URGENT' ? 'URGENT_CHECKIN' : 'CHECKIN',
          safeUrgency === 'URGENT' ? 'WARNING' : 'INFO',
          `Checked in ${fullName} (${tokenCode})`,
          `${visitType} · ${arrivalStatus} · ${createdStepIds.length} step(s)`,
          req.user.name
        ]
      );

      res.status(201).json({
        message: 'Patient checked in successfully.',
        tokenCode,
        visitId,
        arrivalStatus
      });
    } catch (err) {
      res.status(500).json({ error: 'Check-in failed', details: err.message });
    }
  }
);

// Call next highest-priority patient for a resource
router.post('/resources/:resourceId/call-next', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    const resourceId = Number(req.params.resourceId);

    const [active] = await pool.query(
      "SELECT id FROM visit_steps WHERE assigned_resource_id = ? AND status IN ('CALLED', 'IN_PROGRESS')",
      [resourceId]
    );
    if (active.length > 0) {
      return res.status(400).json({ error: 'Resource already has an active or called patient.' });
    }

    const [queued] = await pool.query(
      `SELECT vs.*, p.full_name, v.token_code
       FROM visit_steps vs
       JOIN visits v ON v.id = vs.visit_id
       JOIN patients p ON p.id = v.patient_id
       WHERE vs.assigned_resource_id = ? AND vs.status = 'QUEUED'
       ORDER BY vs.priority_score DESC, vs.queued_at ASC
       LIMIT 1`,
      [resourceId]
    );

    if (queued.length === 0) {
      return res.status(404).json({ error: 'No patients currently queued for this resource.' });
    }

    const nextStep = queued[0];
    await pool.query("UPDATE visit_steps SET status = 'CALLED', called_at = NOW() WHERE id = ?", [
      nextStep.id
    ]);

    res.json({ message: `Called ${nextStep.full_name} (${nextStep.token_code})`, step: nextStep });
  } catch (err) {
    res.status(500).json({ error: 'Failed to call next patient', details: err.message });
  }
});

// Start a called step
router.post('/steps/:stepId/start', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    await pool.query("UPDATE visit_steps SET status = 'IN_PROGRESS', started_at = NOW() WHERE id = ?", [
      req.params.stepId
    ]);
    res.json({ message: 'Step started.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to start step', details: err.message });
  }
});

// Complete a step & unlock dependent multi-test steps
router.post('/steps/:stepId/complete', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    const stepId = Number(req.params.stepId);

    const [rows] = await pool.query('SELECT visit_id FROM visit_steps WHERE id = ?', [stepId]);
    if (rows.length === 0) return res.status(404).json({ error: 'Step not found.' });

    await pool.query("UPDATE visit_steps SET status = 'COMPLETED', completed_at = NOW() WHERE id = ?", [
      stepId
    ]);

    const unlocked = await unlockDependentSteps(pool, rows[0].visit_id);
    res.json({ message: 'Step completed.', unlockedSteps: unlocked });
  } catch (err) {
    res.status(500).json({ error: 'Failed to complete step', details: err.message });
  }
});

// Add unexpected procedure delay (+15 mins)
router.post('/steps/:stepId/delay', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    const extraMins = Number(req.body.minutes || 15);
    await pool.query('UPDATE visit_steps SET extra_delay_mins = extra_delay_mins + ? WHERE id = ?', [
      extraMins,
      req.params.stepId
    ]);
    res.json({ message: `Added ${extraMins}m procedure delay. Downstream ETAs updated.` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add procedure delay', details: err.message });
  }
});

// Mark called patient as No-Show -> HOLD (frees station immediately)
router.post('/steps/:stepId/hold', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    await pool.query(
      "UPDATE visit_steps SET status = 'HOLD', hold_until = DATE_ADD(NOW(), INTERVAL 15 MINUTE) WHERE id = ?",
      [req.params.stepId]
    );
    res.json({ message: 'Patient placed on 15-min No-Show Hold. Station is now free.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to place on hold', details: err.message });
  }
});

// Return from Hold -> Re-insert with Returning Hold priority (+260)
router.post('/steps/:stepId/return-hold', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT vs.*, v.urgency_level, v.arrival_status
       FROM visit_steps vs JOIN visits v ON v.id = vs.visit_id
       WHERE vs.id = ?`,
      [req.params.stepId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Step not found.' });

    const step = rows[0];
    const { score, reason } = computePriorityScore({
      urgencyLevel: step.urgency_level,
      arrivalStatus: step.arrival_status,
      waitMinutes: 15,
      isReturningHold: true
    });

    await pool.query(
      "UPDATE visit_steps SET status = 'QUEUED', priority_score = ?, priority_reason = ?, queued_at = NOW() WHERE id = ?",
      [score, reason, step.id]
    );
    res.json({ message: 'Patient returned from hold and re-queued with priority boost.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to return patient from hold', details: err.message });
  }
});

// Escalate to URGENT (only CLINICAL_STAFF or ADMIN)
router.post(
  '/visits/:visitId/urgent',
  authenticateToken,
  authorizeRoles('ADMIN', 'CLINICAL_STAFF'),
  async (req, res) => {
    try {
      const pool = getPool();
      const visitId = Number(req.params.visitId);
      await pool.query(
        "UPDATE visits SET urgency_level = 'URGENT', urgency_authorized_by = ? WHERE id = ?",
        [req.user.name, visitId]
      );
      await pool.query(
        "UPDATE visit_steps SET priority_score = 1000, priority_reason = 'Clinical Urgent (+1000)' WHERE visit_id = ? AND status = 'QUEUED'",
        [visitId]
      );
      await pool.query(
        `INSERT INTO incident_logs (event_type, severity, title, details, actor_name)
         VALUES ('URGENT_ESCALATION', 'CRITICAL', ?, ?, ?)`,
        [`Visit #${visitId} escalated to URGENT`, 'Authorized by clinical staff', req.user.name]
      );
      res.json({ message: 'Visit escalated to URGENT.' });
    } catch (err) {
      res.status(500).json({ error: 'Failed to escalate visit', details: err.message });
    }
  }
);

module.exports = router;
