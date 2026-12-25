const express = require('express');
const router = express.Router();
const {
  getEmployees,
  getEmployeeById,
  getAllEmployeesAvailability,
  getEmployeeAvailability,
} = require('../controllers/employeeController');

router.get('/', getEmployees);
router.get('/availability', getAllEmployeesAvailability);
router.get('/all/availability', getAllEmployeesAvailability);
router.get('/:id/availability', getEmployeeAvailability);
router.get('/:id', getEmployeeById);

module.exports = router;
