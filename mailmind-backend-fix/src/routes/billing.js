// src/routes/billing.js
const express = require('express');
const Stripe = require('stripe');
const supabase = require('../lib/supabase');
const { requireAuth } = require('../middleware/auth');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const router = express.Router();

// ── POST /billing/create-checkout ─────────────────────────────────
// Creates a Stripe checkout session and returns the URL
router.post('/create-checkout', requireAuth, async (req, res) => {
  const { data: user } = await supabase
    .from('users')
    .select('email, stripe_customer_id')
    .eq('id', req.userId)
    .single();

  try {
    // Create or retrieve Stripe customer
    let customerId = user?.stripe_customer_id;

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: { user_id: req.userId }
      });
      customerId = customer.id;

      // Save customer ID to database
      await supabase
        .from('users')
        .update({ stripe_customer_id: customerId })
        .eq('id', req.userId);
    }

    // Create checkout session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [{
        price: process.env.STRIPE_PRICE_ID,
        quantity: 1
      }],
      mode: 'subscription',
      success_url: 'https://yourdomain.com/success?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://yourdomain.com/cancel',
      metadata: { user_id: req.userId }
    });

    res.json({ checkout_url: session.url });

  } catch (err) {
    console.error('Stripe checkout error:', err);
    res.status(500).json({ error: 'Failed to create checkout session' });
  }
});

// ── POST /billing/cancel ───────────────────────────────────────────
// Cancels subscription at end of current billing period
router.post('/cancel', requireAuth, async (req, res) => {
  const { data: user } = await supabase
    .from('users')
    .select('stripe_subscription_id')
    .eq('id', req.userId)
    .single();

  if (!user?.stripe_subscription_id) {
    return res.status(400).json({ error: 'No active subscription found' });
  }

  try {
    // Cancel at period end (not immediately)
    await stripe.subscriptions.update(user.stripe_subscription_id, {
      cancel_at_period_end: true
    });

    res.json({ message: 'Subscription will cancel at end of billing period' });

  } catch (err) {
    console.error('Cancel error:', err);
    res.status(500).json({ error: 'Failed to cancel subscription' });
  }
});

// ── GET /billing/status ────────────────────────────────────────────
router.get('/status', requireAuth, async (req, res) => {
  const { data: user } = await supabase
    .from('users')
    .select('is_subscribed, subscription_status, usage_count')
    .eq('id', req.userId)
    .single();

  res.json({
    is_subscribed: user?.is_subscribed || false,
    status: user?.subscription_status || 'inactive',
    usage_count: user?.usage_count || 0
  });
});

module.exports = router;
