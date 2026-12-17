const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const servicesRoutes = require('./routes/services.routes');

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

app.use('/api/services', servicesRoutes);

// These two must stay last: unmatched routes, then every error.
app.use(notFound);
app.use(errorHandler);

module.exports = app;
