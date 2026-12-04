import { apiClient } from './client';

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
  bidType: string;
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

export interface DeepEventCatalogResponse {
  events: DeepEventListItem[];
  catalogUpdatedAt: string | null;
  syncStatus: DeepSyncStatus;
}

export const deepPortalApi = {
  getEvents: async (refresh = false): Promise<DeepEventCatalogResponse> => {
    const res = await apiClient.get('/deep-portal/events', {
      params: refresh ? { refresh: 'true' } : undefined,
    });
    return res.data.data;
  },

  getEventDetail: async (
    aucId: string,
    options?: { eventType?: DeepEventType; refresh?: boolean }
  ): Promise<DeepAuctionResult> => {
    const res = await apiClient.get(`/deep-portal/events/${aucId}`, {
      params: {
        ...(options?.eventType ? { eventType: options.eventType } : {}),
        ...(options?.refresh ? { refresh: 'true' } : {}),
      },
    });
    return res.data.data;
  },

  triggerSync: async (mode: 'recent' | 'all' = 'recent'): Promise<DeepSyncStatus> => {
    const res = await apiClient.post('/deep-portal/sync', { mode });
    return res.data.data;
  },

  getSyncStatus: async (): Promise<DeepSyncStatus> => {
    const res = await apiClient.get('/deep-portal/sync/status');
    return res.data.data;
  },

  exportCsv: async (aucId?: string): Promise<Blob> => {
    const res = await apiClient.get('/deep-portal/export/csv', {
      params: aucId ? { aucId } : undefined,
      responseType: 'blob',
    });
    return res.data;
  },

  exportExcel: async (aucId?: string): Promise<Blob> => {
    const res = await apiClient.get('/deep-portal/export/excel', {
      params: aucId ? { aucId } : undefined,
      responseType: 'blob',
    });
    return res.data;
  },
};
