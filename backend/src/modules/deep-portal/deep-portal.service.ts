import axios from 'axios';
import https from 'https';
import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';

export type DeepEventType = 'short' | 'medium';

export interface DeepEventListItem {
  aucId: string;
  eventRef: string;
  eventType: DeepEventType;
  isCached?: boolean;
  periodFormatted?: string;
  requisitionsCount?: number;
  lowestL1?: number | null;
}

export interface DeepBidItem {
  rank: string;
  rankNumber: number;
  bookingQty: number;
  bookingAmount: number;
  allottedQty: number;
  acceptedPrice: number;
  bidType: string; // IPO | RA
}

export interface DeepRequisitionItem {
  slNo: string;
  requisitionDetails: string;
  qtyRequisitioned: number;
  bookedQty: number;
  rawDescription: string;
  supplyPeriodDates: string;
  supplyTimeSlot: string;
  bids: DeepBidItem[];
}

export interface DeepAuctionResult {
  aucId: string;
  eventType: DeepEventType;
  eventRef: string;
  periodRaw: string;
  periodFormatted: string;
  auctionDate: string | null;
  summary: {
    requisitionsCount: number;
    totalBids: number;
    totalRequisitionedMw: number;
    totalBookedMw: number;
    bookedPercent: number;
    unfilledMw: number;
    unfilledPercent: number;
    lowestL1: number | null;
  };
  requisitions: DeepRequisitionItem[];
  fetchedAt: string;
}

export interface DeepSyncStatus {
  isRunning: boolean;
  total: number;
  completed: number;
  percent: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  cachedCount: number;
  catalogCount: number;
}

const DEEP_RESULT_URL = 'https://www.mstcecommerce.com/auctionhome/ppa/admin/Views/deep_result.jsp';
const DATA_DIR = path.join(process.cwd(), 'data');
const CACHE_FILE = path.join(DATA_DIR, 'deep_portal_results.json');
const RETENTION_DAYS = 20;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000; // Refresh once daily (24 hours)
const EVENT_TTL_MS = 24 * 60 * 60 * 1000;   // Cache event results for 24 hours (manual refresh overrides)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
});

const httpClient = axios.create({
  timeout: 25000,
  httpsAgent,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Content-Type': 'application/x-www-form-urlencoded',
    'Origin': 'https://www.mstcecommerce.com',
    'Referer': DEEP_RESULT_URL,
  },
});

interface PersistedDeepStore {
  catalogUpdatedAt: string | null;
  catalog: DeepEventListItem[];
  results: Record<string, DeepAuctionResult>;
}

export class DeepPortalService {
  private static store: PersistedDeepStore | null = null;
  private static inFlightFetches = new Map<string, Promise<DeepAuctionResult>>();
  private static catalogFetchPromise: Promise<DeepEventListItem[]> | null = null;

  private static syncStatus: DeepSyncStatus = {
    isRunning: false,
    total: 0,
    completed: 0,
    percent: 0,
    lastSyncedAt: null,
    lastError: null,
    cachedCount: 0,
    catalogCount: 0,
  };

  /**
   * Load persisted cache from disk if available
   */
  private static ensureStore(): PersistedDeepStore {
    if (this.store) return this.store;

    try {
      if (fs.existsSync(CACHE_FILE)) {
        const raw = fs.readFileSync(CACHE_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as PersistedDeepStore;
        if (parsed && Array.isArray(parsed.catalog) && parsed.results) {
          this.store = parsed;
          this.syncStatus.cachedCount = Object.keys(parsed.results).length;
          this.syncStatus.catalogCount = parsed.catalog.length;
          this.syncStatus.lastSyncedAt = parsed.catalogUpdatedAt;
          return this.store;
        }
      }
    } catch (err: any) {
      console.warn('[DeepPortalService] Failed to read cache file:', err.message);
    }

    this.store = {
      catalogUpdatedAt: null,
      catalog: [],
      results: {},
    };
    return this.store;
  }

  private static saveStore(): void {
    if (!this.store) return;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(CACHE_FILE, JSON.stringify(this.store), 'utf-8');
      this.syncStatus.cachedCount = Object.keys(this.store.results).length;
      this.syncStatus.catalogCount = this.store.catalog.length;
    } catch (err: any) {
      console.warn('[DeepPortalService] Failed to save cache file:', err.message);
    }
  }

