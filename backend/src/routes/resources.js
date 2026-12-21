const express = require('express');
const { getPool } = require('../config/db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { rerouteFromOfflineResource } = require('../services/queueManager');

const router = express.Router();

// Create a new Doctor or Diagnostic Station (ADMIN only)
router.post('/', authenticateToken, authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const {
      code,
      name,
      type,
      specialtyOrCategory,
      roomNumber,
      shiftStart = '08:00',
      shiftEnd = '20:00'
    } = req.body;

    if (!code || !name || !['DOCTOR', 'STATION'].includes(type) || !specialtyOrCategory || !roomNumber) {
      return res.status(400).json({
        error: 'Code, name, type (DOCTOR/STATION), specialty/category, and room number are required.'
      });
    }

    const pool = getPool();
    const cleanCode = code.trim().toUpperCase();
    const [existing] = await pool.query('SELECT id FROM resources WHERE code = ?', [cleanCode]);
    if (existing.length > 0) {
      return res.status(409).json({ error: `Resource code "${cleanCode}" already exists.` });
    }

    const [result] = await pool.query(
      `INSERT INTO resources (code, name, type, specialty_or_category, room_number, status, delay_minutes, shift_start, shift_end)
       VALUES (?, ?, ?, ?, ?, 'ONLINE', 0, ?, ?)`,
      [cleanCode, name.trim(), type, specialtyOrCategory.trim(), roomNumber.trim(), shiftStart, shiftEnd]
    );

    res.status(201).json({
      message: `${type === 'DOCTOR' ? 'Doctor' : 'Diagnostic Station'} "${name.trim()}" added.`,
      id: result.insertId
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create resource', details: err.message });
  }
});

// Get all resources with live queue counts
router.get('/', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    const [resources] = await pool.query(`
      SELECT r.*,
        SUM(CASE WHEN vs.status = 'QUEUED' THEN 1 ELSE 0 END) AS queued_count,
        SUM(CASE WHEN vs.status IN ('CALLED', 'IN_PROGRESS') THEN 1 ELSE 0 END) AS active_count,
        COALESCE(SUM(CASE WHEN vs.status IN ('QUEUED', 'CALLED', 'IN_PROGRESS') THEN vs.estimated_duration_mins + vs.extra_delay_mins ELSE 0 END), 0) AS total_load_mins
      FROM resources r
      LEFT JOIN visit_steps vs ON vs.assigned_resource_id = r.id
      GROUP BY r.id
      ORDER BY r.type ASC, r.id ASC
    `);
    res.json(resources);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load resources', details: err.message });
  }
});

// Update resource status (ONLINE, OFFLINE, DELAYED) with automatic rerouting on OFFLINE
router.patch('/:id/status', authenticateToken, async (req, res) => {
  try {
    const pool = getPool();
    const resourceId = Number(req.params.id);
    const { status, delayMinutes = 0, statusNote = '' } = req.body;

    if (!['ONLINE', 'OFFLINE', 'DELAYED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Use ONLINE, OFFLINE, or DELAYED.' });
    }

    await pool.query(
      'UPDATE resources SET status = ?, delay_minutes = ?, status_note = ? WHERE id = ?',
      [status, status === 'DELAYED' ? Number(delayMinutes) : 0, statusNote, resourceId]
    );

    let rerouteResult = null;
    if (status === 'OFFLINE') {
      rerouteResult = await rerouteFromOfflineResource(pool, resourceId, req.user.name);
    } else if (status === 'DELAYED') {
      const [resRows] = await pool.query('SELECT name FROM resources WHERE id = ?', [resourceId]);
      await pool.query(
        `INSERT INTO incident_logs (event_type, severity, title, details, actor_name)
         VALUES ('DOCTOR_DELAY', 'WARNING', ?, ?, ?)`,
        [
          `${resRows[0]?.name || 'Resource'} delayed by ${delayMinutes}m`,
          statusNote || 'Downstream ETAs automatically recalculated.',
          req.user.name
        ]
      );
    }

    res.json({
      message: `Resource status updated to ${status}.`,
      rerouteResult
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update resource status', details: err.message });
  }
});

module.exports = router;
