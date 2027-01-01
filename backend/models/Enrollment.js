const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  paymentId: { type: String, required: true },
  completedLessons: [{ type: String }] // stores lesson _id strings
}, { timestamps: true });

module.exports = mongoose.model('Enrollment', enrollmentSchema);