  /**
   * Parse auction end/start date from MSTC period string into ISO timestamp
   * e.g. "02/12/2026 14:00:00 To 02/12/2026 16:00:00"
   */
  private static parsePeriodDate(periodRaw: string): string | null {
    const clean = periodRaw.replace(/\s+/g, ' ').trim();
    const matches = [
      ...clean.matchAll(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/g),
    ];
    if (matches.length === 0) return null;

    // Prefer the end timestamp (last match), falling back to start timestamp
    const target = matches[matches.length - 1];
    const day = target[1].padStart(2, '0');
    const month = target[2].padStart(2, '0');
    const year = target[3];
    const hour = target[4].padStart(2, '0');
    const min = target[5].padStart(2, '0');
    const sec = (target[6] || '00').padStart(2, '0');

    const dt = new Date(`${year}-${month}-${day}T${hour}:${min}:${sec}+05:30`);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }

  private static isWithinRetentionWindow(auctionDateIso: string | null, cutoffMs = Date.now() - RETENTION_MS): boolean {
    if (!auctionDateIso) return false;
    const ts = new Date(auctionDateIso).getTime();
    return Number.isFinite(ts) && ts >= cutoffMs;
  }

  /**
   * Remove any persisted auction result data older than 20 days.
   * Note: store.catalog retains ALL listed events from MSTC so none are left out of the dropdown.
   */
  private static pruneOldData(store: PersistedDeepStore): boolean {
    const cutoffMs = Date.now() - RETENTION_MS;
    let changed = false;

    for (const aucId of Object.keys(store.results)) {
      const res = store.results[aucId];
      const dateIso = res.auctionDate || this.parsePeriodDate(res.periodRaw);
      if (!this.isWithinRetentionWindow(dateIso, cutoffMs)) {
        delete store.results[aucId];
        changed = true;
      }
    }

    return changed;
  }

  /**
   * Format date DD.MM.YYYY or DD/MM/YYYY -> DD MMM YYYY
   */
  private static formatIndianDate(dateStr: string): string {
    const m = dateStr.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (!m) return dateStr.trim();
    const day = m[1].padStart(2, '0');
    const monthIdx = parseInt(m[2], 10) - 1;
    const year = m[3];
    const monthName = MONTHS[monthIdx] || m[2];
    return `${day} ${monthName} ${year}`;
  }

  /**
   * Format MSTC period e.g. "02/12/2026 14:00:00 To 02/12/2026 16:00:00"
   * -> "02 Dec 2026, 14:00 – 16:00"
   */
  public static formatPeriod(periodRaw: string): string {
    const clean = periodRaw.replace(/\s+/g, ' ').trim();
    const m = clean.match(
      /^(\d{1,2}[./-]\d{1,2}[./-]\d{4})\s+(\d{1,2}:\d{2})(?::\d{2})?\s+To\s+(\d{1,2}[./-]\d{1,2}[./-]\d{4})\s+(\d{1,2}:\d{2})(?::\d{2})?$/i
    );
    if (!m) return clean;
    const d1 = this.formatIndianDate(m[1]);
    const t1 = m[2].padStart(5, '0');
    const d2 = this.formatIndianDate(m[3]);
    const t2 = m[4].padStart(5, '0');
    if (d1 === d2) {
      return `${d1}, ${t1} – ${t2}`;
    }
    return `${d1}, ${t1} – ${d2}, ${t2}`;
  }

  /**
   * Format MSTC description e.g. "From 01.02.2027:00.00 to 31.01.2028:24.00"
   */
  public static parseSupplyDescription(rawDesc: string): { dates: string; timeSlot: string } {
    const clean = rawDesc.replace(/\s+/g, ' ').trim();
    const m = clean.match(
      /From\s+(\d{1,2}\.\d{1,2}\.\d{4}):(\d{1,2})[.:](\d{2})\s+to\s+(\d{1,2}\.\d{1,2}\.\d{4}):(\d{1,2})[.:](\d{2})/i
    );
    if (!m) {
      return { dates: clean || '-', timeSlot: '' };
    }
    const startDate = this.formatIndianDate(m[1]);
    const startTime = `${m[2].padStart(2, '0')}:${m[3].padStart(2, '0')}`;
    const endDate = this.formatIndianDate(m[4]);
    const endTime = `${m[5].padStart(2, '0')}:${m[6].padStart(2, '0')}`;
    const isRtc = startTime === '00:00' && endTime === '24:00';
    return {
      dates: `${startDate} - ${endDate}`,
      timeSlot: isRtc ? `RTC (${startTime}–${endTime})` : `${startTime}–${endTime}`,
    };
  }

