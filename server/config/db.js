const mongoose = require('mongoose');

// MongoDB (a Docker container) and this server can now both auto-start at
// login independently, so there's no guarantee Mongo is reachable yet when
// this runs first - retry with a delay instead of giving up. Retries forever
// (not just for a few minutes): a slow first boot (Windows update, cold
// Docker/WSL2 start) can take longer than any fixed timeout, and giving up
// permanently would leave the backend running but never able to reach the
// database until someone notices and restarts it by hand.
const RETRY_DELAY_MS = 5000;

const connectDB = async () => {
  let attempt = 0;
  for (;;) {
    attempt += 1;
    try {
      await mongoose.connect(process.env.MONGO_URI);
      console.log('[db] MongoDB connected successfully');
      return;
    } catch (err) {
      console.error(`[db] MongoDB connection attempt ${attempt} failed:`, err.message);
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
};

module.exports = connectDB;
