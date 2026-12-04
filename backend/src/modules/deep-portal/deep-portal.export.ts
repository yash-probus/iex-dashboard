import * as ExcelJS from 'exceljs';
import { DeepPortalService, DeepAuctionResult } from './deep-portal.service';

interface ExportFlatRow {
  eventRef: string;
  eventType: string;
  auctionPeriod: string;
  slNo: string;
  requisitionDetails: string;
  qtyRequisitioned: number;
  requisitionBooked: number;
  supplyPeriodDates: string;
  supplyTimeSlot: string;
  rank: string;
  bookingQty: number | string;
  bookingAmount: number | string;
  allottedQty: number | string;
  acceptedPrice: number | string;
  bidType: string;
}

export class DeepPortalExportService {
  private static flattenEvents(events: DeepAuctionResult[]): ExportFlatRow[] {
    const rows: ExportFlatRow[] = [];

    for (const ev of events) {
      if (!ev.requisitions || ev.requisitions.length === 0) {
        rows.push({
          eventRef: ev.eventRef,
          eventType: ev.eventType === 'medium' ? 'Medium Term' : 'Short Term',
          auctionPeriod: ev.periodFormatted || ev.periodRaw || '-',
          slNo: '-',
          requisitionDetails: 'No requisitions',
          qtyRequisitioned: 0,
          requisitionBooked: 0,
          supplyPeriodDates: '-',
          supplyTimeSlot: '-',
          rank: '-',
          bookingQty: '-',
          bookingAmount: '-',
          allottedQty: '-',
          acceptedPrice: '-',
          bidType: '-',
        });
        continue;
      }

      for (const req of ev.requisitions) {
        if (!req.bids || req.bids.length === 0) {
          rows.push({
            eventRef: ev.eventRef,
            eventType: ev.eventType === 'medium' ? 'Medium Term' : 'Short Term',
            auctionPeriod: ev.periodFormatted || ev.periodRaw || '-',
            slNo: req.slNo,
            requisitionDetails: req.requisitionDetails,
            qtyRequisitioned: req.qtyRequisitioned,
            requisitionBooked: req.bookedQty,
            supplyPeriodDates: req.supplyPeriodDates,
            supplyTimeSlot: req.supplyTimeSlot || '-',
            rank: '-',
            bookingQty: '-',
            bookingAmount: '-',
            allottedQty: '-',
            acceptedPrice: '-',
            bidType: '-',
          });
          continue;
        }

        for (const bid of req.bids) {
          rows.push({
            eventRef: ev.eventRef,
            eventType: ev.eventType === 'medium' ? 'Medium Term' : 'Short Term',
            auctionPeriod: ev.periodFormatted || ev.periodRaw || '-',
            slNo: req.slNo,
            requisitionDetails: req.requisitionDetails,
            qtyRequisitioned: req.qtyRequisitioned,
            requisitionBooked: req.bookedQty,
            supplyPeriodDates: req.supplyPeriodDates,
            supplyTimeSlot: req.supplyTimeSlot || '-',
            rank: bid.rank,
            bookingQty: bid.bookingQty,
            bookingAmount: bid.bookingAmount,
            allottedQty: bid.allottedQty,
            acceptedPrice: bid.acceptedPrice,
            bidType: bid.bidType,
          });
        }
      }
    }

    return rows;
  }

