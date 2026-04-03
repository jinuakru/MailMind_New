// src/middleware/auth.js
const jwt = require('jsonwebtoken');
const supabase = require('../lib/supabase');

async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // Attach user info to request
    req.userId = decoded.userId;
    req.userEmail = decoded.email;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

async function requireSubscription(req, res, next) {
  const { data: user, error } = await supabase
    .from('users')
    .select('is_subscribed, subscription_status')
    .eq('id', req.userId)
    .single();

  if (error || !user) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (!user.is_subscribed) {
    return res.status(403).json({
      error: 'Subscription required',
      upgrade_url: `${process.env.STRIPE_PAYMENT_LINK}`
    });
  }

  next();
}

module.exports = { requireAuth, requireSubscription };
