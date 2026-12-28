import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { SectionCard } from '../../../components/common/SectionCard';
import { DocumentPreviewModal } from '../../../components/common/DocumentPreviewModal';
import { createProject } from '../../../api/services/projectService';
import { useNotification } from '../../../context/NotificationContext';
import { MOCK_SKILLS } from '../../../mocks/skills';

const PROJECT_DOMAINS = [
  'Workload Automation',
  'Finance & Banking',
  'Healthcare & Life Sciences',
  'E-Commerce & Retail',
  'Cloud & DevOps',
  'AI & Machine Learning',
  'Cybersecurity',
  'Enterprise IT / ITSM',
  'Manufacturing & Supply Chain',
  'Telecommunications',
  'Education & EdTech',
  'Gaming & Media',
  'Other',
];

export function CreateProjectTab({ clients = [], onSuccess }) {
  const { showNotification } = useNotification();

  const [form, setForm] = useState({
    name: '',
    clientName: 'BMC Software',
    domain: 'Workload Automation',
    customDomain: '',
    startDate: '2026-12-01',
    dueDate: '2027-11-30',
    budget: '',
    managerId: 'emp-mgr-1',
    managerName: 'Durgadas Barhate',
    description: '',
    technologies: ['Control-M', 'Python', 'React'],
    skillRequirements: [
      { name: 'Control-M', category: 'primary', requiredLevel: 3 },
      { name: 'Python', category: 'primary', requiredLevel: 2 },
      { name: 'React', category: 'secondary', requiredLevel: 2 },
    ],
  });

  const [documents, setDocuments] = useState([
    { id: '1', name: 'Draft_SOW.pdf', type: 'SOW' },
  ]);

  const [docType, setDocType] = useState('PRD');
  const [previewDoc, setPreviewDoc] = useState(null);

  const managers = [
    { id: 'emp-mgr-1', name: 'Durgadas Barhate' },
    { id: 'emp-8', name: 'Manager B' },
    { id: 'emp-15', name: 'Manager C' },
    { id: 'emp-14', name: 'Manager D' },
  ];

  const handleAddTech = (techName) => {
    if (!form.technologies.includes(techName)) {
      setForm((prev) => ({
        ...prev,
        technologies: [...prev.technologies, techName],
        skillRequirements: [
          ...(prev.skillRequirements || []),
          { name: techName, category: 'primary', requiredLevel: 2 },
        ],
      }));
    }
  };

  const handleRemoveTech = (techName) => {
    setForm((prev) => ({
      ...prev,
      technologies: prev.technologies.filter((t) => t !== techName),
      skillRequirements: (prev.skillRequirements || []).filter((s) => s.name !== techName),
    }));
  };

  const handleSkillRequirementChange = (techName, field, value) => {
    setForm((prev) => ({
      ...prev,
      skillRequirements: (prev.skillRequirements || []).map((req) =>
        req.name === techName ? { ...req, [field]: value } : req
      ),
    }));
  };

  const handleAddDocument = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const objectUrl = URL.createObjectURL(file);
      setDocuments([
        ...documents,
        {
          id: String(Date.now()),
          name: file.name,
          type: docType,
          url: objectUrl,
          mimeType: file.type,
          size: file.size,
        },
      ]);
      e.target.value = '';
    }
  };

  const handleRemoveDocument = (id) => {
    const target = documents.find((d) => d.id === id);
    if (target?.url && target.url.startsWith('blob:')) {
      URL.revokeObjectURL(target.url);
    }
    setDocuments(documents.filter((d) => d.id !== id));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.startDate || !form.dueDate) {
      showNotification('Start date and end date are mandatory.', 'error');
      return;
    }
    if (new Date(form.dueDate) < new Date(form.startDate)) {
      showNotification('End date must be on or after the start date.', 'error');
      return;
    }

    const resolvedDomain =
      form.domain === 'Other' && form.customDomain.trim()
        ? form.customDomain.trim()
        : form.domain;

    try {
      await createProject({
        ...form,
        domain: resolvedDomain,
        budget: Number(form.budget),
        documents,
      });
      showNotification(`Project created. ${form.managerName} has been notified.`, 'success');
      onSuccess && onSuccess();
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  return (
    <SectionCard
      title="Create New Project"
      subtitle="Register a new contract, set deadlines, upload PRD/SOW documents, and assign the project manager."
    >
      <Box component="form" onSubmit={handleSubmit}>
        <Grid container spacing={2.5}>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Project Name"
              required
              fullWidth
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. BMC Multi-Cloud Migration"
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              select
              label="Client"
              required
              fullWidth
              value={form.clientName}
              onChange={(e) => setForm({ ...form, clientName: e.target.value })}
            >
              {clients.map((c) => (
                <MenuItem key={c.id} value={c.name}>
                  {c.name}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          <Grid item xs={12} sm={4}>
            <TextField
              select
              label="Domain"
              required
              fullWidth
              value={form.domain}
              onChange={(e) => setForm({ ...form, domain: e.target.value })}
            >
              {PROJECT_DOMAINS.map((dom) => (
                <MenuItem key={dom} value={dom}>
                  {dom}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          {form.domain === 'Other' && (
            <Grid item xs={12} sm={12}>
              <TextField
                label="Specify Custom Domain"
                required
                fullWidth
                value={form.customDomain}
                onChange={(e) => setForm({ ...form, customDomain: e.target.value })}
                placeholder="e.g. Logistics, Energy & Utilities"
              />
            </Grid>
          )}

          <Grid item xs={12} sm={4}>
            <TextField
              label="Start Date"
              type="date"
              required
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </Grid>

          <Grid item xs={12} sm={4}>
            <TextField
              label="End Date (≥ Start Date)"
              type="date"
              required
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              label="Contract Budget (₹)"
              type="number"
              required
              fullWidth
              value={form.budget}
              onChange={(e) => setForm({ ...form, budget: e.target.value })}
              placeholder="e.g. 5000000"
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              select
              label="Assign Project Manager"
              required
              fullWidth
              value={form.managerId}
              onChange={(e) => {
                const mgr = managers.find((m) => m.id === e.target.value);
                setForm({ ...form, managerId: e.target.value, managerName: mgr?.name || '' });
              }}
            >
              {managers.map((m) => (
                <MenuItem key={m.id} value={m.id}>
                  {m.name}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          {/* Technology Needed (Primary / Secondary & Required Level 1-4) */}
          <Grid item xs={12}>
            <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1 }}>
              REQUIRED SKILLS — PRIMARY (80%) &amp; SECONDARY (20%)
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
              {MOCK_SKILLS.slice(0, 10).map((s) => (
                <Chip
                  key={s.id}
                  label={s.name}
                  clickable
                  color={form.technologies.includes(s.name) ? 'primary' : 'default'}
                  onClick={() =>
                    form.technologies.includes(s.name)
                      ? handleRemoveTech(s.name)
                      : handleAddTech(s.name)
                  }
                />
              ))}
            </Box>

            {(form.skillRequirements || []).length > 0 && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {form.skillRequirements.map((req) => (
                  <Box
                    key={req.name}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.5,
                      flexWrap: 'wrap',
                      p: 1,
                      borderRadius: 1.5,
                      border: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Typography variant="body2" fontWeight={600} sx={{ minWidth: 120 }}>
                      {req.name}
                    </Typography>
                    <TextField
                      select
                      size="small"
                      label="Category"
                      aria-label={`Skill category for ${req.name}`}
                      value={req.category}
                      onChange={(e) => handleSkillRequirementChange(req.name, 'category', e.target.value)}
                      sx={{ minWidth: 170 }}
                    >
                      <MenuItem value="primary">Primary (80%)</MenuItem>
                      <MenuItem value="secondary">Secondary (20%)</MenuItem>
                    </TextField>
                    <TextField
                      select
                      size="small"
                      label="Required Level"
                      aria-label={`Required level for ${req.name}`}
                      value={req.requiredLevel}
                      onChange={(e) => handleSkillRequirementChange(req.name, 'requiredLevel', Number(e.target.value))}
                      sx={{ minWidth: 175 }}
                    >
                      <MenuItem value={1}>1 — Beginner</MenuItem>
                      <MenuItem value={2}>2 — Intermediate</MenuItem>
                      <MenuItem value={3}>3 — Advanced</MenuItem>
                      <MenuItem value={4}>4 — Expert</MenuItem>
                    </TextField>
                    <IconButton
                      size="small"
                      color="error"
                      aria-label={`Remove skill ${req.name}`}
                      onClick={() => handleRemoveTech(req.name)}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Box>
                ))}
              </Box>
            )}
          </Grid>

          <Grid item xs={12}>
            <TextField
              label="Project Scope & Executive Summary"
              multiline
              rows={3}
              fullWidth
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Overview of scope, deliverables, and SLA targets..."
            />
          </Grid>

          {/* Document Upload */}
          <Grid item xs={12}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
              Documents (PRD, MOM, SOW, Other)
            </Typography>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', mb: 2, flexWrap: 'wrap' }}>
              <TextField
                select
                size="small"
                label="Doc Type"
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                sx={{ width: 140 }}
              >
                <MenuItem value="PRD">PRD</MenuItem>
                <MenuItem value="MOM">MOM</MenuItem>
                <MenuItem value="SOW">SOW</MenuItem>
                <MenuItem value="Other">Other</MenuItem>
              </TextField>

              <Button variant="outlined" component="label" startIcon={<AttachFileIcon />}>
                Attach File
                <input type="file" hidden onChange={handleAddDocument} />
              </Button>
            </Box>

            {documents.length > 0 && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {documents.map((doc) => (
                  <Box
                    key={doc.id}
                    sx={{
                      p: 1.25,
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: 1.5,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1,
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                      <Chip label={doc.type} size="small" />
                      <Typography variant="body2" noWrap>
                        {doc.name}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                        onClick={() => setPreviewDoc(doc)}
                        sx={{ fontSize: '0.75rem', py: 0.35, px: 1.25 }}
                      >
                        View
                      </Button>
                      <IconButton
                        size="small"
                        onClick={() => handleRemoveDocument(doc.id)}
                        color="error"
                        aria-label={`Remove ${doc.name}`}
                      >
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  </Box>
                ))}
              </Box>
            )}
          </Grid>
        </Grid>

        <Box sx={{ mt: 3, display: 'flex', justifyContent: 'flex-end' }}>
          <Button type="submit" variant="contained" color="primary" size="large">
            Create Project & Notify Manager
          </Button>
        </Box>
      </Box>

      <DocumentPreviewModal
        open={Boolean(previewDoc)}
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </SectionCard>
  );
}

export default CreateProjectTab;

