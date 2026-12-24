import { apiClient } from './client';
import { downloadBlob } from '../utils/downloadBlob';

export interface CustomTodSlot {
  id?: string;
  name?: string;
  startTime: string; // "HH:MM" e.g. "05:00"
  endTime: string;   // "HH:MM" e.g. "08:00"
  consumptionKwh: number;
  effectivePrice: number; // Discom exact price in Rs/kWh
}

export interface UttarakhandSavingCalcEntry {
  id: string;
  clientName: string;
  industryName: string;
  address: string;
  sanctionedLoadKw?: number;
  stateCode?: string;
  discom?: string;
  consumerCategory?: string;
  voltageLevel?: string;
  proltMargin?: number;
  traderMargin?: number;
  meteringCharges?: number | null;
  consultancyFee?: number;
  probusPlatformFee?: number;
  todConsumptions?: Record<string, { slots: CustomTodSlot[] } | any>;
  applyElectricityDuty?: boolean;
  electricityDutyPercent?: number;
  fppaChargePercent?: number;
  demandChargeKwRate?: number;
  billedDemandKv?: number | null;
  powerFactor?: number | null;
  arrearAmount?: number | null;
  currentLpsc?: number | null;
  billDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface CalculationResult {
  clientId: string;
  clientName: string;
  sanctionedLoad: number;
  maxEnergyPerSlot: number;
  totalEnergyKwh: number;
  totalMarketEnergyKwh: number;
  totalBaselineCost: number;
  totalOptimizedCost: number;
  totalSavings: number;
}

export interface MarketDecisionResult {
  clientId: string;
  clientName: string;
  slotsData: any[];
  todSummaries: any[];
  totalEnergyKwh: number;
  totalMarketEnergyKwh: number;
  totalBaselineCost: number;
  fullBaselineDiscomCost: number;
  totalLandedExchangeCost: number;
  totalDiscomAfterProlt: number;
  totalOptimizedCost: number;
  totalSavings: number;
  demandCharge: number;
  electricityDuty: number;
  arrearAmount: number;
  currentLpsc: number;
  discom?: string;
  oaDetailed?: any;
}

export const fetchUttarakhandSavingEntries = async (): Promise<UttarakhandSavingCalcEntry[]> => {
  const response = await apiClient.get('/uttarakhand-saving-calc/entries');
  return response.data.data;
};

export const fetchUttarakhandSavingEntryById = async (id: string, version?: number): Promise<UttarakhandSavingCalcEntry> => {
  const url = version ? `/uttarakhand-saving-calc/entries/${id}?version=${version}` : `/uttarakhand-saving-calc/entries/${id}`;
  const response = await apiClient.get(url);
  return response.data.data;
};

export const fetchResourceDefaults = async (params: {
  stateCode?: string;
  discom?: string;
  consumerCategory?: string;
  voltageLevel?: string;
  monthStr?: string;
}): Promise<{ fppaChargePercent: number; demandChargeKwRate: number; electricityDutyPercent: number }> => {
  const response = await apiClient.get('/uttarakhand-saving-calc/entries/resource-defaults', { params });
  return response.data.data || { fppaChargePercent: 10.0, demandChargeKwRate: 250.0, electricityDutyPercent: 5.0 };
};

export const createUttarakhandSavingEntry = async (data: Partial<UttarakhandSavingCalcEntry>): Promise<UttarakhandSavingCalcEntry> => {
  const response = await apiClient.post('/uttarakhand-saving-calc/entries', data);
  return response.data.data;
};

export const updateUttarakhandSavingEntry = async (id: string, data: Partial<UttarakhandSavingCalcEntry>): Promise<UttarakhandSavingCalcEntry> => {
  const response = await apiClient.put(`/uttarakhand-saving-calc/entries/${id}`, data);
  return response.data.data;
};

export const deleteUttarakhandSavingEntry = async (id: string): Promise<void> => {
  await apiClient.delete(`/uttarakhand-saving-calc/entries/${id}`);
};

export const calculateUttarakhandSaving = async (id: string, month?: string, version?: number): Promise<CalculationResult> => {
  let url = `/uttarakhand-saving-calc/entries/${id}/calculate`;
  const params: string[] = [];
  if (month) params.push(`month=${month}`);
  if (version) params.push(`version=${version}`);
  if (params.length > 0) url += `?${params.join('&')}`;

  const response = await apiClient.get(url);
  return response.data.data;
};

export const calculateMarketDecisionUk = async (id: string, month?: string, version?: number): Promise<MarketDecisionResult> => {
  let url = `/uttarakhand-saving-calc/entries/${id}/market-decision`;
  const params: string[] = [];
  if (month) params.push(`monthStr=${month}`);
  if (version) params.push(`version=${version}`);
  if (params.length > 0) url += `?${params.join('&')}`;

  const response = await apiClient.get(url);
  return response.data.data;
};

export const fetchClientOverviewUk = async (id: string): Promise<any> => {
  const response = await apiClient.get(`/uttarakhand-saving-calc/entries/${id}/client-overview`);
  return response.data.data;
};

export const fetchEntryHistoryUk = async (id: string): Promise<any[]> => {
  const response = await apiClient.get(`/uttarakhand-saving-calc/entries/${id}/history`);
  return response.data.data;
};

export const exportSavingsExcelUk = async (id: string, targetMonth?: string, version?: number, customerName?: string): Promise<void> => {
  const queryParams: string[] = [`_t=${Date.now()}`];
  if (targetMonth) {
    queryParams.push(`month=${targetMonth}`);
  }
  if (version) {
    queryParams.push(`version=${version}`);
  }
  const queryString = `?${queryParams.join('&')}`;

  const response = await apiClient.get(`/uttarakhand-saving-calc/entries/${id}/export-excel${queryString}`, {
    responseType: 'blob'
  });

  const blob = new Blob([response.data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const safeName = (customerName || 'Client').replace(/[^a-zA-Z0-9_\-]/g, '_');
  const filename = `${safeName}_Custom_TOD_Savings_Analysis${targetMonth ? `_${targetMonth}` : ''}.xlsx`;

  downloadBlob(blob, filename);
};

export const exportDemandShiftExcelUk = async (id: string, targetMonth?: string, version?: number, customerName?: string): Promise<void> => {
  const queryParams: string[] = [`_t=${Date.now()}`];
  if (targetMonth) {
    queryParams.push(`month=${targetMonth}`);
  }
  if (version) {
    queryParams.push(`version=${version}`);
  }
  const queryString = `?${queryParams.join('&')}`;

  const response = await apiClient.get(`/uttarakhand-saving-calc/entries/${id}/demand-shift-insights/export-excel${queryString}`, {
    responseType: 'blob'
  });

  const blob = new Blob([response.data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const safeName = (customerName || 'Client').replace(/[^a-zA-Z0-9_\-]/g, '_');
  const filename = `${safeName}_Custom_TOD_Demand_Shift_Analysis${targetMonth ? `_${targetMonth}` : ''}.xlsx`;

  downloadBlob(blob, filename);
};
