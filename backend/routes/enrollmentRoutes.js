const express = require('express');
const Razorpay = require('razorpay');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const User = require('../models/User');
const { protect, adminOnly } = require('../middleware/auth');
const sendMail = require('../utils/mailer');

const router = express.Router();

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

// Step 1: Create Razorpay test order
router.post('/create-order', protect, async (req, res) => {
  try {
    const course = await Course.findById(req.body.courseId);
    if (!course) return res.status(404).json({ message: 'Course not found' });

    const order = await razorpay.orders.create({
      amount: course.price * 100, // paise
      currency: 'INR',
      receipt: `rcpt_${Date.now()}`
    });

    res.json({ order, key: process.env.RAZORPAY_KEY_ID });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Step 2: Confirm enrollment after payment success
router.post('/confirm', protect, async (req, res) => {
  try {
    const { courseId, paymentId } = req.body;
    const exists = await Enrollment.findOne({ user: req.user.id, course: courseId });
    if (exists) return res.json(exists);

    const enrollment = await Enrollment.create({
      user: req.user.id,
      course: courseId,
      paymentId
    });

    const user = await User.findById(req.user.id);
    const course = await Course.findById(courseId);
    if (user && course) {
      await sendMail(user.email, 'Enrollment Confirmed', `You are now enrolled in ${course.title}.`);
    }

    res.status(201).json(enrollment);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get logged-in user's enrolled courses
router.get('/my-courses', protect, async (req, res) => {
  try {
    const list = await Enrollment.find({ user: req.user.id }).populate('course');
    res.json(list);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Toggle lesson completion
router.patch('/:enrollmentId/lesson', protect, async (req, res) => {
  try {
    const { lessonId } = req.body;
    const enrollment = await Enrollment.findOne({
      _id: req.params.enrollmentId,
      user: req.user.id
    });
    if (!enrollment) return res.status(404).json({ message: 'Enrollment not found' });

    const idx = enrollment.completedLessons.indexOf(lessonId);
    if (idx > -1) {
      enrollment.completedLessons.splice(idx, 1);
    } else {
      enrollment.completedLessons.push(lessonId);
    }

    await enrollment.save();
    res.json(enrollment);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin: view all enrollments
router.get('/all', protect, adminOnly, async (req, res) => {
  try {
    const data = await Enrollment.find()
      .populate('user', 'name email')
      .populate('course', 'title price');
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;