const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getPool } = require('../config/db');
const { authenticateToken, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

router.get('/admin-exists', async (req, res) => {
  try {
    const pool = getPool();
    const [[row]] = await pool.query('SELECT COUNT(*) AS cnt FROM users');
    res.json({ adminExists: Number(row.cnt) > 0 });
  } catch (err) {
    res.status(500).json({ error: 'Failed to check admin status', details: err.message });
  }
});

router.post('/register', async (req, res) => {
  try {
    const { name, email, password, role = 'RECEPTIONIST' } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }

    const pool = getPool();
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const [[countRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM users');
    const isFirstUser = Number(countRow.cnt) === 0;

    if (role === 'ADMIN' && !isFirstUser) {
      return res.status(403).json({
        error: 'Only the primary account (id = 1) can be ADMIN.'
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const validRoles = isFirstUser
      ? ['ADMIN', 'RECEPTIONIST', 'DOCTOR', 'CLINICAL_STAFF']
      : ['RECEPTIONIST', 'DOCTOR', 'CLINICAL_STAFF'];
    const safeRole = validRoles.includes(role) ? role : 'RECEPTIONIST';

    const [result] = await pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [name, email, passwordHash, safeRole]
    );

    const token = jwt.sign(
      { id: result.insertId, name, email, role: safeRole },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.status(201).json({
      token,
      user: { id: result.insertId, name, email, role: safeRole }
    });
  } catch (err) {
    res.status(500).json({ error: 'Registration failed.', details: err.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const pool = getPool();
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = jwt.sign(
      {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        linked_resource_id: user.linked_resource_id
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        linked_resource_id: user.linked_resource_id
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Login failed.', details: err.message });
  }
});

router.get('/me', authenticateToken, async (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
