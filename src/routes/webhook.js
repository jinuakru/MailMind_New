// src/routes/webhook.js
// Stripe sends events here when payments happen
// This is the MOST CRITICAL file — it's what activates/deactivates subscriptions

const express = require('express');
const Stripe = require('stripe');
const supabase = require('../lib/supabase');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const router = express.Router();

router.post('/', async (req, res) => {
  const sig = req.headers['stripe-signature'];

  let event;
  try {
    // Verify the webhook came from Stripe (not a fake request)
    event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).json({ error: `Webhook error: ${err.message}` });
  }

  console.log(`Stripe event received: ${event.type}`);

  switch (event.type) {

    // ── Payment succeeded → activate subscription ──────────────────
    case 'checkout.session.completed': {
      const session = event.data.object;
      const userId = session.metadata?.user_id;
      if (!userId) break;

      await supabase
        .from('users')
        .update({
          is_subscribed: true,
          subscription_status: 'active',
          stripe_subscription_id: session.subscription
        })
        .eq('id', userId);

      console.log(`✓ Activated subscription for user ${userId}`);
      break;
    }

    // ── Recurring payment succeeded → keep active ──────────────────
    case 'invoice.payment_succeeded': {
      const invoice = event.data.object;
      const customerId = invoice.customer;

      await supabase
        .from('users')
        .update({
          is_subscribed: true,
          subscription_status: 'active'
        })
        .eq('stripe_customer_id', customerId);

      console.log(`✓ Renewed subscription for customer ${customerId}`);
      break;
    }

    // ── Payment failed → deactivate ────────────────────────────────
    case 'invoice.payment_failed': {
      const invoice = event.data.object;
      const customerId = invoice.customer;

      await supabase
        .from('users')
        .update({
          is_subscribed: false,
          subscription_status: 'past_due'
        })
        .eq('stripe_customer_id', customerId);

      console.log(`✗ Payment failed for customer ${customerId}`);
      break;
    }

    // ── Subscription cancelled ─────────────────────────────────────
    case 'customer.subscription.deleted': {
      const subscription = event.data.object;
      const customerId = subscription.customer;

      await supabase
        .from('users')
        .update({
          is_subscribed: false,
          subscription_status: 'cancelled',
          stripe_subscription_id: null
        })
        .eq('stripe_customer_id', customerId);

      console.log(`✗ Cancelled subscription for customer ${customerId}`);
      break;
    }

    // ── Subscription updated (e.g. cancel_at_period_end) ──────────
    case 'customer.subscription.updated': {
      const subscription = event.data.object;
      const customerId = subscription.customer;

      const status = subscription.cancel_at_period_end ? 'cancelling' : 'active';

      await supabase
        .from('users')
        .update({ subscription_status: status })
        .eq('stripe_customer_id', customerId);

      break;
    }

    default:
      console.log(`Unhandled event type: ${event.type}`);
  }

  // Always return 200 to Stripe so it stops retrying
  res.json({ received: true });
});

module.exports = router;
