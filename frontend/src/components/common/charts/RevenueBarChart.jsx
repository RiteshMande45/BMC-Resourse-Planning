import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useTheme } from '@mui/material/styles';
import { THEME_COLORS } from '../../../theme/theme';
import { formatCurrency } from '../../../utils/formatters';

function SingleMetricTooltip({ active, payload, label, isDark }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const projectName = label || item?.payload?.project || '';
  return (
    <Box
      sx={{
        bgcolor: isDark ? '#1E293B' : '#FFFFFF',
        border: `1px solid ${isDark ? '#334155' : '#E5E7EB'}`,
        borderRadius: 2,
        px: 1.5,
        py: 1,
        fontSize: 12,
        boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
      }}
    >
      {projectName && (
        <Typography variant="caption" fontWeight={700} display="block" sx={{ mb: 0.25 }}>
          {projectName}
        </Typography>
      )}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: item.color }} />
        <Typography variant="caption" sx={{ color: item.color, fontWeight: 600 }}>
          {item.name}: {formatCurrency(item.value)}
        </Typography>
      </Box>
    </Box>
  );
}

/**
 * Grouped or joint bar chart comparing contract value against invoiced value.
 */
export function RevenueBarChart({
  data = [],
  title = 'Contract Value vs Invoiced',
  height = 280,
  barGap = 4,
  barCategoryGap,
  contractLabel = 'Contract Value',
  invoicedLabel = 'Invoiced',
  contractColor = THEME_COLORS.chart.planned,
  invoicedColor = THEME_COLORS.chart.actual,
  sharedTooltip = true,
  selectableBar = false,
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const [selectedMetric, setSelectedMetric] = useState(null);

  const handleBarSelect = (barData, metricKey, label, color) => {
    if (!selectableBar || !barData) return;
    const row = barData.payload || barData;
    const project = row.project || barData.name;
    const value = row[metricKey];
    setSelectedMetric((prev) =>
      prev && prev.project === project && prev.metricKey === metricKey
        ? null
        : { project, metricKey, label, value, color }
    );
  };

  return (
    <Box sx={{ width: '100%', pt: 1 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
          mb: 2,
        }}
      >
        {title && (
          <Typography variant="subtitle1" fontWeight={600}>
            {title}
          </Typography>
        )}
        {selectableBar && selectedMetric && (
          <Chip
            size="small"
            onDelete={() => setSelectedMetric(null)}
            label={`${selectedMetric.project} · ${selectedMetric.label}: ${formatCurrency(selectedMetric.value)}`}
            sx={{
              fontWeight: 600,
              borderColor: selectedMetric.color,
              color: selectedMetric.color,
              bgcolor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.03)',
            }}
            variant="outlined"
          />
        )}
      </Box>
      <Box sx={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            barGap={barGap}
            barCategoryGap={barCategoryGap}
            margin={{ top: 10, right: 20, left: 20, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? '#334155' : '#E5E7EB'} />
            <XAxis
              dataKey="project"
              tickLine={false}
              axisLine={{ stroke: isDark ? '#334155' : '#E5E7EB' }}
              tick={{ fill: theme.palette.text.secondary, fontSize: 12 }}
            />
            <YAxis
              tickFormatter={(v) => `₹${(v / 100000).toFixed(0)}L`}
              tickLine={false}
              axisLine={false}
              tick={{ fill: theme.palette.text.secondary, fontSize: 12 }}
            />
            {sharedTooltip ? (
              <Tooltip
                formatter={(value, name) => [formatCurrency(value), name]}
                contentStyle={{
                  backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                  borderColor: isDark ? '#334155' : '#E5E7EB',
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
            ) : (
              <Tooltip
                shared={false}
                cursor={false}
                content={<SingleMetricTooltip isDark={isDark} />}
              />
            )}
            <Legend
              verticalAlign="bottom"
              wrapperStyle={{ paddingTop: 12, fontSize: 12 }}
              formatter={(val) => <span style={{ color: theme.palette.text.primary }}>{val}</span>}
            />
            <Bar
              dataKey="contractValue"
              name={contractLabel}
              fill={contractColor}
              radius={[4, 4, 0, 0]}
              maxBarSize={32}
              style={{ cursor: selectableBar ? 'pointer' : 'default' }}
              onClick={(barData) => handleBarSelect(barData, 'contractValue', contractLabel, contractColor)}
            />
            <Bar
              dataKey="invoiced"
              name={invoicedLabel}
              fill={invoicedColor}
              radius={[4, 4, 0, 0]}
              maxBarSize={32}
              style={{ cursor: selectableBar ? 'pointer' : 'default' }}
              onClick={(barData) => handleBarSelect(barData, 'invoiced', invoicedLabel, invoicedColor)}
            />
          </BarChart>
        </ResponsiveContainer>
      </Box>
    </Box>
  );
}

export default RevenueBarChart;

