const mongoose = require('mongoose');
const { isDbConnected, waitForConnection } = require('../config/db');

// How long a request may wait for a connection that is still being set up.
// Hostinger stops the Node process after 5 idle minutes, so the request that
// wakes it up arrives before MongoDB has connected (usually well under a
// second). Waiting briefly lets that request succeed instead of failing.
const CONNECTING_WAIT_MS = 10000;
const CONNECTING = 2; // mongoose.connection.readyState

// One shared wait, so a burst of requests during startup adds one listener.
let pendingWait = null;
const waitWhileConnecting = () => {
  if (!pendingWait) {
    pendingWait = waitForConnection(CONNECTING_WAIT_MS)
      .then(() => true, () => false)
      .finally(() => { pendingWait = null; });
  }
  return pendingWait;
};

const unavailable = (res) =>
  res.status(503).json({
    success: false,
    message: 'Database temporarily unavailable. Please try again in a moment.',
  });

// Guards routes that need the database. If the connection is being set up,
// the request waits for it (cold start). If the database is down (between
// db.js retries), it returns a clean 503 immediately instead of hanging, so
// the server stays responsive during an outage.
const requireDb = async (req, res, next) => {
  if (isDbConnected()) return next();

  if (mongoose.connection.readyState === CONNECTING && (await waitWhileConnecting())) {
    return next();
  }

  return unavailable(res);
};

module.exports = requireDb;