  private static parseNumericMw(text: string): number {
    const cleaned = text.replace(/\(MW\)/gi, '').replace(/MW/gi, '').replace(/,/g, '').trim();
    const val = parseFloat(cleaned);
    return Number.isFinite(val) ? val : 0;
  }

  private static roundNumber(val: number, decimals = 4): number {
    const factor = Math.pow(10, decimals);
    return Math.round(val * factor) / factor;
  }

  /**
   * Fetch event dropdown options from MSTC DEEP portal for short or medium term
   */
  private static async fetchEventListByType(eventType: DeepEventType): Promise<DeepEventListItem[]> {
    const params = new URLSearchParams({
      flag: '2',
      flag1: '2',
      evttype: eventType,
    });

    const response = await httpClient.post(DEEP_RESULT_URL, params.toString());
    const $ = cheerio.load(response.data);
    const items: DeepEventListItem[] = [];
    const seen = new Set<string>();

    $('#auc_id option, select[name="auc_id"] option').each((_, el) => {
      const aucId = ($(el).attr('value') || '').trim();
      const eventRef = $(el).text().replace(/\s+/g, ' ').trim();
      if (!aucId || eventRef.toLowerCase().includes('select event') || seen.has(aucId)) {
        return;
      }
      seen.add(aucId);
      items.push({
        aucId,
        eventRef,
        eventType,
      });
    });

    return items;
  }

  /**
   * Fetch the complete list of Short + Medium term events (leaving none out)
   * and sync detailed results ONLY for the last 20 days.
   */
  private static async syncLast20Days(reportProgress = false): Promise<DeepEventListItem[]> {
    const store = this.ensureStore();
    const cutoffMs = Date.now() - RETENTION_MS;

    const [shortList, mediumList] = await Promise.all([
      this.fetchEventListByType('short'),
      this.fetchEventListByType('medium'),
    ]);

    const fullCatalog: DeepEventListItem[] = [...shortList, ...mediumList];
    const recentResults: Record<string, DeepAuctionResult> = {};

    const scanList = async (list: DeepEventListItem[]) => {
      const BATCH_SIZE = 5;
      let consecutiveOld = 0;

      for (let i = 0; i < list.length; i += BATCH_SIZE) {
        const batch = list.slice(i, i + BATCH_SIZE);
        const batchResults = await Promise.allSettled(
          batch.map((item) => this.fetchAuctionLive(item.aucId, item.eventType, item.eventRef))
        );

        for (let j = 0; j < batch.length; j++) {
          const item = batch[j];
          const settled = batchResults[j];
          if (settled.status !== 'fulfilled') continue;

          const parsed = settled.value;
          const dateIso = parsed.auctionDate || this.parsePeriodDate(parsed.periodRaw);

          if (this.isWithinRetentionWindow(dateIso, cutoffMs)) {
            consecutiveOld = 0;
            recentResults[item.aucId] = parsed;
          } else {
            consecutiveOld += 1;
          }
        }

        if (reportProgress) {
          this.syncStatus.completed = Object.keys(recentResults).length;
          this.syncStatus.cachedCount = Object.keys(recentResults).length;
        }

        // Stop caching older details once we pass 3 consecutive events older than 20 days
        if (consecutiveOld >= 3) {
          break;
        }
      }
    };

    await scanList(shortList);
    await scanList(mediumList);

    if (fullCatalog.length > 0) {
      store.catalog = fullCatalog;
    }
    store.results = recentResults;
    store.catalogUpdatedAt = new Date().toISOString();
    this.pruneOldData(store);
    this.saveStore();

    console.log(
      `[DeepPortalService] Refreshed full catalog (${store.catalog.length} listed events: ${shortList.length} short + ${mediumList.length} medium); retained ${Object.keys(store.results).length} detailed results within last ${RETENTION_DAYS} days`
    );

    return store.catalog;
  }

