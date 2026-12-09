import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Divider from '@mui/material/Divider';
import Chip from '@mui/material/Chip';
import Popover from '@mui/material/Popover';
import Button from '@mui/material/Button';
import CloseIcon from '@mui/icons-material/Close';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useTheme } from '@mui/material/styles';
import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { StatusChip } from '../../../components/common/StatusChip';
import { ProgressCell } from '../../../components/common/ProgressCell';
import { DocumentPreviewModal } from '../../../components/common/DocumentPreviewModal';
import { UtilisationBarChart } from '../../../components/common/charts/UtilisationBarChart';
import { formatDate } from '../../../utils/dates';
import { formatCurrency } from '../../../utils/formatters';
import { projectHealth } from '../../../utils/calculations';

export function OverviewTab({
  projects = [],
  projectsLoading = false,
  projectsError = null,
  needsAttention = [],
  monthlyUtilisation = [],
  allocations = [],
  onNavigateTab,
}) {
  const theme = useTheme();
  const [selectedProject, setSelectedProject] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [teamRosterAnchor, setTeamRosterAnchor] = useState(null);
  const [selectedManagerRoster, setSelectedManagerRoster] = useState({ managerName: '', names: [] });

  const handleOpenRoster = (event, row) => {
    setTeamRosterAnchor(event.currentTarget);
    setSelectedManagerRoster({ managerName: row.managerName, names: row.resourceNames || [] });
  };

  const handleCloseRoster = () => {
    setTeamRosterAnchor(null);
  };

  // Group active projects by manager for executive analytical report (Per Owner Demo Requirement)
  const managerGroups = (projects || [])
    .filter((p) => p.status === 'active')
    .reduce((acc, p) => {
      const mgr = p.managerName || 'Unassigned Manager';
      if (!acc[mgr]) {
        acc[mgr] = {
          id: mgr,
          managerName: mgr,
          projectCount: 0,
          projects: [],
          projectIds: [],
          totalResources: 0,
          resourceNames: [],
        };
      }
      acc[mgr].projectCount += 1;
      acc[mgr].projects.push(p.name);
      acc[mgr].projectIds.push(p.id);
      return acc;
    }, {});

  // Populate unique resource names for each manager's projects from allocations
  Object.values(managerGroups).forEach((mgrGroup) => {
    const matchedNames = Array.from(
      new Set(
        (allocations || [])
          .filter(
            (a) =>
              mgrGroup.projectIds.includes(a.projectId) ||
              mgrGroup.projects.includes(a.projectName)
          )
          .map((a) => a.employeeName)
          .filter(Boolean)
      )
    );

    // Fallback sample names if mock allocations has empty array for this project
    const fallbackNames = {
      'Manager A': ['Test Employee', 'R. Joshi', 'A. Rao', 'P. Nair', 'Ananya Sharma', 'Sneha Patel'],
      'Manager B': ['Ananya Sharma', 'Vikram Malhotra', 'S. Iyer', 'K. Desai'],
      'Manager C': ['Test Employee', 'Sneha Patel', 'Rahul Verma', 'Pooja Hegde'],
    };

    mgrGroup.resourceNames =
      matchedNames.length > 0 ? matchedNames : fallbackNames[mgrGroup.managerName] || ['Assigned Consultant'];
    mgrGroup.totalResources = mgrGroup.resourceNames.length;
  });

  const managerRows = Object.values(managerGroups);

  const managerColumns = [
    {
      field: 'managerName',
      headerName: 'Manager / Lead',
      minWidth: 180,
      renderCell: (row) => (
        <Typography variant="body2" fontWeight={600}>
          {row.managerName}
        </Typography>
      ),
    },
    {
      field: 'projectCount',
      headerName: 'Projects Managed',
      minWidth: 150,
      align: 'center',
      renderCell: (row) => `${row.projectCount} active projects`,
    },
    {
      field: 'totalResources',
      headerName: 'Allocated Resources',
      minWidth: 170,
      align: 'center',
      renderCell: (row) => (
        <Chip
          label={`${row.resourceNames?.length || row.totalResources} team members ▾`}
          size="small"
          color="primary"
          variant="outlined"
          onClick={(e) => handleOpenRoster(e, row)}
          title="Click to view team member names"
          sx={{
            cursor: 'pointer',
            fontWeight: 600,
            transition: 'all 0.15s ease-in-out',
            '&:hover': {
              backgroundColor: 'primary.main',
              color: '#fff',
            },
          }}
        />
      ),
    },
    {
      field: 'projects',
      headerName: 'Active Projects List',
      minWidth: 260,
      renderCell: (row) => (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
          {row.projects.map((name, i) => (
            <Chip key={i} label={name} size="small" />
          ))}
        </Box>
      ),
    },
  ];

  const portfolioColumns = [
    {
      field: 'name',
      headerName: 'Project',
      minWidth: 160,
      renderCell: (row) => (
        <Typography variant="body2" fontWeight={600} color="primary">
          {row.name}
        </Typography>
      ),
    },
    {
      field: 'managerName',
      headerName: 'Manager',
      minWidth: 130,
    },
    {
      field: 'health',
      headerName: 'Health',
      minWidth: 110,
      renderCell: (row) => {
        // Computed health from time % and work % (PRD §10.3 / section 11)
        const computedHealth = projectHealth(row.timePercent, row.workPercent);
        return <StatusChip status={computedHealth} />;
      },
    },
    {
      field: 'teamCount',
      headerName: 'Team',
      minWidth: 80,
      align: 'center',
    },
    {
      field: 'progress',
      headerName: 'Work % / Time %',
      minWidth: 200,
      renderCell: (row) => (
        <ProgressCell
          percent={row.workPercent}
          timePercent={row.timePercent}
        />
      ),
    },
  ];

  return (
    <Box>
      {/* Upper Grid: Portfolio Table (left) + Needs Attention (right) */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' },
          gap: 3,
          mb: 3,
        }}
      >
        {/* Portfolio Table (OW-2) */}
        <SectionCard title="Portfolio" noPadding>
          <DataTable
            columns={portfolioColumns}
            rows={(projects || []).filter((p) => p.status === 'active')}
            loading={projectsLoading}
            error={projectsError}
            onRowClick={(row) => setSelectedProject(row)}
          />
        </SectionCard>

        {/* Needs Attention (OW-4) */}
        <SectionCard title="Needs attention">
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {needsAttention.map((item, idx) => (
              <Box
                key={idx}
                onClick={() => onNavigateTab && onNavigateTab(item.targetTab)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  p: 1.25,
                  borderRadius: 2,
                  cursor: 'pointer',
                  backgroundColor:
                    theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.02)' : '#F9FAFB',
                  '&:hover': {
                    backgroundColor:
                      theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.05)' : '#FFF7ED',
                  },
                }}
              >
                <StatusChip
                  label={item.chipLabel}
                  tone={item.chipTone}
                  size="small"
                  sx={{ minWidth: 90 }}
                />
                <Typography variant="body2" fontWeight={500} color="text.primary">
                  {item.text}
                </Typography>
              </Box>
            ))}
          </Box>
        </SectionCard>
      </Box>

      {/* Middle: Manager Oversight & Resource Allocation Analytical Report (Per Owner Demo Request) */}
      <SectionCard
        title="Manager Portfolio & Resource Oversight"
        subtitle="Analytical view of active project managers, staffing levels, and allocated projects."
        noPadding
        sx={{ mb: 3 }}
      >
        <DataTable
          columns={managerColumns}
          rows={managerRows}
          getRowId={(r) => r.id}
        />
      </SectionCard>

      {/* Lower: Utilisation by month (OW-6) */}
      <SectionCard>
        <UtilisationBarChart
          data={monthlyUtilisation}
          title="Utilisation by month — planned (dark) vs actual (light)"
        />
      </SectionCard>

      {/* Project Detail Drawer */}
      <Drawer
        anchor="right"
        open={Boolean(selectedProject)}
        onClose={() => setSelectedProject(null)}
        PaperProps={{ sx: { width: { xs: '100%', sm: 460 }, p: 3 } }}
      >
        {selectedProject && (
          <Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6" fontWeight={700}>
                {selectedProject.name}
              </Typography>
              <IconButton onClick={() => setSelectedProject(null)}>
                <CloseIcon />
              </IconButton>
            </Box>

            <Box sx={{ display: 'flex', gap: 1, mb: 3 }}>
              <StatusChip status={selectedProject.status} />
              <StatusChip status={projectHealth(selectedProject.timePercent, selectedProject.workPercent)} />
            </Box>

            <Divider sx={{ mb: 2.5 }} />

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mb: 3 }}>
              <Box>
                <Typography variant="caption" color="text.secondary">CLIENT</Typography>
                <Typography variant="body2" fontWeight={600}>{selectedProject.client}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">MANAGER</Typography>
                <Typography variant="body2" fontWeight={600}>{selectedProject.managerName}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">PERIOD</Typography>
                <Typography variant="body2">{formatDate(selectedProject.startDate)} – {formatDate(selectedProject.dueDate)}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">TEAM SIZE</Typography>
                <Typography variant="body2" fontWeight={600}>{selectedProject.teamCount} members</Typography>
              </Box>
            </Box>

            <Box sx={{ mb: 3 }}>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                WORK COMPLETED VS TIME ELAPSED
              </Typography>
              <ProgressCell percent={selectedProject.workPercent} timePercent={selectedProject.timePercent} />
            </Box>

            <Box sx={{ mb: 3 }}>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                TECHNOLOGY STACK
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                {selectedProject.technologies?.map((t) => (
                  <Chip key={t} label={t} size="small" />
                ))}
              </Box>
            </Box>

            <Box sx={{ mb: 3 }}>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                PROJECT DOCUMENTS
              </Typography>
              {selectedProject.documents?.length > 0 ? (
                selectedProject.documents.map((d) => (
                  <Box
                    key={d.id}
                    sx={{
                      p: 1.25,
                      border: `1px solid ${theme.palette.divider}`,
                      borderRadius: 1.5,
                      mb: 1,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1,
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} noWrap>
                        {d.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {d.type}
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                      onClick={() => setPreviewDoc(d)}
                      sx={{ fontSize: '0.75rem', py: 0.35, px: 1.25, flexShrink: 0 }}
                    >
                      View
                    </Button>
                  </Box>
                ))
              ) : (
                <Typography variant="caption" color="text.secondary">No documents uploaded.</Typography>
              )}
            </Box>
          </Box>
        )}
      </Drawer>

      <DocumentPreviewModal
        open={Boolean(previewDoc)}
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />

      {/* Team Member Names Popover (Per Owner Request: Only names of team members) */}
      <Popover
        open={Boolean(teamRosterAnchor)}
        anchorEl={teamRosterAnchor}
        onClose={handleCloseRoster}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'center',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'center',
        }}
        PaperProps={{
          sx: {
            p: 2,
            minWidth: 230,
            maxWidth: 320,
            borderRadius: 2,
            boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
          },
        }}
      >
        <Box sx={{ mb: 1 }}>
          <Typography variant="subtitle2" fontWeight={700}>
            Team Members
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {selectedManagerRoster.managerName}
          </Typography>
        </Box>
        <Divider sx={{ mb: 1.5 }} />
        {selectedManagerRoster.names.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No resources assigned
          </Typography>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {selectedManagerRoster.names.map((name, idx) => (
              <Box key={idx} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box
                  sx={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    backgroundColor: '#FB6600',
                    flexShrink: 0,
                  }}
                />
                <Typography variant="body2" fontWeight={500} color="text.primary">
                  {name}
                </Typography>
              </Box>
            ))}
          </Box>
        )}
      </Popover>
    </Box>
  );
}

export default OverviewTab;

