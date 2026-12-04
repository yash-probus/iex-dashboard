import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  TextField,
  Autocomplete,
  Chip,
  IconButton,
  Tooltip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableContainer,
  CircularProgress,
  Alert,
  alpha,
  ToggleButton,
  ToggleButtonGroup,
  LinearProgress,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  Download as DownloadIcon,
  Sync as SyncIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import {
  deepPortalApi,
  DeepAuctionResult,
  DeepEventListItem,
  DeepSyncStatus,
} from '../api/deepPortal.api';

const MSTC_DEEP_URL = 'https://www.mstcecommerce.com/auctionhome/ppa/admin/Views/deep_result.jsp';

const formatMw = (val: number): string => {
  if (!Number.isFinite(val)) return '0';
  return Number.isInteger(val) ? String(val) : Number(val.toFixed(2)).toString();
};

const formatAmount = (val: number | null | undefined): string => {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  // Keep 2 decimals cleanly, or up to 3 decimals if needed (e.g. 6.072)
  const str3 = Number(val.toFixed(4)).toString();
  const decimals = str3.includes('.') ? str3.split('.')[1].length : 0;
  return decimals <= 2 ? val.toFixed(2) : str3;
};

const formatLowestL1 = (val: number | null | undefined): string => {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `₹${Number(val.toFixed(3))}`;
};