  /**
   * Retrieve the last 20 days of Short + Medium term events (refreshing daily or on demand)
   */
  public static async getEventCatalog(forceRefresh = false): Promise<{
    events: DeepEventListItem[];
    catalogUpdatedAt: string | null;
    syncStatus: DeepSyncStatus;
  }> {
    const store = this.ensureStore();
    const pruned = this.pruneOldData(store);
    if (pruned) {
      this.saveStore();
    }

    const isStale =
      !store.catalogUpdatedAt ||
      Date.now() - new Date(store.catalogUpdatedAt).getTime() > CATALOG_TTL_MS;

    if (forceRefresh || store.catalog.length === 0 || isStale) {
      if (!this.catalogFetchPromise) {
        this.catalogFetchPromise = (async () => {
          try {
            return await this.syncLast20Days(false);
          } finally {
            this.catalogFetchPromise = null;
          }
        })();
      }
      await this.catalogFetchPromise;
    }

    const enrichedCatalog = store.catalog.map((item) => {
      const cached = store.results[item.aucId];
      if (cached) {
        return {
          ...item,
          isCached: true,
          periodFormatted: cached.periodFormatted,
          requisitionsCount: cached.summary.requisitionsCount,
          lowestL1: cached.summary.lowestL1,
        };
      }
      return { ...item, isCached: false };
    });

    return {
      events: enrichedCatalog,
      catalogUpdatedAt: store.catalogUpdatedAt,
      syncStatus: {
        ...this.syncStatus,
        cachedCount: Object.keys(store.results).length,
        catalogCount: store.catalog.length,
      },
    };
  }

