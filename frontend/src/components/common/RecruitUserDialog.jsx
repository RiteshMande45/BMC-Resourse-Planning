import React, { useState, useEffect } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Grid from '@mui/material/Grid';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import LinearProgress from '@mui/material/LinearProgress';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import CloseIcon from '@mui/icons-material/Close';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import { ALL_ROLES, ROLE_LABELS, ROLES } from '../../constants/roles';
import { MOCK_SKILLS } from '../../mocks/skills';
import {
  addRecruitedUser,
  analyzeResumeContent,
  extractReadableResumeText,
} from '../../utils/userStore';
import { getResourceRequests, sendToOwner } from '../../api/services/resourceRequestService';
import { useNotification } from '../../context/NotificationContext';
import { DocumentPreviewModal } from './DocumentPreviewModal';

const RECRUIT_SOURCES = [
  'LinkedIn Recruiter',
  'Naukri Portal',
  'Indeed / Job Board',
  'Employee Referral',
  'Campus / Internship Conversion',
  'Staffing Agency',
];

function generateTempPassword() {
  const num = Math.floor(100 + Math.random() * 900);
  return `Join@${num}!`;
}

export function RecruitUserDialog({ open, onClose, initialRequest = null, onSuccess }) {
  const { showNotification } = useNotification();

  const [openRequests, setOpenRequests] = useState([]);
  const [targetRequestId, setTargetRequestId] = useState('');
  const [source, setSource] = useState(RECRUIT_SOURCES[0]);
  const [resumeFile, setResumeFile] = useState(null);
  const [resumeText, setResumeText] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);

  const [aiResult, setAiResult] = useState({
    detectedSkills: [],
    experienceYears: null,
    matchPercent: 0,
    aiRecommended: false,
  });

  const [form, setForm] = useState({
    name: '',
    email: '',
    role: ROLES.EMPLOYEE,
    designation: 'Software Engineer',
    department: 'Engineering',
    weeklyHours: 40,
    password: generateTempPassword(),
    skills: [],
    sendToOwnerApproval: true,
  });

  const [createdCredentials, setCreatedCredentials] = useState(null);

  useEffect(() => {
    if (!open) return;
    setCreatedCredentials(null);
    getResourceRequests()
      .then((list) => {
        const active = (list || []).filter((r) => r.status !== 'fulfilled');
        setOpenRequests(active);
        if (initialRequest?.id) {
          setTargetRequestId(initialRequest.id);
        } else if (active[0]?.id) {
          setTargetRequestId(active[0].id);
        }
      })
      .catch(() => {});
  }, [open, initialRequest]);

  const selectedRequest = openRequests.find((r) => r.id === targetRequestId) || initialRequest;
  const requiredSkills = (selectedRequest?.lines || []).map((l) => l.skillName).filter(Boolean);

  // Re-run AI matcher whenever resume text/file or target request changes
  useEffect(() => {
    if (!resumeFile && !resumeText.trim()) return;
    const analysis = analyzeResumeContent(resumeText, resumeFile?.name || '', requiredSkills);
    setAiResult(analysis);
    if (analysis.detectedSkills.length > 0) {
      setForm((prev) => ({
        ...prev,
        skills: Array.from(new Set([...prev.skills, ...analysis.detectedSkills])),
      }));
    }
  }, [resumeText, resumeFile, targetRequestId]);

  const handleResumeUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const extracted = await extractReadableResumeText(file);
    setResumeFile({
      name: file.name,
      url,
      mimeType: file.type,
      size: file.size,
      type: 'Resume',
    });
    if (extracted.trim()) {
      setResumeText(extracted);
    }
    // Infer candidate name cleanly from filename if empty
    if (!form.name.trim()) {
      const cleanName = file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\b(resume|cv)\b/gi, '')
        .trim();
      if (cleanName) {
        setForm((prev) => ({
          ...prev,
          name: cleanName.replace(/\b\w/g, (c) => c.toUpperCase()),
        }));
      }
    }
    e.target.value = '';
  };

  const toggleSkill = (skillName) => {
    setForm((prev) => ({
      ...prev,
      skills: prev.skills.includes(skillName)
        ? prev.skills.filter((s) => s !== skillName)
        : [...prev.skills, skillName],
    }));
  };

  const handleCopyCredentials = () => {
    if (!createdCredentials) return;
    const txt = `Email: ${createdCredentials.email}\nTemporary Password: ${createdCredentials.password}\nAssigned Role: ${ROLE_LABELS[createdCredentials.role]}`;
    navigator.clipboard?.writeText(txt);
    showNotification('Login credentials copied to clipboard.', 'info');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const { user } = addRecruitedUser({
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.role,
        designation: form.designation,
        department: form.department,
        weeklyHours: form.weeklyHours,
        skills: form.skills,
        resumeName: resumeFile?.name || '',
        resumeUrl: resumeFile?.url || '',
      });

      if (form.sendToOwnerApproval && selectedRequest?.id) {
        const candidatePayload = {
          name: user.name,
          email: user.email,
          skills: form.skills,
          matchPercent: aiResult.matchPercent || Math.min(100, form.skills.length * 25),
          source,
          resumeName: resumeFile?.name || 'Candidate_Resume.pdf',
          resumeUrl: resumeFile?.url || '#',
          assignedRole: user.role,
        };
        await sendToOwner(
          selectedRequest.id,
          `HR recruited external candidate ${user.name} via ${source} (${candidatePayload.matchPercent}% AI skill match) and assigned initial role "${ROLE_LABELS[user.role]}".`,
          candidatePayload
        );
      }

      setCreatedCredentials({
        name: user.name,
        email: user.email,
        password: form.password,
        role: user.role,
      });

      showNotification(
        `User "${user.name}" onboarded (${ROLE_LABELS[user.role]}). Owner can update their role anytime in Users & Settings.`,
        'success'
      );
      onSuccess && onSuccess();
    } catch (err) {
      showNotification(err.message || 'Failed to onboard recruited user.', 'error');
    }
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
        <DialogTitle
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            pb: 1.5,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <PersonAddAltOutlinedIcon color="primary" />
            <Typography variant="h6" fontWeight={700}>
              Recruit &amp; Onboard New Resource (HR)
            </Typography>
          </Box>
          <IconButton size="small" onClick={onClose} aria-label="close recruit dialog">
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        {createdCredentials ? (
          <DialogContent dividers>
            <Alert severity="success" sx={{ mb: 2.5 }}>
              <strong>Onboarding Complete!</strong> Share these credentials with{' '}
              <strong>{createdCredentials.name}</strong>. They can log in immediately and change their
              temporary password from <strong>Edit Profile → Change Password</strong>.
            </Alert>
            <Box
              sx={{
                p: 2.5,
                borderRadius: 2,
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'action.hover',
              }}
            >
              <Typography variant="body2" sx={{ mb: 0.75 }}>
                <strong>Employee Name:</strong> {createdCredentials.name}
              </Typography>
              <Typography variant="body2" sx={{ mb: 0.75 }}>
                <strong>Assigned Role:</strong> {ROLE_LABELS[createdCredentials.role]} (Owner can adjust in Users &amp; Settings)
              </Typography>
              <Typography variant="body2" sx={{ mb: 0.75 }}>
                <strong>Login Email:</strong> {createdCredentials.email}
              </Typography>
              <Typography variant="body2">
                <strong>Temporary Password:</strong> {createdCredentials.password}
              </Typography>
              <Button
                size="small"
                variant="outlined"
                startIcon={<ContentCopyOutlinedIcon fontSize="small" />}
                onClick={handleCopyCredentials}
                sx={{ mt: 2 }}
              >
                Copy Login Credentials
              </Button>
            </Box>
          </DialogContent>
        ) : (
          <form onSubmit={handleSubmit}>
            <DialogContent dividers>
              {/* Section 1: Hiring Source, Target Skill Request & Resume AI Screening */}
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
                1. Recruitment Source &amp; AI Resume Skill Screening
              </Typography>
              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    size="small"
                    label="Recruitment Source"
                    fullWidth
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                  >
                    {RECRUIT_SOURCES.map((src) => (
                      <MenuItem key={src} value={src}>
                        {src}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    size="small"
                    label="Link to Open Staffing Request (Optional)"
                    fullWidth
                    value={targetRequestId}
                    onChange={(e) => setTargetRequestId(e.target.value)}
                  >
                    <MenuItem value="">General Hiring Pool</MenuItem>
                    {openRequests.map((req) => (
                      <MenuItem key={req.id} value={req.id}>
                        {req.projectName} — {(req.lines || []).map((l) => l.skillName).join(', ')}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
              </Grid>

              <Box
                sx={{
                  p: 2,
                  borderRadius: 2,
                  border: '1px dashed',
                  borderColor: 'primary.main',
                  bgcolor: 'rgba(251, 102, 0, 0.04)',
                  mb: 2.5,
                }}
              >
                <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                  <Button
                    variant="contained"
                    color="primary"
                    component="label"
                    size="small"
                    startIcon={<UploadFileOutlinedIcon />}
                  >
                    Upload Resume (PDF / TXT / DOCX)
                    <input type="file" hidden accept=".pdf,.txt,.doc,.docx,.md" onChange={handleResumeUpload} />
                  </Button>
                  {resumeFile && (
                    <>
                      <Chip label={resumeFile.name} size="small" color="primary" variant="outlined" />
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                        onClick={() => setPreviewOpen(true)}
                      >
                        View Resume
                      </Button>
                    </>
                  )}
                </Box>

                <TextField
                  size="small"
                  label="Resume Text / Skills Summary (Auto-scanned for AI Skill Match)"
                  multiline
                  rows={2}
                  fullWidth
                  value={resumeText}
                  onChange={(e) => setResumeText(e.target.value)}
                  placeholder="Upload a resume or paste key skills/experience (e.g. '4 years in AWS, Python, Deep Learning, React')..."
                  sx={{ mb: 1.5, bgcolor: 'background.paper' }}
                />

                {(resumeFile || resumeText.trim()) && (
                  <Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                        <AutoAwesomeOutlinedIcon fontSize="small" color="primary" />
                        <Typography variant="caption" fontWeight={700}>
                          AI Skill Match Score{requiredSkills.length > 0 ? ` (vs ${requiredSkills.join(', ')})` : ''}:{' '}
                          {aiResult.matchPercent}%
                        </Typography>
                      </Box>
                      <Chip
                        size="small"
                        label={aiResult.aiRecommended ? 'AI Recommended' : 'Review Skills Manually'}
                        color={aiResult.aiRecommended ? 'success' : 'warning'}
                        sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700 }}
                      />
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={aiResult.matchPercent}
                      color={aiResult.matchPercent >= 60 ? 'success' : 'warning'}
                      sx={{ height: 7, borderRadius: 4, mb: 1 }}
                    />
                    <Typography variant="caption" color="text.secondary" display="block">
                      In-browser keyword skill matcher active. Click skills below to adjust candidate profile before onboarding.
                    </Typography>
                  </Box>
                )}
              </Box>

              <Divider sx={{ my: 2 }} />

              {/* Section 2: Role, Skills & Temporary Credentials */}
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
                2. New Joiner Account, Initial Role &amp; Temporary Login Password
              </Typography>
              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Full Name"
                    required
                    fullWidth
                    size="small"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Aarav Joshi"
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Corporate Email (Login ID)"
                    type="email"
                    required
                    fullWidth
                    size="small"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="e.g. aarav.joshi@bmc.com"
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    select
                    label="Initial Role (Set by HR)"
                    required
                    fullWidth
                    size="small"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    helperText="Owner can modify later in Users & Settings"
                  >
                    {ALL_ROLES.map((r) => (
                      <MenuItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    label="Designation"
                    fullWidth
                    size="small"
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    label="Temporary Password (For New Joiner)"
                    required
                    fullWidth
                    size="small"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    helperText="Employee can change after login"
                  />
                </Grid>
              </Grid>

              <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1 }}>
                CONFIRMED TECHNICAL SKILLS
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 2 }}>
                {MOCK_SKILLS.slice(0, 14).map((s) => (
                  <Chip
                    key={s.id}
                    label={s.name}
                    size="small"
                    clickable
                    color={form.skills.includes(s.name) ? 'primary' : 'default'}
                    onClick={() => toggleSkill(s.name)}
                  />
                ))}
              </Box>

              {selectedRequest && (
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={form.sendToOwnerApproval}
                      onChange={(e) => setForm({ ...form, sendToOwnerApproval: e.target.checked })}
                      color="primary"
                    />
                  }
                  label={
                    <Typography variant="body2">
                      Send shortlisted candidate &amp; resume to <strong>Owner</strong> for{' '}
                      <strong>{selectedRequest.projectName}</strong> approval
                    </Typography>
                  }
                />
              )}
            </DialogContent>

            <DialogActions sx={{ px: 3, py: 2 }}>
              <Button onClick={onClose}>Cancel</Button>
              <Button type="submit" variant="contained" color="primary">
                Onboard &amp; Create Login
              </Button>
            </DialogActions>
          </form>
        )}

        {createdCredentials && (
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={onClose} variant="contained" color="primary">
              Done
            </Button>
          </DialogActions>
        )}
      </Dialog>

      <DocumentPreviewModal
        open={previewOpen}
        document={resumeFile}
        onClose={() => setPreviewOpen(false)}
      />
    </>
  );
}

export default RecruitUserDialog;
