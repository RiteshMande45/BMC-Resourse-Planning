import React from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import CloseIcon from '@mui/icons-material/Close';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import { useTheme } from '@mui/material/styles';

export function DocumentPreviewModal({ open, document: doc, onClose }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  if (!doc) return null;

  const hasLiveUrl = Boolean(doc.url && doc.url !== '#');
  const lowerName = (doc.name || '').toLowerCase();
  const isImage =
    doc.mimeType?.startsWith('image/') ||
    /\.(png|jpe?g|gif|webp|svg)$/i.test(lowerName);
  const isPdfOrText =
    doc.mimeType === 'application/pdf' ||
    doc.mimeType?.startsWith('text/') ||
    /\.(pdf|txt|csv|md|json)$/i.test(lowerName);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          pb: 1.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
          <DescriptionOutlinedIcon color="primary" />
          <Typography variant="subtitle1" fontWeight={700} noWrap>
            {doc.name}
          </Typography>
          <Chip label={doc.type || 'DOC'} size="small" color="primary" variant="outlined" />
        </Box>
        <IconButton size="small" onClick={onClose} aria-label="close preview">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ p: 2.5 }}>
        {hasLiveUrl && isImage ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', maxHeight: 480, overflow: 'auto' }}>
            <Box
              component="img"
              src={doc.url}
              alt={doc.name}
              sx={{ maxWidth: '100%', maxHeight: 460, borderRadius: 2, objectFit: 'contain' }}
            />
          </Box>
        ) : hasLiveUrl && isPdfOrText ? (
          <Box
            component="iframe"
            src={doc.url}
            title={doc.name}
            sx={{
              width: '100%',
              height: 460,
              border: `1px solid ${theme.palette.divider}`,
              borderRadius: 2,
              backgroundColor: '#FFFFFF',
            }}
          />
        ) : (
          <Box
            sx={{
              p: 3,
              borderRadius: 2,
              border: `1px dashed ${theme.palette.divider}`,
              backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F9FAFB',
              textAlign: 'center',
            }}
          >
            <DescriptionOutlinedIcon sx={{ fontSize: 48, color: 'primary.main', mb: 1 }} />
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>
              {doc.name}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Document Type: <strong>{doc.type || 'Other'}</strong>
              {doc.size ? ` • Size: ${(doc.size / 1024).toFixed(1)} KB` : ''}
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block">
              {hasLiveUrl
                ? 'Inline preview is not supported for this file format in the browser. Click "Open in New Tab" below to inspect or download it.'
                : 'This is a pre-loaded sample project document. Upload a PDF, image, or text file to preview its live contents here.'}
            </Typography>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.75 }}>
        {hasLiveUrl && (
          <Button
            component="a"
            href={doc.url}
            target="_blank"
            rel="noopener noreferrer"
            variant="outlined"
            startIcon={<OpenInNewOutlinedIcon fontSize="small" />}
          >
            Open in New Tab
          </Button>
        )}
        <Button onClick={onClose} variant="contained" color="primary">
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default DocumentPreviewModal;