export default function DeepPortalResultsPage() {
  const [events, setEvents] = useState<DeepEventListItem[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<DeepEventListItem | null>(null);
  const [eventTypeFilter, setEventTypeFilter] = useState<'all' | 'short' | 'medium'>('all');
  const [auctionResult, setAuctionResult] = useState<DeepAuctionResult | null>(null);
  const [syncStatus, setSyncStatus] = useState<DeepSyncStatus | null>(null);

  const [catalogLoading, setCatalogLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [exportingType, setExportingType] = useState<'csv' | 'excel' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredEvents = useMemo(() => {
    if (eventTypeFilter === 'all') return events;
    return events.filter((e) => e.eventType === eventTypeFilter);
  }, [events, eventTypeFilter]);

  const loadCatalog = useCallback(async (forceRefresh = false) => {
    try {
      setCatalogLoading(true);
      setError(null);
      const data = await deepPortalApi.getEvents(forceRefresh);
      setEvents(data.events || []);
      setSyncStatus(data.syncStatus || null);

      setSelectedEvent((prev) => {
        if (prev && data.events.some((e) => e.aucId === prev.aucId)) {
          return data.events.find((e) => e.aucId === prev.aucId) || prev;
        }
        // Prefer recent active auction or first event in list
        const preferred =
          data.events.find((e) => e.eventRef.includes('JAWAHARLAL NEHRU PORT TRUST')) ||
          data.events.find((e) => e.lowestL1 !== null && e.lowestL1 !== undefined) ||
          data.events[0] ||
          null;
        return preferred;
      });
    } catch (err: any) {
      console.error('[DeepPortalResultsPage] Failed to load catalog:', err);
      setError(err?.message || 'Failed to fetch event directory from MSTC DEEP portal.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadEventDetail = useCallback(async (event: DeepEventListItem, forceRefresh = false) => {
    try {
      setDetailLoading(true);
      setError(null);
      const detail = await deepPortalApi.getEventDetail(event.aucId, {
        eventType: event.eventType,
        refresh: forceRefresh,
      });
      setAuctionResult(detail);
    } catch (err: any) {
      console.error('[DeepPortalResultsPage] Failed to load event detail:', err);
      setError(err?.message || `Failed to load reverse auction result for ${event.eventRef}.`);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog(false);
  }, [loadCatalog]);

  useEffect(() => {
    if (selectedEvent) {
      loadEventDetail(selectedEvent, false);
    }
  }, [selectedEvent, loadEventDetail]);

  // Poll sync status while a background sync is running
  useEffect(() => {
    if (!syncStatus?.isRunning) return;
    const timer = setInterval(async () => {
      try {
        const status = await deepPortalApi.getSyncStatus();
        setSyncStatus(status);
        if (!status.isRunning) {
          loadCatalog(false);
        }
      } catch {
        // ignore transient polling error
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [syncStatus?.isRunning, loadCatalog]);

  const handleEventTypeChange = (
    _e: React.MouseEvent<HTMLElement>,
    nextFilter: 'all' | 'short' | 'medium' | null
  ) => {
    if (!nextFilter) return;
    setEventTypeFilter(nextFilter);
    const nextList =
      nextFilter === 'all' ? events : events.filter((ev) => ev.eventType === nextFilter);
    if (nextList.length === 0) {
      setSelectedEvent(null);
      setAuctionResult(null);
      return;
    }
    if (selectedEvent && nextFilter !== 'all' && selectedEvent.eventType !== nextFilter) {
      setSelectedEvent(nextList[0]);
    } else if (!selectedEvent) {
      setSelectedEvent(nextList[0]);
    }
  };

  const handleSyncRecent = async () => {
    try {
      const status = await deepPortalApi.triggerSync('recent');
      setSyncStatus(status);
      if (selectedEvent) {
        loadEventDetail(selectedEvent, true);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to start DEEP Portal sync.');
    }
  };

  const handleExport = async (type: 'csv' | 'excel') => {
    try {
      setExportingType(type);
      const blob =
        type === 'csv' ? await deepPortalApi.exportCsv() : await deepPortalApi.exportExcel();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const dateTag = new Date().toISOString().split('T')[0];
      link.setAttribute(
        'download',
        type === 'csv'
          ? `DEEP_Portal_Results_All_${dateTag}.csv`
          : `DEEP_Portal_Results_All_${dateTag}.xlsx`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.message || `Failed to export ${type.toUpperCase()} report.`);
    } finally {
      setExportingType(null);
    }
  };

  const getRankStyle = (rankNumber: number) => {
    if (rankNumber === 1) {
      return { color: '#059669', bg: alpha('#10B981', 0.1), fontWeight: 700 };
    }
    if (rankNumber === 2) {
      return { color: '#0284C7', bg: alpha('#0284C7', 0.1), fontWeight: 700 };
    }
    if (rankNumber === 3) {
      return { color: '#D97706', bg: alpha('#D97706', 0.1), fontWeight: 700 };
    }
    return { color: '#475569', bg: '#F1F5F9', fontWeight: 600 };
  };

  return (
    <Box sx={{ py: 3, px: { xs: 1, sm: 2 } }}>
      {/* Top Bar Header */}
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', lg: 'row' },
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', lg: 'flex-end' },
          gap: 2.5,
          mb: 3,
        }}
      >
        <Box>
          <Typography
            variant="h4"
            sx={{ fontWeight: 700, color: '#0F172A', letterSpacing: '-0.5px', mb: 0.5 }}
          >
            DEEP Portal Results
          </Typography>
          <Typography variant="body2" sx={{ color: '#64748B', fontSize: '0.92rem' }}>
            Reverse auction results from the{' '}
            <Box
              component="a"
              href={MSTC_DEEP_URL}
              target="_blank"
              rel="noopener noreferrer"
              sx={{
                color: '#1D63ED',
                textDecoration: 'none',
                fontWeight: 500,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.4,
                '&:hover': { textDecoration: 'underline' },
              }}
            >
              MSTC DEEP portal
              <OpenInNewIcon sx={{ fontSize: 13 }} />
            </Box>
            . Updated daily (last 20 days).
          </Typography>
        </Box>

        {/* Right Controls: Event Type Filter + Event Selector + Sync + Export All */}
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: 1.5,
            width: { xs: '100%', lg: 'auto' },
          }}
        >
          <Box>
            <Typography
              variant="caption"
              sx={{ color: '#64748B', fontWeight: 600, display: 'block', mb: 0.5 }}
            >
              Event Type
            </Typography>
            <ToggleButtonGroup
              value={eventTypeFilter}
              exclusive
              onChange={handleEventTypeChange}
              size="small"
              sx={{
                bgcolor: '#FFFFFF',
                height: 40,
                '& .MuiToggleButton-root': {
                  textTransform: 'none',
                  px: 1.5,
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  color: '#475569',
                  borderColor: '#CBD5E1',
                  '&.Mui-selected': {
                    bgcolor: '#EFF6FF',
                    color: '#1D63ED',
                    borderColor: '#93C5FD',
                  },
                },
              }}
            >
              <ToggleButton value="all">All</ToggleButton>
              <ToggleButton value="short">Short</ToggleButton>
              <ToggleButton value="medium">Medium</ToggleButton>
            </ToggleButtonGroup>
          </Box>

          <Box sx={{ minWidth: { xs: '100%', sm: 340, md: 390 }, flexGrow: { xs: 1, sm: 0 } }}>
            <Typography
              variant="caption"
              sx={{ color: '#64748B', fontWeight: 600, display: 'block', mb: 0.5 }}
            >
              Event ({filteredEvents.length})
            </Typography>
            <Autocomplete<DeepEventListItem, false, true, false>
              size="small"
              options={filteredEvents}
              value={selectedEvent ?? undefined}
              loading={catalogLoading}
              disableClearable
              isOptionEqualToValue={(option, value) => option.aucId === value.aucId}
              getOptionLabel={(option) => option.eventRef || ''}
              onChange={(_e, newVal) => {
                if (newVal) setSelectedEvent(newVal);
              }}
              renderOption={(props, option) => (
                <Box
                  component="li"
                  {...props}
                  key={option.aucId}
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1,
                    py: 1,
                  }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 500, color: '#0F172A' }}>
                    {option.eventRef}
                  </Typography>
                  <Chip
                    label={option.eventType === 'medium' ? 'Medium' : 'Short'}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      bgcolor: option.eventType === 'medium' ? '#FEF3C7' : '#EFF6FF',
                      color: option.eventType === 'medium' ? '#B45309' : '#1D63ED',
                    }}
                  />
                </Box>
              )}
              renderInput={(params) => (
                <TextField
                  {...params}
                  placeholder="Search or select auction event..."
                  sx={{
                    bgcolor: '#FFFFFF',
                    '& .MuiOutlinedInput-root': {
                      height: 40,
                      borderRadius: 1.5,
                      fontSize: '0.875rem',
                      fontWeight: 500,
                      color: '#0F172A',
                    },
                  }}
                />
              )}
            />
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Tooltip title="Sync latest results & refresh current event from MSTC DEEP portal">
              <span>
                <IconButton
                  onClick={handleSyncRecent}
                  disabled={syncStatus?.isRunning || detailLoading}
                  sx={{
                    height: 40,
                    width: 40,
                    bgcolor: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: 1.5,
                    color: '#334155',
                    '&:hover': { bgcolor: '#F8FAFC' },
                  }}
                >
                  {syncStatus?.isRunning ? (
                    <CircularProgress size={18} />
                  ) : (
                    <RefreshIcon fontSize="small" />
                  )}
                </IconButton>
              </span>
            </Tooltip>

            <Box>
              <Typography
                variant="caption"
                sx={{ color: '#64748B', fontWeight: 600, display: 'block', mb: 0.5 }}
              >
                Export all
              </Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  variant="outlined"
                  onClick={() => handleExport('csv')}
                  disabled={!!exportingType || catalogLoading}
                  startIcon={exportingType === 'csv' ? <CircularProgress size={14} /> : undefined}
                  sx={{
                    height: 40,
                    textTransform: 'none',
                    fontWeight: 600,
                    color: '#1E293B',
                    bgcolor: '#FFFFFF',
                    borderColor: '#CBD5E1',
                    borderRadius: 1.5,
                    px: 2,
                    '&:hover': { borderColor: '#94A3B8', bgcolor: '#F8FAFC' },
                  }}
                >
                  CSV
                </Button>
                <Button
                  variant="contained"
                  onClick={() => handleExport('excel')}
                  disabled={!!exportingType || catalogLoading}
                  startIcon={
                    exportingType === 'excel' ? (
                      <CircularProgress size={14} color="inherit" />
                    ) : (
                      <DownloadIcon sx={{ fontSize: 16 }} />
                    )
                  }
                  sx={{
                    height: 40,
                    textTransform: 'none',
                    fontWeight: 600,
                    bgcolor: '#1D63ED',
                    borderRadius: 1.5,
                    px: 2.25,
                    boxShadow: 'none',
                    '&:hover': { bgcolor: '#1E40AF', boxShadow: 'none' },
                  }}
                >
                  Excel
                </Button>
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>

      {/* Sync Progress Bar */}
      {syncStatus?.isRunning && (
        <Paper
          elevation={0}
          sx={{
            p: 1.5,
            mb: 2,
            borderRadius: 2,
            border: '1px solid #BFDBFE',
            bgcolor: '#EFF6FF',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.75 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <SyncIcon fontSize="small" sx={{ color: '#1D63ED' }} />
              <Typography variant="body2" sx={{ fontWeight: 600, color: '#1E3A8A' }}>
                Syncing MSTC DEEP portal events ({syncStatus.completed}/{syncStatus.total})...
              </Typography>
            </Box>
            <Typography variant="caption" sx={{ fontWeight: 700, color: '#1D63ED' }}>
              {syncStatus.percent}%
            </Typography>
          </Box>
          <LinearProgress variant="determinate" value={syncStatus.percent} sx={{ borderRadius: 1 }} />
        </Paper>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Main Auction Result Card */}
      <Paper
        elevation={0}
        sx={{
          borderRadius: 2.5,
          border: '1px solid #E2E8F0',
          bgcolor: '#FFFFFF',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
        }}
      >
        {/* Card Header Bar */}
        <Box
          sx={{
            px: 3,
            py: 2,
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            justifyContent: 'space-between',
            alignItems: { xs: 'flex-start', sm: 'center' },
            gap: 1,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#0F172A' }}>
              {auctionResult?.eventRef || selectedEvent?.eventRef || 'Select an Auction Event'}
            </Typography>
            {(auctionResult?.eventType || selectedEvent?.eventType) && (
              <Chip
                label={
                  (auctionResult?.eventType || selectedEvent?.eventType) === 'medium'
                    ? 'Medium Term'
                    : 'Short Term'
                }
                size="small"
                sx={{
                  height: 22,
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  bgcolor:
                    (auctionResult?.eventType || selectedEvent?.eventType) === 'medium'
                      ? '#FEF3C7'
                      : '#EFF6FF',
                  color:
                    (auctionResult?.eventType || selectedEvent?.eventType) === 'medium'
                      ? '#B45309'
                      : '#1D63ED',
                }}
              />
            )}
          </Box>

          <Typography variant="body2" sx={{ color: '#64748B', fontWeight: 500 }}>
            {auctionResult?.periodFormatted || auctionResult?.periodRaw || ''}
          </Typography>
        </Box>

        {detailLoading || (catalogLoading && !auctionResult) ? (
          <Box sx={{ py: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}>
            <CircularProgress size={32} />
            <Typography variant="body2" color="text.secondary">
              Fetching live auction result from MSTC DEEP portal...
            </Typography>
          </Box>
        ) : auctionResult ? (
          <>
            {/* 5 KPI Summary Strip */}
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: 'repeat(2, 1fr)',
                  sm: 'repeat(3, 1fr)',
                  md: 'repeat(5, 1fr)',
                },
                borderBottom: '1px solid #E2E8F0',
                bgcolor: '#FFFFFF',
              }}
            >
              {[
                {
                  label: 'Requisitions',
                  value: String(auctionResult.summary.requisitionsCount),
                  sub: `${auctionResult.summary.totalBids} bids`,
                },
                {
                  label: 'Requisitioned',
                  value: `${formatMw(auctionResult.summary.totalRequisitionedMw)} MW`,
                  sub: 'Total quantity',
                },
                {
                  label: 'Booked',
                  value: `${formatMw(auctionResult.summary.totalBookedMw)} MW`,
                  sub: `${auctionResult.summary.bookedPercent}%`,
                },
                {
                  label: 'Unfilled',
                  value: `${formatMw(auctionResult.summary.unfilledMw)} MW`,
                  sub: `${auctionResult.summary.unfilledPercent}%`,
                },
                {
                  label: 'Lowest L1',
                  value: formatLowestL1(auctionResult.summary.lowestL1),
                  sub: 'per kWh',
                },
              ].map((kpi, idx) => (
                <Box
                  key={kpi.label}
                  sx={{
                    px: 3,
                    py: 2.25,
                    borderRight: { md: idx < 4 ? '1px solid #E2E8F0' : 'none' },
                    borderBottom: { xs: '1px solid #E2E8F0', md: 'none' },
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{ color: '#64748B', fontWeight: 500, display: 'block', mb: 0.75 }}
                  >
                    {kpi.label}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.85, flexWrap: 'wrap' }}>
                    <Typography
                      variant="h5"
                      sx={{ fontWeight: 700, color: '#0F172A', letterSpacing: '-0.3px' }}
                    >
                      {kpi.value}
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 500 }}>
                      {kpi.sub}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>

            {/* Requisitions & Ranked Bids Table */}
            <TableContainer sx={{ px: 2, py: 1.5 }}>
              <Table sx={{ minWidth: 900 }}>
                <TableHead>
                  <TableRow sx={{ '& th': { borderBottom: '1px solid #E2E8F0', py: 1.5 } }}>
                    <TableCell sx={{ color: '#64748B', fontWeight: 600, fontSize: '0.8rem', width: 70 }}>
                      Sl.No.
                    </TableCell>
                    <TableCell sx={{ color: '#64748B', fontWeight: 600, fontSize: '0.8rem' }}>
                      Requisition Details
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ color: '#64748B', fontWeight: 600, fontSize: '0.8rem', width: 160 }}
                    >
                      Qty Requisitioned
                    </TableCell>
                    <TableCell sx={{ color: '#64748B', fontWeight: 600, fontSize: '0.8rem', minWidth: 220 }}>
                      Supply Period(Description)
                    </TableCell>
                    <TableCell sx={{ color: '#64748B', fontWeight: 600, fontSize: '0.8rem', width: 110 }}>
                      Rank
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ color: '#64748B', fontWeight: 600, fontSize: '0.8rem', width: 170 }}
                    >
                      Booking Qty (MW)
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ color: '#64748B', fontWeight: 600, fontSize: '0.8rem', width: 200 }}
                    >
                      Booking Amount (₹/kWh)
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {auctionResult.requisitions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                        <Typography variant="body2" color="text.secondary">
                          No requisitions found for this auction event.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    auctionResult.requisitions.map((req, reqIdx) => {
                      const bids = req.bids || [];
                      if (bids.length === 0) {
                        return (
                          <TableRow
                            key={`${req.slNo}-${reqIdx}`}
                            sx={{
                              '& td': { borderBottom: '1px solid #F1F5F9', py: 2, verticalAlign: 'top' },
                              '&:last-child td': { borderBottom: 'none' },
                            }}
                          >
                            <TableCell sx={{ color: '#64748B', fontWeight: 500 }}>{req.slNo}</TableCell>
                            <TableCell sx={{ fontWeight: 600, color: '#0F172A' }}>
                              {req.requisitionDetails}
                            </TableCell>
                            <TableCell align="right">
                              <Typography variant="body2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                                {formatMw(req.qtyRequisitioned)} MW
                              </Typography>
                              <Typography variant="caption" sx={{ color: '#64748B' }}>
                                {formatMw(req.bookedQty)} booked
                              </Typography>
                            </TableCell>
                            <TableCell>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                                {req.supplyPeriodDates}
                              </Typography>
                              {req.supplyTimeSlot && (
                                <Typography variant="caption" sx={{ color: '#64748B' }}>
                                  {req.supplyTimeSlot}
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell>
                              <Typography variant="body2" sx={{ color: '#94A3B8' }}>
                                —
                              </Typography>
                            </TableCell>
                            <TableCell align="right">
                              <Typography variant="body2" sx={{ color: '#94A3B8' }}>
                                No bids
                              </Typography>
                            </TableCell>
                            <TableCell align="right">
                              <Typography variant="body2" sx={{ color: '#94A3B8' }}>
                                —
                              </Typography>
                            </TableCell>
                          </TableRow>
                        );
                      }

                      return bids.map((bid, bidIdx) => {
                        const isFirstBid = bidIdx === 0;
                        const isLastBid = bidIdx === bids.length - 1;
                        const rankStyle = getRankStyle(bid.rankNumber);
                        const rowBorder = isLastBid ? '1px solid #E2E8F0' : '1px solid #F8FAFC';

                        return (
                          <TableRow
                            key={`${req.slNo}-${reqIdx}-${bidIdx}`}
                            sx={{
                              '&:hover': { bgcolor: '#F8FAFC' },
                              '& td': {
                                borderBottom: rowBorder,
                                py: 1.75,
                                verticalAlign: 'top',
                              },
                            }}
                          >
                            {isFirstBid && (
                              <>
                                <TableCell rowSpan={bids.length} sx={{ color: '#64748B', fontWeight: 500 }}>
                                  {req.slNo}
                                </TableCell>
                                <TableCell rowSpan={bids.length} sx={{ fontWeight: 600, color: '#0F172A' }}>
                                  {req.requisitionDetails}
                                </TableCell>
                                <TableCell rowSpan={bids.length} align="right">
                                  <Typography variant="body2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                                    {formatMw(req.qtyRequisitioned)} MW
                                  </Typography>
                                  <Typography variant="caption" sx={{ color: '#64748B' }}>
                                    {formatMw(req.bookedQty)} booked
                                  </Typography>
                                </TableCell>
                                <TableCell rowSpan={bids.length}>
                                  <Typography variant="body2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                                    {req.supplyPeriodDates}
                                  </Typography>
                                  {req.supplyTimeSlot && (
                                    <Typography variant="caption" sx={{ color: '#64748B' }}>
                                      {req.supplyTimeSlot}
                                    </Typography>
                                  )}
                                </TableCell>
                              </>
                            )}
                            <TableCell>
                              <Chip
                                label={bid.rank}
                                size="small"
                                sx={{
                                  height: 24,
                                  fontWeight: rankStyle.fontWeight,
                                  fontSize: '0.78rem',
                                  color: rankStyle.color,
                                  bgcolor: rankStyle.bg,
                                }}
                              />
                            </TableCell>
                            <TableCell align="right">
                              <Typography variant="body2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                                {formatMw(bid.bookingQty)}
                              </Typography>
                              {bid.allottedQty !== bid.bookingQty && (
                                <Typography variant="caption" sx={{ color: '#64748B', display: 'block' }}>
                                  Allotted: {formatMw(bid.allottedQty)} MW
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell align="right">
                              <Typography
                                variant="body2"
                                sx={{
                                  fontWeight: 700,
                                  color: bid.rankNumber === 1 ? '#059669' : '#0F172A',
                                }}
                              >
                                {formatAmount(bid.bookingAmount)}
                              </Typography>
                              {bid.bidType && bid.bidType !== '-' && (
                                <Typography variant="caption" sx={{ color: '#64748B', display: 'block' }}>
                                  {bid.bidType}
                                  {bid.acceptedPrice !== bid.bookingAmount
                                    ? ` · Acc: ${formatAmount(bid.acceptedPrice)}`
                                    : ''}
                                </Typography>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      });
                    })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        ) : (
          <Box sx={{ py: 8, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              {filteredEvents.length === 0
                ? 'No auction events found in the last 20 days for the selected filter.'
                : 'Select an event from the dropdown above to inspect reverse auction results.'}
            </Typography>
          </Box>
        )}
      </Paper>
    </Box>
  );
}
