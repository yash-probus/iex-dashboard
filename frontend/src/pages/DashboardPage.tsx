import React from 'react';
import { Box, Typography, Grid, Button, Paper, alpha, useTheme } from '@mui/material';
import {
  BarChart as ChartIcon,
  Storage as StorageIcon,
  SettingsSuggest as SettingsIcon,
  Calculate as CalculateIcon,
  Timeline as TimelineIcon,
  Group as GroupIcon,
  OpenInNew as OpenInNewIcon,
  PriceCheck as PriceCheckIcon,
  ElectricBolt as BoltIcon,
  Gavel as GavelIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const MODULES = [
  {
    key: 'database',
    title: 'Demand & Generation Data',
    description: 'Access centralized repositories for nationwide and state-level power demand, plus historical weather data.',
    path: '/database',
    icon: <StorageIcon sx={{ fontSize: 24 }} />,
    color: '#9C27B0'
  },
  {
    key: 'markets',
    title: 'IEX Market',
    description: 'Explore Day Ahead, Green Day Ahead, and Real Time Market analytics with precise interval data.',
    path: '/markets',
    icon: <ChartIcon sx={{ fontSize: 24 }} />,
    color: '#00BFA5'
  },
  {
    key: 'up-market',
    title: 'IEX Market UP',
    description: 'Explore UP specific Day Ahead and Real Time Market analytics synchronized directly from API.',
    path: '/up-market',
    icon: <ChartIcon sx={{ fontSize: 24 }} />,
    color: '#00BFA5'
  },
  {
    key: 'resource-center',
    title: 'Resource Center',
    description: 'Manage master configurations, tariffs, margins, and charge structures.',
    path: '/resource-center',
    icon: <SettingsIcon sx={{ fontSize: 24 }} />,
    color: '#03A9F4'
  },
  {
    key: 'market-operations',
    title: 'Market Operations',
    description: 'Compare and upload MCP data across DAM, RTM, and GDAM.',
    path: '/market-operations',
    icon: <SettingsIcon sx={{ fontSize: 24 }} />,
    color: '#FF7043'
  },
  {
    key: 'savings-calculator',
    title: 'Savings Calculator',
    description: 'Calculate landed cost of open access power (IEX) and compare savings against state utility tariffs.',
    path: '/savings-calculator',
    icon: <CalculateIcon sx={{ fontSize: 24 }} />,
    color: '#8B5CF6'
  },
  {
    key: 'landing-price-calc',
    title: 'Landing Price Calc',
    description: 'Calculate landing price using IEX APIs directly.',
    path: '/landing-price-calc',
    icon: <CalculateIcon sx={{ fontSize: 24 }} />,
    color: '#E91E63'
  },
  {
    key: 'savings-calculator-new',
    title: 'Savings Calculator (New)',
    description: 'Calculate Open Access savings with state utility tariffs (New layout).',
    path: '/savings-calculator-new',
    icon: <CalculateIcon sx={{ fontSize: 24 }} />,
    color: '#3B82F6'
  },
  {
    key: 'uttarakhand-saving-calc',
    title: 'Uttarakhand Saving Calc',
    description: 'Calculate Open Access savings for Uttarakhand (UPCL) with custom TOD slots and commercial proposals.',
    path: '/uttarakhand-saving-calc',
    icon: <CalculateIcon sx={{ fontSize: 24 }} />,
    color: '#0D9488'
  },
  {
    key: 'forecast',
    title: 'Forecast Analytics',
    description: 'Forecast clearing prices for DAM, RTM, GDAM, and load curves for consumers and national grids.',
    path: '/forecast',
    icon: <TimelineIcon sx={{ fontSize: 24 }} />,
    color: '#8B5CF6'
  },
  {
    key: 'market-recommendation',
    title: 'Market Recommendation',
    description: 'Best market recommendations across DAM, RTM, and GDAM to maximize procurement savings.',
    path: '/forecast/market-recommendation',
    icon: <PriceCheckIcon sx={{ fontSize: 24 }} />,
    color: '#10B981'
  },
  {
    key: 'api-logs',
    title: 'API Logs',
    description: 'Monitor background operations and check API health logs (NPP, Weather, etc).',
    path: '/admin/api-logs',
    icon: <StorageIcon sx={{ fontSize: 24 }} />,
    color: '#10B981'
  },
  {
    key: 'user-management',
    title: 'User Management',
    description: 'Manage users, assign roles, and control access permissions.',
    path: '/admin/users',
    icon: <GroupIcon sx={{ fontSize: 24 }} />,
    color: '#3B82F6'
  },
  {
    key: 'trader-performance',
    title: 'Trader Performance',
    description: 'Track and analyze trader performance and metrics.',
    path: '/trader-performance',
    icon: <ChartIcon sx={{ fontSize: 24 }} />,
    color: '#F59E0B'
  },
  {
    key: 'trader-performance-daily',
    title: 'Trader Performance Daily',
    description: 'Track and analyze day-by-day trader performance and daily metrics.',
    path: '/trader-performance-daily',
    icon: <ChartIcon sx={{ fontSize: 24 }} />,
    color: '#D97706'
  },
  {
    key: 'upsldc-mea',
    title: 'UPSLDC OA MEA Monitor',
    description: 'Track Open Access monthly energy accounts, identify entities not trading in recent months, and download reports.',
    path: '/upsldc-mea',
    icon: <BoltIcon sx={{ fontSize: 24 }} />,
    color: '#0284C7'
  },
  {
    key: 'deep-portal',
    title: 'DEEP Portal Results',
    description: 'Reverse auction results, requisition summaries, L1/L2 bid rankings, and exports from the MSTC DEEP portal.',
    path: '/deep-portal',
    icon: <GavelIcon sx={{ fontSize: 24 }} />,
    color: '#1D63ED'
  }
];

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const theme = useTheme();

  // Fallback if user.name isn't available
  const displayName = user && (user as any).name ? (user as any).name : 'User';

  return (
    <Box sx={{
      display: 'flex',
      flexDirection: 'column',
      pb: 2,
      px: { xs: 0, sm: 2 }
    }}>
      <Box sx={{ mb: 4, pt: { xs: 1, md: 2 } }}>
        <Typography variant="body1" sx={{ color: 'text.secondary', mb: 1, fontSize: '1.15rem', fontWeight: 500 }}>
          Welcome back, <Box component="span" sx={{ color: 'text.primary', fontWeight: 700 }}>{displayName}</Box>
        </Typography>
        <Typography variant="h4" sx={{ color: 'text.primary', fontWeight: 700, mb: 1.5, letterSpacing: '-0.5px' }}>
          Select Module
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.95rem' }}>
          Choose a module to access its features and functionality
        </Typography>
      </Box>

      <Grid container spacing={2}>
        {MODULES.filter(mod => !(user as any)?.hiddenModules?.includes(mod.key)).map((mod) => (
          <Grid item xs={12} sm={6} md={4} lg={3} key={mod.key}>
            <Paper
              elevation={0}
              sx={{
                p: 2,
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                borderRadius: 3,
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: theme.palette.background.paper,
                transition: 'all 0.3s ease',
                cursor: 'pointer',
                '&:hover': {
                  borderColor: alpha(mod.color, 0.4),
                  boxShadow: `0 12px 40px -10px ${alpha(mod.color, 0.2)}`,
                  transform: 'translateY(-4px)'
                }
              }}
              onClick={() => navigate(mod.path)}
            >
              <Box sx={{ display: 'flex', flexDirection: 'row', width: '100%' }}>
                {/* Icon Container */}
                <Box sx={{ 
                  color: mod.color, 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  width: 48, 
                  height: 48, 
                  bgcolor: alpha(mod.color, 0.1), 
                  borderRadius: '50%', 
                  flexShrink: 0,
                  mr: 2
                }}>
                  {React.cloneElement(mod.icon, { sx: { fontSize: 24 } })}
                </Box>
                
                {/* Text and Action Container */}
                <Box sx={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
                  <Box sx={{ display: 'flex', flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="h6" sx={{ fontWeight: 700, color: '#0A1128', fontSize: '1.05rem', letterSpacing: '-0.2px', textAlign: 'left', lineHeight: 1.2 }}>
                      {mod.title}
                    </Typography>
                    <OpenInNewIcon sx={{ fontSize: 18, color: 'text.secondary', opacity: 0.6 }} />
                  </Box>
                  
                  <Typography variant="body2" sx={{ color: '#4A5568', lineHeight: 1.5, fontSize: '0.85rem', textAlign: 'left' }}>
                    {mod.description}
                  </Typography>
                </Box>
              </Box>
            </Paper>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}
