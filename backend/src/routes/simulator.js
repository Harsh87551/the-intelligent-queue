const express = require('express');
const { getPool } = require('../config/db');
const { authenticateToken } = require('../middleware/auth');
const { computePriorityScore, selectBestResource } = require('../services/queueEngine');
const { getResourceLoadsMap, rerouteFromOfflineResource } = require('../services/queueManager');
const { seedDatabase } = require('../db/seed');

const router = express.Router();

// Scenario 1: Morning Surge (8 walk-in patients arrive at once)
router.post('/surge', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    const [testTypes] = await pool.query('SELECT * FROM test_types WHERE requires_prerequisite_results = FALSE');
    const [resources] = await pool.query('SELECT * FROM resources');
    const loadsMap = await getResourceLoadsMap(pool);

    const names = [
      'Aarav Mehta', 'Priya Nair', 'Rohan Kulkarni', 'Sneha Iyer',
      'Vikram Desai', 'Ananya Roy', 'Kabir Joshi', 'Meera Pillai'
    ];

    const createdTokens = [];
    for (let i = 0; i < names.length; i++) {
      const tt = testTypes[i % testTypes.length];
      const mrn = `MRN-${Math.floor(10000 + Math.random() * 90000)}`;
      const [pRes] = await pool.query(
        'INSERT INTO patients (mrn, full_name, age, gender, phone) VALUES (?, ?, ?, ?, ?)',
        [mrn, names[i], 28 + i * 3, i % 2 === 0 ? 'M' : 'F', `98200100${10 + i}`]
      );
      const token = `TK-${Math.floor(500 + Math.random() * 499)}`;
      const [vRes] = await pool.query(
        `INSERT INTO visits (token_code, patient_id, visit_type, urgency_level, arrival_status, checked_in_at)
         VALUES (?, ?, 'WALK_IN', 'NORMAL', 'WALK_IN', NOW())`,
        [token, pRes.insertId]
      );

      const best = selectBestResource(resources, tt.category, tt.resource_type, loadsMap);
      const { score, reason } = computePriorityScore({ urgencyLevel: 'NORMAL', arrivalStatus: 'WALK_IN', waitMinutes: 0 });
      await pool.query(
        `INSERT INTO visit_steps (visit_id, test_type_id, step_order, assigned_resource_id, status, estimated_duration_mins, priority_score, priority_reason, queued_at)
         VALUES (?, ?, 1, ?, 'QUEUED', ?, ?, ?, NOW())`,
        [vRes.insertId, tt.id, best ? best.id : null, tt.default_duration_mins, score, reason]
      );
      if (best) loadsMap[best.id] = (loadsMap[best.id] || 0) + tt.default_duration_mins;
      createdTokens.push(token);
    }

    await pool.query(
      `INSERT INTO incident_logs (event_type, severity, title, details, actor_name)
       VALUES ('SURGE_SIMULATION', 'WARNING', 'Morning Surge: 8 Walk-in Patients Checked In', ?, ?)`,
      [`Auto-balanced across active stations. Tokens: ${createdTokens.join(', ')}`, req.user.name]
    );

    res.json({ message: 'Simulated morning surge of 8 walk-in patients.', tokens: createdTokens });
  } catch (err) {
    res.status(500).json({ error: 'Surge simulation failed', details: err.message });
  }
});

// Scenario 2: Equipment Failure (Ultrasound-1 goes OFFLINE -> auto-reroutes)
router.post('/equipment-failure', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    const [stations] = await pool.query(
      "SELECT * FROM resources WHERE type = 'STATION' AND status = 'ONLINE' LIMIT 1"
    );
    if (stations.length === 0) {
      return res.status(400).json({ error: 'No online diagnostic station available to simulate failure.' });
    }
    const target = stations[0];
    await pool.query(
      "UPDATE resources SET status = 'OFFLINE', status_note = 'Simulated calibration fault (60m)' WHERE id = ?",
      [target.id]
    );
    const result = await rerouteFromOfflineResource(pool, target.id, req.user.name);
    res.json({
      message: `${target.name} went OFFLINE. ${result.reroutedCount} patient(s) automatically rerouted.`,
      station: target.name,
      ...result
    });
  } catch (err) {
    res.status(500).json({ error: 'Equipment failure simulation failed', details: err.message });
  }
});

// Scenario 3: Doctor 45-min Delay
router.post('/doctor-delay', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    const [doctors] = await pool.query(
      "SELECT * FROM resources WHERE type = 'DOCTOR' AND status = 'ONLINE' LIMIT 1"
    );
    if (doctors.length === 0) {
      return res.status(400).json({ error: 'No online doctor available.' });
    }
    const doc = doctors[0];
    await pool.query(
      "UPDATE resources SET status = 'DELAYED', delay_minutes = 45, status_note = 'Traffic delay — arriving 45m late' WHERE id = ?",
      [doc.id]
    );
    await pool.query(
      `INSERT INTO incident_logs (event_type, severity, title, details, actor_name)
       VALUES ('DOCTOR_DELAY', 'WARNING', ?, 'All queued consultation ETAs updated by +45 mins.', ?)`,
      [`${doc.name} delayed by 45 minutes`, req.user.name]
    );
    res.json({ message: `${doc.name} marked delayed by 45 mins. ETAs recalculated.` });
  } catch (err) {
    res.status(500).json({ error: 'Doctor delay simulation failed', details: err.message });
  }
});

// Scenario 4: Reset Demo Data
router.post('/reset', authenticateToken, async (req, res) => {
  try {
    await seedDatabase();
    res.json({ message: 'Demo database reset to realistic initial snapshot.' });
  } catch (err) {
    res.status(500).json({ error: 'Reset failed', details: err.message });
  }
});

module.exports = router;
