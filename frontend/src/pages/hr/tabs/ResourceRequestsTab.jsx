import React, { useState, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import InputAdornment from '@mui/material/InputAdornment';
import SearchIcon from '@mui/icons-material/Search';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import CloseIcon from '@mui/icons-material/Close';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useTheme } from '@mui/material/styles';
import { SectionCard } from '../../../components/common/SectionCard';
import { EmptyState } from '../../../components/common/LoadingState';
import { StatusChip } from '../../../components/common/StatusChip';
import { DocumentPreviewModal } from '../../../components/common/DocumentPreviewModal';
import { updateResourceRequest, sendToOwner } from '../../../api/services/resourceRequestService';
import { useNotification } from '../../../context/NotificationContext';
import { HR_ACTION, RESOURCE_REQUEST_STATUS } from '../../../constants/statuses';

export function ResourceRequestsTab({ requests = [], employees = [], onRefresh }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { showNotification } = useNotification();
  const [selectedReq, setSelectedReq] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [actionForm, setActionForm] = useState({
    hrAction: HR_ACTION.ASSIGN_INTERNAL,
    status: RESOURCE_REQUEST_STATUS.HR_WORKING,
    hrNote: '',
  });

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (requests || []).filter((req) => {
      if (statusFilter !== 'all' && req.status !== statusFilter) return false;
      if (!q) return true;
      const skillsText = (req.lines || []).map((l) => l.skillName).join(' ').toLowerCase();
      return (
        String(req.projectName || '').toLowerCase().includes(q) ||
        String(req.managerName || '').toLowerCase().includes(q) ||
        skillsText.includes(q)
      );
    });
  }, [requests, searchQuery, statusFilter]);

  const handleOpenDetail = (req) => {
    setSelectedReq(req);
    setActionForm({
      hrAction: req.hrAction || HR_ACTION.ASSIGN_INTERNAL,
      status: req.status || RESOURCE_REQUEST_STATUS.HR_WORKING,
      hrNote: req.hrNote || '',
    });
  };

  const handleToggleSelectAll = (checked) => {
    if (checked) {
      setSelectedIds(filteredRequests.map((r) => r.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkReminder = () => {
    if (selectedIds.length === 0) return;
    showNotification(
      `Reminder sent for ${selectedIds.length} selected staffing request(s).`,
      'success'
    );
  };

  const handleBulkFulfill = async () => {
    if (selectedIds.length === 0) return;
    try {
      await Promise.all(
        selectedIds.map((id) =>
          updateResourceRequest(id, {
            status: RESOURCE_REQUEST_STATUS.FULFILLED,
            hrAction: HR_ACTION.ASSIGN_INTERNAL,
            hrNote: 'Marked fulfilled in bulk by HR.',
          })
        )
      );
      showNotification(`${selectedIds.length} request(s) marked fulfilled.`, 'success');
      setSelectedIds([]);
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const handleUpdate = async () => {
    if (!selectedReq) return;
    if (actionForm.status === RESOURCE_REQUEST_STATUS.FULFILLED && !actionForm.hrNote.trim()) {
      showNotification('An HR note naming who was assigned/trained/hired is required to fulfill.', 'error');
      return;
    }

    try {
      await updateResourceRequest(selectedReq.id, actionForm);
      showNotification(
        actionForm.status === RESOURCE_REQUEST_STATUS.SENT_TO_OWNER
          ? 'Request sent to Owner for approval'
          : `Resource request updated (${actionForm.status})`,
        'success'
      );
      setSelectedReq(null);
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const handleEscalateToOwner = async () => {
    if (!selectedReq) return;
    try {
      await sendToOwner(
        selectedReq.id,
        actionForm.hrNote.trim() || 'Escalated by HR to Owner for budget/hiring approval.'
      );
      showNotification('Staffing request escalated to Owner for approval.', 'success');
      setSelectedReq(null);
      onRefresh && onRefresh();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  const allSelected =
    filteredRequests.length > 0 && selectedIds.length === filteredRequests.length;
  const someSelected =
    selectedIds.length > 0 && selectedIds.length < filteredRequests.length;

  return (
    <Box>
      <SectionCard
        title="Resource Staffing Inbox (HR-1)"
        subtitle="Fulfill staffing requests forwarded by the Owner"
        noPadding
      >
        {/* Toolbar: Bulk Selection Pill + Search + Status Filter */}
        <Box
          sx={{
            px: 2.5,
            py: 1.5,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            borderBottom: `1px solid ${theme.palette.divider}`,
          }}
        >
          <Box sx={{ minHeight: 36, display: 'flex', alignItems: 'center' }}>
            {selectedIds.length > 0 ? (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 1,
                  px: 1.75,
                  py: 0.65,
                  borderRadius: 2,
                  backgroundColor: isDark ? 'rgba(251, 102, 0, 0.16)' : '#FFF1E6',
                  border: `1px solid ${isDark ? 'rgba(251, 102, 0, 0.35)' : '#FED7AA'}`,
                }}
              >
                <Typography variant="body2" fontWeight={600}>
                  {selectedIds.length} selected —
                </Typography>
                <Button
                  size="small"
                  variant="text"
                  onClick={handleBulkReminder}
                  sx={{ fontWeight: 600, minWidth: 0, p: '2px 6px', textTransform: 'none' }}
                >
                  Send Bulk Reminder
                </Button>
                <Typography variant="body2" color="text.secondary">
                  |
                </Typography>
                <Button
                  size="small"
                  variant="text"
                  color="success"
                  onClick={handleBulkFulfill}
                  sx={{ fontWeight: 600, minWidth: 0, p: '2px 6px', textTransform: 'none' }}
                >
                  Mark Fulfilled
                </Button>
              </Box>
            ) : (
              <Typography variant="caption" color="text.secondary">
                Select rows to send bulk reminders or mark fulfilled
              </Typography>
            )}
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <TextField
              size="small"
              placeholder="Search requests..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
              }}
              sx={{ width: { xs: 170, sm: 220 } }}
            />
            <TextField
              select
              size="small"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              sx={{ minWidth: 135 }}
            >
              <MenuItem value="all">Status: All</MenuItem>
              <MenuItem value={RESOURCE_REQUEST_STATUS.FORWARDED_TO_HR}>Forwarded to HR</MenuItem>
              <MenuItem value={RESOURCE_REQUEST_STATUS.SENT_TO_HR}>Sent to HR</MenuItem>
              <MenuItem value={RESOURCE_REQUEST_STATUS.HR_WORKING}>HR Working</MenuItem>
              <MenuItem value={RESOURCE_REQUEST_STATUS.SENT_TO_OWNER}>Sent to Owner</MenuItem>
              <MenuItem value={RESOURCE_REQUEST_STATUS.FULFILLED}>Fulfilled</MenuItem>
            </TextField>
          </Box>
        </Box>

        {filteredRequests.length === 0 ? (
          <EmptyState
            title="No matching staffing requests"
            description="Adjust your search or status filter."
          />
        ) : (
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table sx={{ minWidth: 700 }}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox">
                    <Checkbox
                      size="small"
                      checked={allSelected}
                      indeterminate={someSelected}
                      onChange={(e) => handleToggleSelectAll(e.target.checked)}
                    />
                  </TableCell>
                  <TableCell sx={{ minWidth: 150 }}>PROJECT</TableCell>
                  <TableCell sx={{ minWidth: 140 }}>MANAGER</TableCell>
                  <TableCell sx={{ minWidth: 160 }}>SKILL NEEDED</TableCell>
                  <TableCell sx={{ minWidth: 150 }}>STATUS</TableCell>
                  <TableCell sx={{ minWidth: 140 }}>HR STRATEGY</TableCell>
                  <TableCell sx={{ minWidth: 120 }}>ACTION</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredRequests.map((row) => {
                  const isSelected = selectedIds.includes(row.id);
                  return (
                    <TableRow
                      key={row.id}
                      sx={{
                        backgroundColor: isSelected
                          ? isDark
                            ? 'rgba(251, 102, 0, 0.14)'
                            : '#FFF3E8'
                          : 'transparent',
                        '&:last-child td, &:last-child th': { border: 0 },
                      }}
                    >
                      <TableCell padding="checkbox">
                        <Checkbox
                          size="small"
                          checked={isSelected}
                          onChange={() => handleToggleSelectRow(row.id)}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {row.projectName}
                        </Typography>
                      </TableCell>
                      <TableCell>{row.managerName}</TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                          {row.lines?.map((line, idx) => (
                            <Chip key={idx} label={`${line.skillName} (${line.peopleCount}p)`} size="small" />
                          ))}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <StatusChip status={row.status} />
                      </TableCell>
                      <TableCell>
                        {row.hrAction ? <StatusChip status={row.hrAction} /> : 'Pending'}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outlined"
                          size="small"
                          onClick={() => handleOpenDetail(row)}
                          sx={{ fontSize: '0.75rem', py: 0.4, px: 1.5 }}
                        >
                          Manage
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </SectionCard>

      {/* HR Action & Fulfillment Drawer */}
      <Drawer
        anchor="right"
        open={Boolean(selectedReq)}
        onClose={() => setSelectedReq(null)}
        PaperProps={{ sx: { width: { xs: '100%', sm: 480 }, p: 3 } }}
      >
        {selectedReq && (
          <Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6" fontWeight={700}>
                Staffing Request: {selectedReq.projectName}
              </Typography>
              <IconButton onClick={() => setSelectedReq(null)}>
                <CloseIcon />
              </IconButton>
            </Box>

            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Manager Note: {selectedReq.note || 'None'}
            </Typography>

            {selectedReq.ownerNote && (
              <Box sx={{ p: 1.5, bgcolor: 'rgba(251, 102, 0, 0.08)', borderRadius: 2, mb: 2 }}>
                <Typography variant="caption" fontWeight={700} color="primary" display="block">
                  OWNER GUIDANCE:
                </Typography>
                <Typography variant="body2">{selectedReq.ownerNote}</Typography>
              </Box>
            )}

            {selectedReq.candidate && (
              <Box
                sx={{
                  p: 1.5,
                  mb: 2,
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: 'divider',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                }}
              >
                <Box>
                  <Typography variant="caption" fontWeight={700} color="primary" display="block">
                    ATTACHED CANDIDATE DOCUMENT
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {selectedReq.candidate.name} ({selectedReq.candidate.matchPercent || 0}% Match)
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {selectedReq.candidate.resumeName || 'Candidate-Resume.pdf'}
                  </Typography>
                </Box>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                  onClick={() =>
                    setPreviewDoc({
                      name: selectedReq.candidate.resumeName || `${selectedReq.candidate.name}-Resume.pdf`,
                      url: selectedReq.candidate.resumeUrl || '#',
                      type: 'Candidate Resume',
                    })
                  }
                >
                  View Resume
                </Button>
              </Box>
            )}

            <Divider sx={{ mb: 2.5 }} />

            {/* Matching Internal People with Skill and Free Time */}
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
              Internal People with Matching Skill:
            </Typography>
            <Box sx={{ mb: 3 }}>
              {employees.slice(0, 3).map((emp) => (
                <Box
                  key={emp.id}
                  sx={{
                    p: 1.25,
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 1.5,
                    mb: 1,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Box>
                    <Typography variant="body2" fontWeight={600}>{emp.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{emp.designation}</Typography>
                  </Box>
                  <Chip
                    label={`${emp.freePct ?? 100}% Free`}
                    size="small"
                    color={(emp.freePct ?? 100) >= 40 ? 'success' : 'warning'}
                  />
                </Box>
              ))}
            </Box>

            <Divider sx={{ mb: 2.5 }} />

            {/* HR Action Selection */}
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
              HR Resolution Action
            </Typography>

            <TextField
              select
              label="Action Strategy"
              fullWidth
              value={actionForm.hrAction}
              onChange={(e) => setActionForm({ ...actionForm, hrAction: e.target.value })}
              sx={{ mb: 2 }}
            >
              <MenuItem value={HR_ACTION.ASSIGN_INTERNAL}>Assign Internal Person</MenuItem>
              <MenuItem value={HR_ACTION.TRAIN}>Train Existing Employee</MenuItem>
              <MenuItem value={HR_ACTION.HIRE}>Hire New Full-Time Resource</MenuItem>
              <MenuItem value={HR_ACTION.CONTRACTOR}>Engage External Contractor</MenuItem>
            </TextField>

            <TextField
              select
              label="Workflow Stage"
              fullWidth
              value={actionForm.status}
              onChange={(e) => setActionForm({ ...actionForm, status: e.target.value })}
              sx={{ mb: 2 }}
            >
              <MenuItem value={RESOURCE_REQUEST_STATUS.SENT_TO_HR}>Received from Manager</MenuItem>
              <MenuItem value={RESOURCE_REQUEST_STATUS.HR_WORKING}>HR Working on It</MenuItem>
              <MenuItem value={RESOURCE_REQUEST_STATUS.SENT_TO_OWNER}>Send to Owner for Approval</MenuItem>
              <MenuItem value={RESOURCE_REQUEST_STATUS.FULFILLED}>Mark Fulfilled</MenuItem>
            </TextField>

            <TextField
              label="HR Note / Justification (Required if Fulfilled)"
              multiline
              rows={3}
              fullWidth
              value={actionForm.hrNote}
              onChange={(e) => setActionForm({ ...actionForm, hrNote: e.target.value })}
              placeholder="Name who was assigned, or explain why Owner approval is needed..."
              helperText="Enforce: Name person assigned/trained/hired before marking fulfilled"
              sx={{ mb: 3 }}
            />

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
              <Button
                variant="contained"
                color="primary"
                fullWidth
                size="large"
                onClick={handleUpdate}
              >
                Save Action &amp; Update Request
              </Button>
              <Button
                variant="outlined"
                color="warning"
                fullWidth
                onClick={handleEscalateToOwner}
              >
                Send Request to Owner
              </Button>
            </Box>
          </Box>
        )}
      </Drawer>

      <DocumentPreviewModal
        open={Boolean(previewDoc)}
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </Box>
  );
}

export default ResourceRequestsTab;