  /**
   * Parse raw MSTC auction result HTML and rank bids ascending by Booking Amount (L1, L2, ...)
   */
  public static parseAuctionHtml(
    html: string,
    aucId: string,
    eventType: DeepEventType,
    fallbackEventRef = ''
  ): DeepAuctionResult {
    const $ = cheerio.load(html);

    let eventRef = fallbackEventRef;
    let periodRaw = '';

    $('table.gridtable tr').each((_, tr) => {
      const label = $(tr).find('th').first().text().trim();
      const val = $(tr).find('td').first().text().replace(/\s+/g, ' ').trim();
      if (/Event Ref/i.test(label) && val) {
        eventRef = val;
      } else if (/Period/i.test(label) && val) {
        periodRaw = val;
      }
    });

    const requisitions: DeepRequisitionItem[] = [];
    const mainTable = $('table.gridtable5').first();

    mainTable.find('> tbody > tr, > tr').each((_, tr) => {
      const bg = ($(tr).attr('bgcolor') || '').toUpperCase();
      if (bg !== '#F2F2F2' && bg !== '#E1E1FF') {
        return;
      }

      const tds = $(tr).children('td');
      if (tds.length < 5) return;

      const slNo = $(tds[0]).text().replace(/\s+/g, ' ').trim();
      const requisitionDetails = $(tds[1]).text().replace(/\s+/g, ' ').trim();
      const qtyRequisitioned = this.parseNumericMw($(tds[2]).text());
      const rawDescription = $(tds[3]).text().replace(/\s+/g, ' ').trim();
      const { dates, timeSlot } = this.parseSupplyDescription(rawDescription);

      // Extract raw bid rows from nested gridtable5
      const rawBids: Omit<DeepBidItem, 'rank' | 'rankNumber'>[] = [];
      $(tds[4])
        .find('table.gridtable5 tr')
        .each((_, btr) => {
          const cells = $(btr)
            .children('td, th')
            .map((_, c) => $(c).text().replace(/\s+/g, ' ').trim())
            .get();

          if (cells.length >= 5) {
            // Skip header row if nested header ever appears
            if (/Booking Quantity/i.test(cells[0])) return;

            const bookingQty = parseFloat(cells[0].replace(/,/g, ''));
            const bookingAmount = parseFloat(cells[1].replace(/,/g, ''));
            const allottedQty = parseFloat(cells[2].replace(/,/g, ''));
            const acceptedPrice = parseFloat(cells[3].replace(/,/g, ''));
            const bidType = cells[4] || '';

            if (Number.isFinite(bookingAmount) || Number.isFinite(bookingQty)) {
              rawBids.push({
                bookingQty: Number.isFinite(bookingQty) ? bookingQty : 0,
                bookingAmount: Number.isFinite(bookingAmount) ? bookingAmount : 0,
                allottedQty: Number.isFinite(allottedQty) ? allottedQty : 0,
                acceptedPrice: Number.isFinite(acceptedPrice) ? acceptedPrice : 0,
                bidType: bidType || '-',
              });
            }
          }
        });

      // Sort ascending by Booking Amount: smallest gets L1, next higher value gets L2, etc.
      rawBids.sort((a, b) => {
        if (a.bookingAmount !== b.bookingAmount) {
          return a.bookingAmount - b.bookingAmount;
        }
        return b.bookingQty - a.bookingQty;
      });

      // Assign dense L1, L2, ... ranks by distinct ascending Booking Amount values
      let currentRankNum = 0;
      let prevAmount: number | null = null;
      const rankedBids: DeepBidItem[] = rawBids.map((bid) => {
        if (prevAmount === null || bid.bookingAmount !== prevAmount) {
          currentRankNum += 1;
          prevAmount = bid.bookingAmount;
        }
        return {
          ...bid,
          rankNumber: currentRankNum,
          rank: `L${currentRankNum}`,
        };
      });

      const bookedQty = this.roundNumber(
        rankedBids.reduce((sum, b) => sum + b.allottedQty, 0),
        4
      );

      requisitions.push({
        slNo,
        requisitionDetails,
        qtyRequisitioned,
        bookedQty,
        rawDescription,
        supplyPeriodDates: dates,
        supplyTimeSlot: timeSlot,
        bids: rankedBids,
      });
    });

    // Event-level KPIs
    const totalRequisitionedMw = this.roundNumber(
      requisitions.reduce((sum, r) => sum + r.qtyRequisitioned, 0),
      4
    );
    const totalBookedMw = this.roundNumber(
      requisitions.reduce((sum, r) => sum + r.bookedQty, 0),
      4
    );
    const unfilledMw = this.roundNumber(Math.max(0, totalRequisitionedMw - totalBookedMw), 4);
    const bookedPercent =
      totalRequisitionedMw > 0 ? Math.round((totalBookedMw / totalRequisitionedMw) * 100) : 0;
    const unfilledPercent =
      totalRequisitionedMw > 0 ? Math.max(0, 100 - bookedPercent) : 0;

    let totalBids = 0;
    let lowestL1: number | null = null;
    for (const req of requisitions) {
      totalBids += req.bids.length;
      for (const bid of req.bids) {
        if (lowestL1 === null || bid.bookingAmount < lowestL1) {
          lowestL1 = bid.bookingAmount;
        }
      }
    }

    const auctionDate = this.parsePeriodDate(periodRaw);

    return {
      aucId,
      eventType,
      eventRef: eventRef || `Event ${aucId}`,
      periodRaw,
      periodFormatted: this.formatPeriod(periodRaw),
      auctionDate,
      summary: {
        requisitionsCount: requisitions.length,
        totalBids,
        totalRequisitionedMw,
        totalBookedMw,
        bookedPercent,
        unfilledMw,
        unfilledPercent,
        lowestL1,
      },
      requisitions,
      fetchedAt: new Date().toISOString(),
    };
  }

  /**
   * Fetch a single auction result live from MSTC without mutating persisted cache
   */
  public static async fetchAuctionLive(
    aucId: string,
    eventType?: DeepEventType,
    fallbackEventRef = ''
  ): Promise<DeepAuctionResult> {
    const existingPromise = this.inFlightFetches.get(aucId);
    if (existingPromise) return existingPromise;

    const store = this.ensureStore();
    const catalogMatch = store.catalog.find(c => c.aucId === aucId);
    const resolvedType: DeepEventType =
      eventType || catalogMatch?.eventType || (fallbackEventRef.includes('/Medium/') ? 'medium' : 'short');
    const resolvedRef = fallbackEventRef || catalogMatch?.eventRef || '';

    const promise = (async () => {
      try {
        const params = new URLSearchParams({
          flag: '1',
          flag1: '1',
          evttype: resolvedType,
          auc_id: aucId,
        });

        const response = await httpClient.post(DEEP_RESULT_URL, params.toString());
        return this.parseAuctionHtml(response.data, aucId, resolvedType, resolvedRef);
      } finally {
        this.inFlightFetches.delete(aucId);
      }
    })();

    this.inFlightFetches.set(aucId, promise);
    return promise;
  }

