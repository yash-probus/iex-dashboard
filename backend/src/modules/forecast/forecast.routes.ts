import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import { ForecastController } from './forecast.controller';

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Forecast
 *   description: Market Selection Recommendation endpoints
 */

/**
 * @swagger
 * /api/forecast/market-selection:
 *   get:
 *     summary: Get market selection forecast
 *     tags: [Forecast]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Market selection forecast
 */
router.get('/market-selection', asyncHandler(ForecastController.getMarketSelectionForecast));

export default router;
