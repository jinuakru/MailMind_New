// src/routes/generate.js
const express = require('express');
const fetch = require('node-fetch');
const supabase = require('../lib/supabase');
const { requireAuth, requireSubscription } = require('../middleware/auth');

const router = express.Router();

// Free tier limit (emails per month for non-subscribers)
const FREE_TIER_LIMIT = 10;

// ── POST /generate ─────────────────────────────────────────────────
// requireAuth checks JWT token
// requireSubscription checks if user has active Stripe subscription
router.post('/', requireAuth, async (req, res) => {
  const { recipient, tone, goal, length, notes } = req.body;

  if (!notes) {
    return res.status(400).json({ error: 'Notes field is required' });
  }

  // Fetch user to check subscription + usage
  const { data: user, error: userError } = await supabase
    .from('users')
    .select('is_subscribed, usage_count, usage_reset_at')
    .eq('id', req.userId)
    .single();

  if (userError || !user) {
    return res.status(404).json({ error: 'User not found' });
  }

  // Check if free tier usage needs monthly reset
  const now = new Date();
  const resetAt = user.usage_reset_at ? new Date(user.usage_reset_at) : null;
  const shouldReset = !resetAt || (now - resetAt) > 30 * 24 * 60 * 60 * 1000;

  let currentUsage = shouldReset ? 0 : (user.usage_count || 0);

  // Enforce free tier limit for non-subscribers
  if (!user.is_subscribed && currentUsage >= FREE_TIER_LIMIT) {
    return res.status(403).json({
      error: `Free tier limit reached (${FREE_TIER_LIMIT} emails/month). Upgrade to continue.`,
      upgrade_required: true,
      usage: currentUsage,
      limit: FREE_TIER_LIMIT
    });
  }

  // Build prompt
  const lengthGuide = {
    short: '3-4 lines total',
    medium: '1-2 short paragraphs',
    long: '2-3 paragraphs with detail'
  }[length] || '1-2 short paragraphs';

  const recipientNote = recipient ? `The recipient is: ${recipient}.` : '';

  const prompt = `You are a world-class communication specialist. Write a clear, concise email based on the inputs below. Avoid fluff, filler phrases, and unnecessary words. Every sentence must earn its place.

${recipientNote}
Tone: ${tone || 'professional'}
Goal: ${goal || 'communicate clearly'}
Desired length: ${lengthGuide}
User's raw notes: ${notes}

Respond ONLY with a JSON object (no markdown, no backticks):
{
  "subject": "Subject line here",
  "body": "Email body here with \\n for line breaks",
  "tips": ["tip1", "tip2", "tip3"]
}

Tips should be 3 short writing improvement observations specific to this email.`;

  try {
    // Call Anthropic API using YOUR key (user never sees it)
    const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }]
      })
    });

    if (!anthropicRes.ok) {
      const errData = await anthropicRes.json();
      console.error('Anthropic error:', errData);
      return res.status(502).json({ error: 'AI service error. Please try again.' });
    }

    const data = await anthropicRes.json();
    const text = data.content.map(i => i.text || '').join('');
    const clean = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(clean);

    // Increment usage count
    const newUsage = currentUsage + 1;
    await supabase
      .from('users')
      .update({
        usage_count: newUsage,
        usage_reset_at: shouldReset ? now.toISOString() : user.usage_reset_at
      })
      .eq('id', req.userId);

    res.json({
      subject: parsed.subject,
      body: parsed.body,
      tips: parsed.tips || [],
      usage: { count: newUsage, limit: user.is_subscribed ? null : FREE_TIER_LIMIT }
    });

  } catch (err) {
    console.error('Generate error:', err);
    res.status(500).json({ error: 'Failed to generate email. Please try again.' });
  }
});

module.exports = router;
