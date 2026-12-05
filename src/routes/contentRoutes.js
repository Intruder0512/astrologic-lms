const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const uploadMaterial = require('../middleware/uploadMaterial');
const c = require('../controllers/contentController');
const g = require('../controllers/gradingController');

const router = express.Router();
router.use(protect, authorize('admin', 'instructor'));

router.get('/courses', c.listManageableCourses);
router.get('/courses/:courseId/outline', c.getOutline);
router.get('/courses/:courseId/batches', c.getBatches);
router.put('/courses/:courseId/reorder', c.reorder);
router.post('/courses/:courseId/modules', c.createModule);
router.put('/modules/:id', c.updateModule);
router.delete('/modules/:id', c.deleteModule);
router.post('/modules/:moduleId/lessons', c.createLesson);
router.put('/lessons/:id', c.updateLesson);
router.delete('/lessons/:id', c.deleteLesson);
router.post('/lessons/:id/pdf', uploadMaterial.single('file'), c.uploadLessonPdf);
router.get('/lessons/:id/file', g.getLessonFileStaff);
router.get('/storage-status', c.storageStatus);
router.post('/lessons/:id/video-upload', c.requestVideoUpload);
router.post('/lessons/:id/video-complete', c.completeVideoUpload);
router.get('/lessons/:id/video-url', c.getVideoUrlStaff);

router.get('/courses/:courseId/announcements', c.listAnnouncements);
router.post('/announcements', c.postAnnouncement);

router.get('/courses/:courseId/submissions', g.listSubmissions);
router.put('/submissions/:id/grade', g.gradeSubmission);
router.get('/submissions/:id/file', g.getSubmissionFile);
router.get('/courses/:courseId/report', g.courseReport);

module.exports = router;