  /**
   * Fetch a single auction result and persist in cache only if within 20-day retention window
   */
  public static async fetchAndCacheAuctionResult(
    aucId: string,
    eventType?: DeepEventType,
    fallbackEventRef = ''
  ): Promise<DeepAuctionResult> {
    const parsed = await this.fetchAuctionLive(aucId, eventType, fallbackEventRef);
    const store = this.ensureStore();
    const dateIso = parsed.auctionDate || this.parsePeriodDate(parsed.periodRaw);
    if (this.isWithinRetentionWindow(dateIso)) {
      store.results[aucId] = parsed;
    }
    return parsed;
  }

  /**
   * Get single auction result (cached if fresh, else fetch live from MSTC)
   */
  public static async getAuctionResult(
    aucId: string,
    options?: { eventType?: DeepEventType; forceRefresh?: boolean }
  ): Promise<DeepAuctionResult> {
    const store = this.ensureStore();
    if (store.catalog.length === 0) {
      await this.getEventCatalog(false);
    }

    const cached = store.results[aucId];
    const isFresh =
      cached &&
      !options?.forceRefresh &&
      Date.now() - new Date(cached.fetchedAt).getTime() < EVENT_TTL_MS;

    if (isFresh && cached) {
      return cached;
    }

    const result = await this.fetchAndCacheAuctionResult(aucId, options?.eventType);
    const dateIso = result.auctionDate || this.parsePeriodDate(result.periodRaw);
    if (this.isWithinRetentionWindow(dateIso)) {
      this.saveStore();
    }
    return result;
  }

  /**
   * Sync last 20 days of DEEP portal events and prune older data
   */
  public static async runSync(_mode: 'recent' | 'all' = 'recent'): Promise<DeepSyncStatus> {
    if (this.syncStatus.isRunning) {
      return this.syncStatus;
    }

    const store = this.ensureStore();
    this.syncStatus = {
      isRunning: true,
      total: 0,
      completed: 0,
      percent: 10,
      lastSyncedAt: store.catalogUpdatedAt,
      lastError: null,
      cachedCount: Object.keys(store.results).length,
      catalogCount: store.catalog.length,
    };

    (async () => {
      try {
        await this.syncLast20Days(true);
        this.syncStatus.isRunning = false;
        this.syncStatus.lastSyncedAt = new Date().toISOString();
        this.syncStatus.percent = 100;
        this.syncStatus.total = store.catalog.length;
        this.syncStatus.completed = store.catalog.length;
        this.syncStatus.cachedCount = Object.keys(store.results).length;
        this.syncStatus.catalogCount = store.catalog.length;
      } catch (err: any) {
        this.syncStatus.isRunning = false;
        this.syncStatus.lastError = err.message || 'Sync failed';
        console.error('[DeepPortalService] Sync error:', err);
      }
    })();

    return this.syncStatus;
  }

  public static getSyncStatus(): DeepSyncStatus {
    const store = this.ensureStore();
    return {
      ...this.syncStatus,
      cachedCount: Object.keys(store.results).length,
      catalogCount: store.catalog.length,
    };
  }

  /**
   * Return all cached auction results ordered as they appear in the MSTC catalog
   */
  public static async getExportableEvents(aucId?: string): Promise<DeepAuctionResult[]> {
    const store = this.ensureStore();
    if (store.catalog.length === 0) {
      await this.getEventCatalog(false);
    }

    if (aucId) {
      const single = await this.getAuctionResult(aucId);
      return [single];
    }

    // Ensure recent 20-day window is populated if empty
    if (Object.keys(store.results).length === 0) {
      await this.getEventCatalog(true);
    }

    const ordered: DeepAuctionResult[] = [];
    const seen = new Set<string>();

    for (const item of store.catalog) {
      const res = store.results[item.aucId];
      if (res) {
        ordered.push(res);
        seen.add(item.aucId);
      }
    }

    for (const res of Object.values(store.results)) {
      if (!seen.has(res.aucId)) {
        ordered.push(res);
      }
    }

    return ordered;
  }
}
