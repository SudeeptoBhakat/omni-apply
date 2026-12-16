const serverless = require('serverless-http');
const mongoose = require('mongoose');
const app = require('./server');

const globalKey = '__omniapplyMongoose';
if (!global[globalKey]) {
  global[globalKey] = { conn: null, promise: null };
}
const cached = global[globalKey];

async function connectDb() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not configured');
  if (!cached.promise) {
    cached.promise = mongoose
      .connect(process.env.MONGO_URI, { bufferCommands: false })
      .then((m) => {
        cached.conn = m.connection;
        return m.connection;
      })
      .catch((err) => {
        cached.promise = null;
        throw err;
      });
  }
  return cached.promise;
}

const serverlessHandler = serverless(app);

module.exports = async (req, res) => {
  try {
    await connectDb();
  } catch (err) {
    console.error('MongoDB connection failed:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Database connection failed' }));
    return;
  }
  return serverlessHandler(req, res);
};