  private static escapeCsvCell(val: unknown): string {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  /**
   * Generate CSV export for all cached events or a specific aucId
   */
  public static async generateCsvReport(aucId?: string): Promise<string> {
    const events = await DeepPortalService.getExportableEvents(aucId);
    const flatRows = this.flattenEvents(events);

    const headers = [
      'Event Ref. No.',
      'Event Type',
      'Auction Period',
      'Sl.No.',
      'Requisition Details',
      'Qty Requisitioned (MW)',
      'Booked Qty (MW)',
      'Supply Period',
      'Time Slot',
      'Rank',
      'Booking Qty (MW)',
      'Booking Amount (Rs/kWh)',
      'Allotted Qty (MW)',
      'Accepted Price (Rs/kWh)',
      'Type (IPO/RA)',
    ];

    const lines = [headers.map(h => this.escapeCsvCell(h)).join(',')];
    for (const r of flatRows) {
      lines.push(
        [
          r.eventRef,
          r.eventType,
          r.auctionPeriod,
          r.slNo,
          r.requisitionDetails,
          r.qtyRequisitioned,
          r.requisitionBooked,
          r.supplyPeriodDates,
          r.supplyTimeSlot,
          r.rank,
          r.bookingQty,
          r.bookingAmount,
          r.allottedQty,
          r.acceptedPrice,
          r.bidType,
        ]
          .map(cell => this.escapeCsvCell(cell))
          .join(',')
      );
    }

    return lines.join('\r\n');
  }

  /**
   * Generate formatted Excel workbook with Summary & Detailed Bids sheets
   */
  public static async generateExcelReport(aucId?: string): Promise<Buffer> {
    const events = await DeepPortalService.getExportableEvents(aucId);
    const flatRows = this.flattenEvents(events);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Prolt Energy - IEX Dashboard';
    workbook.lastModifiedBy = 'DEEP Portal Results';
    workbook.created = new Date();
    workbook.modified = new Date();

    const headerFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F172A' },
    };
    const headerFont: Partial<ExcelJS.Font> = {
      name: 'Calibri',
      size: 11,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    const borderStyle: Partial<ExcelJS.Borders> = {
      top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    };

    // Sheet 1: Event Summary
    const wsSummary = workbook.addWorksheet('Event Summary');
    wsSummary.mergeCells('A1:I1');
    const sBanner = wsSummary.getCell('A1');
    sBanner.value = 'MSTC DEEP Portal - Reverse Auction Results Summary';
    sBanner.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    sBanner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    sBanner.alignment = { vertical: 'middle', horizontal: 'center' };
    wsSummary.getRow(1).height = 28;

    wsSummary.getRow(3).values = [
      'Sl.No.',
      'Event Ref. No.',
      'Event Type',
      'Auction Period',
      'Requisitions',
      'Total Bids',
      'Requisitioned (MW)',
      'Booked (MW)',
      'Lowest L1 (₹/kWh)',
    ];
    wsSummary.getRow(3).height = 24;
    wsSummary.getRow(3).eachCell(cell => {
      cell.fill = headerFill;
      cell.font = headerFont;
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = borderStyle;
    });

    events.forEach((ev, idx) => {
      const row = wsSummary.getRow(idx + 4);
      row.values = [
        idx + 1,
        ev.eventRef,
        ev.eventType === 'medium' ? 'Medium Term' : 'Short Term',
        ev.periodFormatted || ev.periodRaw || '-',
        ev.summary.requisitionsCount,
        ev.summary.totalBids,
        ev.summary.totalRequisitionedMw,
        ev.summary.totalBookedMw,
        ev.summary.lowestL1 !== null ? ev.summary.lowestL1 : '-',
      ];
      row.eachCell((cell, colNumber) => {
        cell.border = borderStyle;
        cell.font = { name: 'Calibri', size: 10 };
        cell.alignment = {
          vertical: 'middle',
          horizontal: colNumber === 2 || colNumber === 4 ? 'left' : 'center',
        };
      });
    });

    wsSummary.columns = [
      { width: 8 },
      { width: 48 },
      { width: 14 },
      { width: 28 },
      { width: 14 },
      { width: 12 },
      { width: 18 },
      { width: 15 },
      { width: 18 },
    ];

    // Sheet 2: Detailed Bid Results
    const wsBids = workbook.addWorksheet('RA Bid Results');
    wsBids.getRow(1).values = [
      'Event Ref. No.',
      'Event Type',
      'Auction Period',
      'Sl.No.',
      'Requisition Details',
      'Qty Requisitioned (MW)',
      'Booked Qty (MW)',
      'Supply Period',
      'Time Slot',
      'Rank',
      'Booking Qty (MW)',
      'Booking Amount (₹/kWh)',
      'Allotted Qty (MW)',
      'Accepted Price (₹/kWh)',
      'Type (IPO/RA)',
    ];
    wsBids.getRow(1).height = 26;
    wsBids.getRow(1).eachCell(cell => {
      cell.fill = headerFill;
      cell.font = headerFont;
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = borderStyle;
    });

    flatRows.forEach((r, idx) => {
      const row = wsBids.getRow(idx + 2);
      row.values = [
        r.eventRef,
        r.eventType,
        r.auctionPeriod,
        r.slNo,
        r.requisitionDetails,
        r.qtyRequisitioned,
        r.requisitionBooked,
        r.supplyPeriodDates,
        r.supplyTimeSlot,
        r.rank,
        r.bookingQty,
        r.bookingAmount,
        r.allottedQty,
        r.acceptedPrice,
        r.bidType,
      ];
      row.eachCell((cell, colNumber) => {
        cell.border = borderStyle;
        const isL1 = r.rank === 'L1' && (colNumber === 10 || colNumber === 12);
        cell.font = {
          name: 'Calibri',
          size: 10,
          bold: isL1,
          color: isL1 ? { argb: 'FF047857' } : undefined,
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal: [1, 3, 5, 8, 9].includes(colNumber) ? 'left' : 'center',
        };
      });
    });

    wsBids.columns = [
      { width: 44 },
      { width: 14 },
      { width: 26 },
      { width: 8 },
      { width: 32 },
      { width: 20 },
      { width: 16 },
      { width: 26 },
      { width: 18 },
      { width: 10 },
      { width: 18 },
      { width: 22 },
      { width: 18 },
      { width: 22 },
      { width: 14 },
    ];

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
}
