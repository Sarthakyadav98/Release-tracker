const mongoose = require('mongoose');

function isHttpUrl(value) {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

const serviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]{2,40}$/, 'name must be 2-40 lowercase letters, digits or hyphens'],
    },
    team: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 40,
    },
    repoUrl: {
      type: String,
      trim: true,
      validate: {
        validator: (value) => value == null || value === '' || isHttpUrl(value),
        message: 'repoUrl must be a valid http or https URL',
      },
    },
    description: {
      type: String,
      trim: true,
      maxlength: 200,
    },
  },
  { timestamps: true }
);

const Service = mongoose.model('Service', serviceSchema);

module.exports = { Service };
