const express = require('express');
const router = express.Router();
const {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
  getProjectTasks,
  getProjectMatches,
  previewSkillMatches,
  getProjectStaffing,
  addProjectDocument,
} = require('../controllers/projectController');

router.get('/', getProjects);
router.post('/', createProject);
router.post('/match-preview', previewSkillMatches);
router.get('/:id', getProjectById);
router.put('/:id', updateProject);
router.patch('/:id', updateProject);
router.delete('/:id', deleteProject);
router.get('/:id/tasks', getProjectTasks);
router.get('/:id/matches', getProjectMatches);
router.get('/:id/staffing', getProjectStaffing);
router.post('/:id/documents', addProjectDocument);

module.exports = router;
