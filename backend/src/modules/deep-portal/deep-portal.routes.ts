import { Router } from 'express';
import { DeepPortalController } from './deep-portal.controller';

const router = Router();

router.get('/events', DeepPortalController.getEvents);
router.get('/events/:aucId', DeepPortalController.getEventDetail);
router.post('/sync', DeepPortalController.triggerSync);
router.get('/sync/status', DeepPortalController.getSyncStatus);
router.get('/export/csv', DeepPortalController.exportCsv);
router.get('/export/excel', DeepPortalController.exportExcel);

export default router;
