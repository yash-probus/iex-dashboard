import { Request, Response } from 'express';
import { DeepPortalService, DeepEventType } from './deep-portal.service';
import { DeepPortalExportService } from './deep-portal.export';

export class DeepPortalController {
  /**
   * GET /api/deep-portal/events
   * Returns all available Short & Medium term events from MSTC DEEP portal
   */
  public static async getEvents(req: Request, res: Response): Promise<void> {
    try {
      const forceRefresh = req.query.refresh === 'true';
      const data = await DeepPortalService.getEventCatalog(forceRefresh);

      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[DeepPortalController] Error getting events:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to retrieve DEEP portal events',
      });
    }
  }

  /**
   * GET /api/deep-portal/events/:aucId
   * Returns parsed auction details & L1/L2 ranked bids for a specific event
   */
  public static async getEventDetail(req: Request, res: Response): Promise<void> {
    try {
      const aucId = String(req.params.aucId);
      const eventType = req.query.eventType
        ? (String(req.query.eventType) as DeepEventType)
        : undefined;
      const forceRefresh = req.query.refresh === 'true';

      const result = await DeepPortalService.getAuctionResult(aucId, {
        eventType,
        forceRefresh,
      });

      res.json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      console.error('[DeepPortalController] Error getting event detail:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to retrieve DEEP auction result',
      });
    }
  }

  /**
   * POST /api/deep-portal/sync
   * Trigger background sync of recent or all DEEP portal events
   */
  public static async triggerSync(req: Request, res: Response): Promise<void> {
    try {
      const mode = req.query.mode === 'all' || req.body?.mode === 'all' ? 'all' : 'recent';
      const status = await DeepPortalService.runSync(mode);

      res.json({
        success: true,
        message: `DEEP Portal sync (${mode}) started in background`,
        data: status,
      });
    } catch (error: any) {
      console.error('[DeepPortalController] Error triggering sync:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to trigger DEEP portal sync',
      });
    }
  }

  /**
   * GET /api/deep-portal/sync/status
   */
  public static async getSyncStatus(_req: Request, res: Response): Promise<void> {
    try {
      const status = DeepPortalService.getSyncStatus();
      res.json({
        success: true,
        data: status,
      });
    } catch (error: any) {
      console.error('[DeepPortalController] Error getting sync status:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to retrieve sync status',
      });
    }
  }

  /**
   * GET /api/deep-portal/export/csv
   */
  public static async exportCsv(req: Request, res: Response): Promise<void> {
    try {
      const aucId = req.query.aucId ? String(req.query.aucId) : undefined;
      const csv = await DeepPortalExportService.generateCsvReport(aucId);

      const dateTag = new Date().toISOString().split('T')[0];
      const fileName = aucId
        ? `DEEP_Portal_Result_${aucId}_${dateTag}.csv`
        : `DEEP_Portal_Results_All_${dateTag}.csv`;

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.send('\uFEFF' + csv);
    } catch (error: any) {
      console.error('[DeepPortalController] Error exporting CSV:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to export CSV report',
      });
    }
  }

  /**
   * GET /api/deep-portal/export/excel
   */
  public static async exportExcel(req: Request, res: Response): Promise<void> {
    try {
      const aucId = req.query.aucId ? String(req.query.aucId) : undefined;
      const buffer = await DeepPortalExportService.generateExcelReport(aucId);

      const dateTag = new Date().toISOString().split('T')[0];
      const fileName = aucId
        ? `DEEP_Portal_Result_${aucId}_${dateTag}.xlsx`
        : `DEEP_Portal_Results_All_${dateTag}.xlsx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Length', buffer.length);
      res.send(buffer);
    } catch (error: any) {
      console.error('[DeepPortalController] Error exporting Excel:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to export Excel report',
      });
    }
  }
}
