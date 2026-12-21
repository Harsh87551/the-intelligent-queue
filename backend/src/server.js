const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const { initDatabase } = require('./config/db');
const authRoutes = require('./routes/auth');
const queueRoutes = require('./routes/queue');
const resourceRoutes = require('./routes/resources');
const analyticsRoutes = require('./routes/analytics');
const simulatorRoutes = require('./routes/simulator');
const docsRoutes = require('./routes/docs');

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'The Intelligent Queue API', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/queue', queueRoutes);
app.use('/api/resources', resourceRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/simulator', simulatorRoutes);
app.use('/api/docs', docsRoutes);

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 Intelligent Queue Backend running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize MySQL database:', err);
    process.exit(1);
  });
