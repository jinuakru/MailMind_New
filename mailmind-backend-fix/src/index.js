// src/index.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const generateRoutes = require('./routes/generate');
const billingRoutes = require('./routes/billing');
const webhookRoutes = require('./routes/webhook');

const app = express();

// Stripe webhook needs raw body — must be BEFORE express.json()
app.use('/webhook', express.raw({ type: 'application/json' }), webhookRoutes);

app.use(express.json());
app.use(cors({
  origin: '*', // Allows Chrome extension to call your API
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Health check
app.get('/', (req, res) => res.json({ status: 'MailMind API running' }));

// Routes
app.use('/auth', authRoutes);
app.use('/generate', generateRoutes);
app.use('/billing', billingRoutes);

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`MailMind backend running on port ${PORT}`));
