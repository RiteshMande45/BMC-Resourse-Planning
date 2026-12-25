const express = require('express');
const router = express.Router();
const {
  getAllocations,
  getAllocationById,
  createAllocation,
  updateAllocation,
  deleteAllocation,
  calculateResourceAllocation,
} = require('../controllers/allocationController');

router.get('/', getAllocations);
router.post('/calculate', calculateResourceAllocation);
router.post('/', createAllocation);
router.get('/:id', getAllocationById);
router.put('/:id', updateAllocation);
router.patch('/:id', updateAllocation);
router.delete('/:id', deleteAllocation);

module.exports = router;
