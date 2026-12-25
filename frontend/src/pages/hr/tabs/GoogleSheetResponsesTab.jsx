import React, { useEffect, useState } from 'react';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import Chip from '@mui/material/Chip';

import { SectionCard } from '../../../components/common/SectionCard';
import { DataTable } from '../../../components/common/DataTable';
import { StatusChip } from '../../../components/common/StatusChip';
import { useNotification } from '../../../context/NotificationContext';

import {
  getStagedResponses,
  getStagedResponseById,
  searchExistingEmployees,
  matchStagedResponse,
} from '../../../api/services/googleSheetStagingService';

const DETAIL_SECTIONS = [
  {
    title: 'Personal Information',
    fields: [
      ['name', 'Full Name'],
      ['email', 'Email'],
      ['employee_type', 'Employee Type'],
      ['designation', 'Designation'],
      ['department', 'Department / Team'],
      ['experience', 'Experience'],
    ],
  },
  {
    title: 'Skills & Technical Knowledge',
    fields: [
      ['primary_skills', 'Primary Technical Skills'],
      ['programming_languages', 'Programming Languages'],
      ['testing_devops_tools', 'Testing / DevOps Tools'],
      ['tools_libraries', 'Tools & Libraries'],
      ['databases', 'Databases'],
      ['interested_skills', 'Interested Skills'],
    ],
  },
  {
    title: 'Experience & Availability',
    fields: [
      ['availability', 'Current Availability'],
      ['current_project', 'Current Project'],
      ['responsibilities', 'Current Responsibilities'],
      ['average_working_hours', 'Average Working Hours'],
      ['willingness_for_projects', 'Willingness for Projects'],
    ],
  },
  {
    title: 'Domain Knowledge',
    fields: [
      ['project_domain', 'Project Domain'],
      ['domain_knowledge', 'Domain Knowledge'],
    ],
  },
  {
    title: 'Additional Information',
    fields: [
      ['certifications', 'Certifications'],
      ['currently_learning', 'Currently Learning'],
      ['achievements', 'Achievements'],
    ],
  },
];

function formatValue(value) {
  if (value === null || value === undefined || value === '') {
    return 'Not provided';
  }

  if (Array.isArray(value)) {
    return value.length ? value.join(', ') : 'Not provided';
  }

  if (typeof value === 'object') {
    return JSON.stringify(value, null, 2);
  }

  return String(value);
}

function DetailField({ label, value }) {
  return (
    <Grid item xs={12} sm={6}>
      <Box sx={{ mb: 2 }}>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', mb: 0.5 }}
        >
          {label}
        </Typography>

        <Typography
          variant="body2"
          sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
        >
          {formatValue(value)}
        </Typography>
      </Box>
    </Grid>
  );
}

