const mongoose = require('mongoose');
const { Schema } = mongoose;

const resumeSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, default: 'My Resume' },
    template: {
      type: String,
      enum: ['classic', 'compact', 'plain'],
      default: 'classic',
    },
    isBase: { type: Boolean, default: false },
    basics: {
      name: { type: String, default: '' },
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      location: { type: String, default: '' },
      links: [{ type: String }],
      summary: { type: String, default: '' },
    },
    education: [
      {
        institute: { type: String, default: '' },
        degree: { type: String, default: '' },
        from: { type: String, default: '' },
        to: { type: String, default: '' },
        score: { type: String, default: '' },
      },
    ],
    experience: [
      {
        company: { type: String, default: '' },
        role: { type: String, default: '' },
        from: { type: String, default: '' },
        to: { type: String, default: '' },
        points: [{ type: String }],
      },
    ],
    projects: [
      {
        name: { type: String, default: '' },
        stack: [{ type: String }],
        points: [{ type: String }],
      },
    ],
    skills: [{ type: String }],
    certifications: [{ type: String }],
    tailoredFor: {
      job: { type: Schema.Types.ObjectId, ref: 'Job' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Resume', resumeSchema);
