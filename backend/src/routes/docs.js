const express = require('express');
const { generateProjectPDF } = require('../services/pdfGenerator');

const router = express.Router();

router.get('/project-report.pdf', (req, res) => {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="Intelligent_Queue_Project_Documentation.pdf"'
  );
  generateProjectPDF(res);
});

module.exports = router;