export function GoogleSheetResponsesTab() {
  const { showNotification } = useNotification();

  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  // Details dialog state
  const [selectedResponse, setSelectedResponse] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState(null);

  // Employee matching state
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [employeeResults, setEmployeeResults] = useState([]);
  const [employeeSearchLoading, setEmployeeSearchLoading] = useState(false);
  const [employeeSearchError, setEmployeeSearchError] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [matchingEmployee, setMatchingEmployee] = useState(false);

  const fetchResponses = async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await getStagedResponses({
        page: 1,
        limit: 100,
        search,
        status,
      });

      setResponses(result.data || []);
    } catch (err) {
      const message = err.message || 'Failed to fetch Google Sheet responses';
      setError(message);
      showNotification(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResponses();
  }, [search, status]);

  // Search existing employees
  useEffect(() => {
    if (
      !selectedResponse ||
      selectedResponse.status !== 'pending' ||
      employeeSearch.trim().length < 2
    ) {
      setEmployeeResults([]);
      setEmployeeSearchLoading(false);
      setEmployeeSearchError(null);
      return;
    }

    const timeout = setTimeout(async () => {
      setEmployeeSearchLoading(true);
      setEmployeeSearchError(null);

      try {
        const result = await searchExistingEmployees(employeeSearch.trim());
        setEmployeeResults(result);
      } catch (err) {
        const message = err.message || 'Failed to search employees';
        setEmployeeSearchError(message);
        setEmployeeResults([]);
      } finally {
        setEmployeeSearchLoading(false);
      }
    }, 300);

    return () => clearTimeout(timeout);
  }, [employeeSearch, selectedResponse]);

  // Open a response and fetch its complete details
  const handleRowClick = async (row) => {
    setSelectedResponse(row);
    setDetailsLoading(true);
    setDetailsError(null);

    // Reset matching state whenever another submission is opened
    setEmployeeSearch('');
    setEmployeeResults([]);
    setEmployeeSearchError(null);
    setSelectedEmployee(null);

    try {
      const result = await getStagedResponseById(row.id);
      setSelectedResponse(result.data || result);
    } catch (err) {
      const message = err.message || 'Failed to fetch response details';
      setDetailsError(message);
      showNotification(message, 'error');
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleCloseDetails = () => {
    setSelectedResponse(null);
    setDetailsError(null);
    setEmployeeSearch('');
    setEmployeeResults([]);
    setEmployeeSearchError(null);
    setSelectedEmployee(null);
  };

  // Match submission to selected existing employee
  const handleMatchEmployee = async () => {
    if (!selectedResponse?.id || !selectedEmployee?.id) {
      showNotification('Please select an employee first', 'warning');
      return;
    }

    setMatchingEmployee(true);

    try {
      await matchStagedResponse(
        selectedResponse.id,
        selectedEmployee.id
      );

      setSelectedResponse((previous) => ({
        ...previous,
        employee_id: selectedEmployee.id,
        status: 'matched',
      }));

      showNotification(
        `Submission matched with ${selectedEmployee.name}`,
        'success'
      );

      setSelectedEmployee(null);
      setEmployeeSearch('');
      setEmployeeResults([]);

      await fetchResponses();
    } catch (err) {
      const message = err.message || 'Failed to match employee';
      showNotification(message, 'error');
    } finally {
      setMatchingEmployee(false);
    }
  };

  const columns = [
    {
      field: 'name',
      headerName: 'Respondent',
      minWidth: 180,
      renderCell: (row) => (
        <Typography variant="body2" fontWeight={600}>
          {row.name || row.full_name || row.respondent_name || 'N/A'}
        </Typography>
      ),
    },
    {
      field: 'email',
      headerName: 'Email',
      minWidth: 220,
      renderCell: (row) => row.email || row.email_address || 'N/A',
    },
    {
      field: 'designation',
      headerName: 'Designation',
      minWidth: 160,
    },
    {
      field: 'department',
      headerName: 'Department',
      minWidth: 150,
    },
    {
      field: 'status',
      headerName: 'Review Status',
      minWidth: 130,
      renderCell: (row) => <StatusChip status={row.status} />,
    },
  ];

  return (
    <>
      <SectionCard title="Google Sheet Employee Responses" noPadding>
        <Box sx={{ p: 2 }}>
          <Box
            sx={{
              display: 'flex',
              gap: 2,
              mb: 2,
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <TextField
              label="Search responses"
              size="small"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, email, designation..."
              sx={{ minWidth: 250 }}
            />

            <TextField
              select
              label="Filter by status"
              size="small"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              sx={{ minWidth: 160 }}
            >
              <MenuItem value="">All statuses</MenuItem>
              <MenuItem value="pending">Pending</MenuItem>
              <MenuItem value="matched">Matched</MenuItem>
              <MenuItem value="approved">Approved</MenuItem>
              <MenuItem value="imported">Imported</MenuItem>
              <MenuItem value="rejected">Rejected</MenuItem>
              <MenuItem value="error">Error</MenuItem>
            </TextField>

            <Button
              variant="outlined"
              onClick={fetchResponses}
              disabled={loading}
            >
              Refresh
            </Button>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {loading && responses.length === 0 ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
              <CircularProgress />
            </Box>
          ) : (
            <DataTable
              columns={columns}
              rows={responses}
              loading={loading}
              error={error}
              emptyText="No Google Sheet responses found."
              onRetry={fetchResponses}
              onRowClick={handleRowClick}
            />
          )}
        </Box>
      </SectionCard>

      {/* Response details dialog */}
      <Dialog
        open={Boolean(selectedResponse)}
        onClose={handleCloseDetails}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>
          Employee Submission Details
        </DialogTitle>

        <DialogContent dividers>
          {detailsLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
              <CircularProgress />
              <Typography sx={{ ml: 2 }}>Loading details...</Typography>
            </Box>
          ) : detailsError ? (
            <Alert severity="error">{detailsError}</Alert>
          ) : selectedResponse ? (
            <>
              <Box sx={{ mb: 3 }}>
                <Typography variant="h6">
                  {selectedResponse.name || 'Unnamed Respondent'}
                </Typography>

                <Typography variant="body2" color="text.secondary">
                  {selectedResponse.email || 'No email provided'}
                </Typography>

                <Box sx={{ mt: 1 }}>
                  <StatusChip status={selectedResponse.status} />
                </Box>
              </Box>

              {DETAIL_SECTIONS.map((section) => (
                <Box key={section.title} sx={{ mb: 3 }}>
                  <Typography
                    variant="subtitle1"
                    fontWeight={700}
                    sx={{ mb: 1 }}
                  >
                    {section.title}
                  </Typography>

                  <Divider sx={{ mb: 2 }} />

                  <Grid container spacing={1}>
                    {section.fields.map(([field, label]) => (
                      <DetailField
                        key={field}
                        label={label}
                        value={selectedResponse[field]}
                      />
                    ))}
                  </Grid>
                </Box>
              ))}

              {/* Match Existing Employee section */}
              <Box sx={{ mb: 3 }}>
                <Typography
                  variant="subtitle1"
                  fontWeight={700}
                  sx={{ mb: 1 }}
                >
                  Match Existing Employee
                </Typography>

                <Divider sx={{ mb: 2 }} />

                {selectedResponse.status === 'matched' ||
                selectedResponse.employee_id ? (
                  <Alert severity="success">
                    This submission is already linked to an employee.
                    <Box sx={{ mt: 1 }}>
                      <Typography variant="body2">
                        <strong>Employee ID:</strong>{' '}
                        {selectedResponse.employee_id}
                      </Typography>
                    </Box>
                  </Alert>
                ) : selectedResponse.status !== 'pending' ? (
                  <Alert severity="info">
                    Employee matching is available only for pending submissions.
                  </Alert>
                ) : (
                  <>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ mb: 2 }}
                    >
                      Search the employee database using name, email or
                      designation. Select the correct employee to link
                      this submission.
                    </Typography>

                    <TextField
                      fullWidth
                      size="small"
                      label="Search existing employees"
                      placeholder="Type employee name, email or designation..."
                      value={employeeSearch}
                      onChange={(e) => {
                        setEmployeeSearch(e.target.value);
                        setSelectedEmployee(null);
                      }}
                    />

                    {employeeSearch.trim().length < 2 && (
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', mt: 1 }}
                      >
                        Enter at least 2 characters to search.
                      </Typography>
                    )}

                    {employeeSearchLoading && (
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1,
                          py: 2,
                        }}
                      >
                        <CircularProgress size={20} />
                        <Typography variant="body2">
                          Searching employees...
                        </Typography>
                      </Box>
                    )}

                    {employeeSearchError && (
                      <Alert severity="error" sx={{ mt: 2 }}>
                        {employeeSearchError}
                      </Alert>
                    )}

                    {!employeeSearchLoading &&
                      employeeSearch.trim().length >= 2 &&
                      !employeeSearchError &&
                      employeeResults.length === 0 && (
                        <Alert severity="info" sx={{ mt: 2 }}>
                          No matching employees found.
                        </Alert>
                      )}

                    {employeeResults.length > 0 && (
                      <Box sx={{ mt: 2 }}>
                        <Typography
                          variant="body2"
                          fontWeight={600}
                          sx={{ mb: 1 }}
                        >
                          Search Results ({employeeResults.length})
                        </Typography>

                        {employeeResults.map((employee) => {
                          const isSelected =
                            selectedEmployee?.id === employee.id;

                          return (
                            <Box
                              key={employee.id}
                              sx={{
                                border: 1,
                                borderColor: isSelected
                                  ? 'primary.main'
                                  : 'divider',
                                borderRadius: 1,
                                p: 1.5,
                                mb: 1,
                                bgcolor: isSelected
                                  ? 'action.selected'
                                  : 'background.paper',
                              }}
                            >
                              <Box
                                sx={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 1,
                                  flexWrap: 'wrap',
                                }}
                              >
                                <Box sx={{ flex: 1, minWidth: 180 }}>
                                  <Typography fontWeight={600}>
                                    {employee.name}
                                  </Typography>

                                  <Typography
                                    variant="body2"
                                    color="text.secondary"
                                  >
                                    {employee.email}
                                  </Typography>

                                  <Typography
                                    variant="caption"
                                    color="text.secondary"
                                  >
                                    {employee.designation || 'No designation'}
                                    {employee.type
                                      ? ` • ${employee.type}`
                                      : ''}
                                  </Typography>
                                </Box>

                                <Button
                                  size="small"
                                  variant={isSelected ? 'contained' : 'outlined'}
                                  onClick={() =>
                                    setSelectedEmployee(employee)
                                  }
                                >
                                  {isSelected ? 'Selected' : 'Select'}
                                </Button>
                              </Box>
                            </Box>
                          );
                        })}
                      </Box>
                    )}

                    {selectedEmployee && (
                      <Alert severity="info" sx={{ mt: 2 }}>
                        Selected employee:{' '}
                        <strong>{selectedEmployee.name}</strong>
                        {' — '}
                        {selectedEmployee.email}
                      </Alert>
                    )}

                    <Box
                      sx={{
                        display: 'flex',
                        justifyContent: 'flex-end',
                        mt: 2,
                      }}
                    >
                      <Button
                        variant="contained"
                        onClick={handleMatchEmployee}
                        disabled={!selectedEmployee || matchingEmployee}
                      >
                        {matchingEmployee ? (
                          <>
                            <CircularProgress
                              size={18}
                              color="inherit"
                              sx={{ mr: 1 }}
                            />
                            Matching...
                          </>
                        ) : (
                          'Match Employee'
                        )}
                      </Button>
                    </Box>
                  </>
                )}
              </Box>

              {/* Submission Metadata */}
              <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1 }}>
                  Submission Metadata
                </Typography>

                <Divider sx={{ mb: 2 }} />

                <Grid container spacing={1}>
                  <DetailField
                    label="Response ID"
                    value={selectedResponse.id}
                  />

                  <DetailField
                    label="Google Sheet Row"
                    value={selectedResponse.sheet_row}
                  />

                  <DetailField
                    label="Submitted At"
                    value={selectedResponse.response_timestamp}
                  />

                  <DetailField
                    label="First Synced"
                    value={selectedResponse.first_synced_at}
                  />

                  <DetailField
                    label="Last Synced"
                    value={selectedResponse.last_synced_at}
                  />

                  <DetailField
                    label="Matched Employee ID"
                    value={selectedResponse.employee_id}
                  />

                  {selectedResponse.sync_error && (
                    <DetailField
                      label="Sync Error"
                      value={selectedResponse.sync_error}
                    />
                  )}
                </Grid>
              </Box>
            </>
          ) : null}
        </DialogContent>

        <DialogActions>
          <Button onClick={handleCloseDetails}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export default GoogleSheetResponsesTab;