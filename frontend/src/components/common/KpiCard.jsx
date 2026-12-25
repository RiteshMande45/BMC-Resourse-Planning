import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import { formatCurrency, formatPercent } from '../../utils/formatters';

export function KpiCard({ label, value, caption, badge, trend, showMenu = false, tone = 'neutral' }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  // Render value nicely: if null or '₹—'
  let displayValue = value;
  if (value === null || value === undefined) {
    displayValue = '₹—';
  }

  return (
    <Card
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        borderRadius: 2.5,
        border: `1px solid ${theme.palette.divider}`,
        boxShadow: isDark ? 'none' : '0 1px 3px rgba(0, 0, 0, 0.04)',
      }}
    >
      <CardContent sx={{ p: '16px 18px !important' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 0.75 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                fontWeight: 700,
                fontSize: '0.6875rem',
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                color: theme.palette.text.secondary,
              }}
            >
              {label}
            </Typography>
            {badge !== undefined && badge !== null && (
              <Box
                component="span"
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minWidth: 20,
                  height: 20,
                  px: 0.75,
                  borderRadius: '999px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  backgroundColor:
                    tone === 'danger'
                      ? isDark
                        ? 'rgba(239, 68, 68, 0.2)'
                        : '#FEE2E2'
                      : isDark
                        ? 'rgba(251, 102, 0, 0.2)'
                        : '#FFEDD5',
                  color:
                    tone === 'danger'
                      ? isDark
                        ? '#FCA5A5'
                        : '#B91C1C'
                      : isDark
                        ? '#FDBA74'
                        : '#C2410C',
                }}
              >
                {badge}
              </Box>
            )}
          </Box>
          {showMenu && (
            <Typography
              component="span"
              sx={{
                fontSize: '0.85rem',
                letterSpacing: '0.1em',
                color: theme.palette.primary.main,
                opacity: 0.75,
                lineHeight: 1,
                fontWeight: 700,
              }}
            >
              •••
            </Typography>
          )}
        </Box>

        <Typography
          variant="h2"
          sx={{
            fontWeight: 700,
            fontSize: { xs: '1.5rem', sm: '1.75rem', lg: '2rem' },
            lineHeight: 1.15,
            color: theme.palette.text.primary,
            mb: 0.75,
          }}
        >
          {displayValue}
        </Typography>

        {(caption || trend) && (
          <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
            {caption && (
              <Typography
                variant="body2"
                sx={{
                  color: theme.palette.text.secondary,
                  fontSize: '0.8125rem',
                  whiteSpace: 'nowrap',
                }}
              >
                {caption}
              </Typography>
            )}
            {trend && (
              <Box
                component="span"
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  px: 0.85,
                  py: 0.2,
                  borderRadius: '999px',
                  fontSize: '0.6875rem',
                  fontWeight: 600,
                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#DCFCE7',
                  color: isDark ? '#6EE7B7' : '#15803D',
                  whiteSpace: 'nowrap',
                }}
              >
                {trend}
              </Box>
            )}
          </Box>
        )}
      </CardContent>
    </Card>
  );
}

export function KpiGrid({ children, columns = 4, sx = {} }) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(2, 1fr)',
          md: columns >= 5 ? 'repeat(3, 1fr)' : `repeat(${columns}, 1fr)`,
          lg: `repeat(${columns}, 1fr)`,
        },
        gap: 2,
        mb: 3,
        ...sx,
      }}
    >
      {children}
    </Box>
  );
}

export default KpiCard;

