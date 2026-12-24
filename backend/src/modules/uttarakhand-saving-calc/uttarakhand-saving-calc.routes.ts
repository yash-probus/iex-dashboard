import { Router } from 'express';
import { UttarakhandSavingCalcController } from './uttarakhand-saving-calc.controller';
import { authMiddleware } from '../../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);

// CRUD Endpoints
router.get('/entries', UttarakhandSavingCalcController.getAll);
router.get('/entries/resource-defaults', UttarakhandSavingCalcController.getResourceDefaults);
router.post('/entries', UttarakhandSavingCalcController.create);
router.get('/entries/:id', UttarakhandSavingCalcController.getById);
router.put('/entries/:id', UttarakhandSavingCalcController.update);
router.delete('/entries/:id', UttarakhandSavingCalcController.delete);

// History & Overview Endpoints
router.get('/entries/:id/history', UttarakhandSavingCalcController.getHistory);
router.get('/entries/:id/client-overview', UttarakhandSavingCalcController.getClientOverview);

// Calculation & Export Endpoints
router.get('/entries/:id/calculate', UttarakhandSavingCalcController.calculateSavings);
router.get('/entries/:id/market-decision', UttarakhandSavingCalcController.calculateMarketDecision);

// Demand Shift
router.post('/entries/:id/demand-shift-insights', UttarakhandSavingCalcController.getDemandShiftInsights);

// Exports
router.get('/entries/:id/export-excel', UttarakhandSavingCalcController.exportExcel);
router.get('/entries/:id/demand-shift-insights/export-excel', UttarakhandSavingCalcController.exportDemandShiftExcel);

export default router;
