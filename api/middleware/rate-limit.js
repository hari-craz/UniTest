'use strict';

/** Rate-limit bucket for a login attempt: scoped per organization + identity. */
function loginLimiterKey(body, ip) {
  const identity = String(body?.regNo || body?.email || ip || '').toLowerCase().trim();
  if (!identity) return '';
  const org = String(body?.orgSlug || '').toLowerCase().trim();
  return `login:ratelimit:${org ? `${org}:` : ''}${identity}`;
}

/**
 * Create login rate-limit middleware using Redis.
 */
function createLoginRateLimitMiddleware(redisClient) {
  return async function loginRateLimitMiddleware(req, res, next) {
    try {
      const limiterKey = loginLimiterKey(req.body, req.ip);
      if (!limiterKey) {
        return next();
      }

      const current = await redisClient.incr(limiterKey);
      if (current === 1) {
        await redisClient.expire(limiterKey, 15 * 60); // 15-minute window
      }

      const maxAttempts = 5;
      if (current > maxAttempts) {
        return res.status(429).json({
          error: 'Too many login attempts. Try again in 15 minutes.',
        });
      }

      req.loginAttemptCount = current;
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { createLoginRateLimitMiddleware, loginLimiterKey };
