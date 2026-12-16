const mongoose = require('mongoose');
const { Schema } = mongoose;

const targetSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  company: { type: String, required: true, trim: true },
  careersUrl: { type: String, required: true, trim: true },
  recruiterEmail: { type: String, default: '', trim: true, lowercase: true },
  logoUrl: { type: String, default: '', trim: true },
  keywords: [{ type: String }],
  lastScanAt: { type: Date },
});

const Target = mongoose.model('Target', targetSchema);

const jobSchema = new Schema({
  target: { type: Schema.Types.ObjectId, ref: 'Target', required: true, index: true },
  title: { type: String, default: '' },
  url: { type: String, required: true },
  description: { type: String, default: '' },
  recruiterEmail: { type: String, default: '', trim: true, lowercase: true },
  foundAt: { type: Date, default: Date.now },
});

jobSchema.index({ target: 1, url: 1 }, { unique: true });
const Job = mongoose.model('Job', jobSchema);

const applicationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
    resume: { type: Schema.Types.ObjectId, ref: 'Resume' },
    status: {
      type: String,
      enum: [
        'DISCOVERED',
        'TAILORED',
        'PENDING_APPROVAL',
        'APPLIED',
        'FAILED',
        'NEEDS_REVIEW',
      ],
      default: 'DISCOVERED',
    },
    note: { type: String, default: '' },
    keywords: [{ type: String }],
    changes: [{ type: String }],
    history: [
      {
        status: { type: String, required: true },
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

const Application = mongoose.model('Application', applicationSchema);

module.exports = { Target, Job, Application };
