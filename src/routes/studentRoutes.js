const express = require('express');
const {
  updateMyProfile,
  uploadDocument,
  registerForCourse,
  getMyDashboard,
} = require('../controllers/studentController');
const {
  getCourseContent,
  completeLesson,
  getMyCalendar,
  getMyAnnouncements,
} = require('../controllers/studentContentController');
const learn = require('../controllers/learnController');
const uploadAssignment = require('../middleware/uploadAssignment');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

router.use(protect, authorize('student'));

router.put('/me', updateMyProfile);
router.post('/me/documents', upload.single('document'), uploadDocument);
router.post('/me/register-interest', registerForCourse);
router.get('/me/dashboard', getMyDashboard);

// Phase 2: course content, progress, calendar, announcements
router.get('/me/courses/:courseId/content', getCourseContent);
router.post('/me/lessons/:id/complete', completeLesson);
router.get('/me/courses', learn.getMyCourses);
router.post('/me/lessons/:id/quiz', learn.submitQuiz);
router.post('/me/lessons/:id/assignment', uploadAssignment.single('file'), learn.submitAssignment);
router.get('/me/lessons/:id/file', learn.getLessonFile);
router.get('/me/lessons/:id/video-url', learn.getVideoUrl);
router.get('/me/lessons/:id/my-submission-file', learn.getMySubmissionFile);
router.get('/me/courses/:courseId/certificate', learn.getCertificate);
router.get('/me/calendar', getMyCalendar);
router.get('/me/announcements', getMyAnnouncements);

module.exports = router;
