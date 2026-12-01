import { forwardRef, useImperativeHandle, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Button, CircularProgress, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import AddPhotoAlternateRounded from '@mui/icons-material/AddPhotoAlternateRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DescriptionRounded from '@mui/icons-material/DescriptionRounded';
import PictureAsPdfRounded from '@mui/icons-material/PictureAsPdfRounded';
import { useQueryClient } from '@tanstack/react-query';
import { api, uploadFile, useAttachments } from '../api';
import { useConfirm, useToast } from './ui';

export interface FileBoxHandle { uploadPending: (ownerId: number) => Promise<void> }

const TILE = { width: 120, height: 120, borderRadius: 2, border: 1, borderColor: 'divider', overflow: 'hidden', position: 'relative' as const, bgcolor: 'background.paper' };

/** Photos & files for an entry / load / bill / person. With no ownerId it holds files until uploadPending() is called. */
export const FileBox = forwardRef<FileBoxHandle, { ownerType: string; ownerId?: number | null }>(({ ownerType, ownerId }, ref) => {
  const { t } = useTranslation();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const files = useAttachments(ownerType, ownerId);
  const [pending, setPending] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['attachments', ownerType, ownerId] });

  useImperativeHandle(ref, () => ({
    async uploadPending(id: number) { for (const f of pending) await uploadFile(ownerType, id, f).catch(e => toast(e.message, 'error')); setPending([]); },
  }), [pending, ownerType, toast]);

  const add = async (list: File[]) => {
    if (!ownerId) return setPending(p => [...p, ...list]);
    setBusy(true);
    for (const f of list) await uploadFile(ownerType, ownerId, f).catch(e => toast(e.message, 'error'));
    setBusy(false); refresh();
  };
  const remove = async (id: number) => {
    if (!(await confirm(t('confirmDelete')))) return;
    await api('/attachments/' + id, { method: 'DELETE' }); refresh();
  };

  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1.5 }}>
      {files.data?.map(f => (
        <Box key={f.id} sx={TILE}>
          <Box component="a" href={`/api/attachments/${f.id}/file`} target="_blank" rel="noreferrer" sx={{ display: 'block', width: '100%', height: '100%' }}>
            {f.mime.startsWith('image/')
              ? <Box component="img" src={`/api/attachments/${f.id}/file`} alt={f.file_name} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <Stack alignItems="center" justifyContent="center" sx={{ height: '100%', color: 'text.secondary', p: 1 }}>
                  {f.mime === 'application/pdf' ? <PictureAsPdfRounded sx={{ fontSize: 40, color: '#d14343' }} /> : <DescriptionRounded sx={{ fontSize: 40 }} />}
                  <Typography variant="caption" noWrap sx={{ maxWidth: '100%' }}>{f.file_name}</Typography>
                </Stack>}
          </Box>
          <Tooltip title={t('delete')}>
            <IconButton size="small" onClick={() => remove(f.id)} sx={{ position: 'absolute', top: 4, right: 4, bgcolor: 'rgba(0,0,0,.55)', color: '#fff', '&:hover': { bgcolor: 'rgba(0,0,0,.75)' } }}>
              <CloseRounded fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ))}
      {pending.map((f, i) => (
        <Box key={i} sx={{ ...TILE, borderStyle: 'dashed' }}>
          <Stack alignItems="center" justifyContent="center" sx={{ height: '100%', color: 'text.secondary', p: 1 }}>
            <DescriptionRounded sx={{ fontSize: 36 }} /><Typography variant="caption" noWrap sx={{ maxWidth: '100%' }}>{f.name}</Typography>
          </Stack>
          <IconButton size="small" onClick={() => setPending(p => p.filter((_, j) => j !== i))} sx={{ position: 'absolute', top: 4, right: 4 }}><CloseRounded fontSize="small" /></IconButton>
        </Box>
      ))}
      <Button component="label" variant="outlined" sx={{ ...TILE, flexDirection: 'column', gap: 0.5, borderStyle: 'dashed', color: 'text.secondary', textAlign: 'center', px: 1 }}>
        {busy ? <CircularProgress size={28} /> : <AddPhotoAlternateRounded sx={{ fontSize: 34, color: 'primary.main' }} />}
        <Typography variant="caption" sx={{ lineHeight: 1.2 }}>{t('addFile')}</Typography>
        <input hidden type="file" multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
          onChange={e => { const l = [...(e.target.files || [])]; e.target.value = ''; void add(l); }} />
      </Button>
    </Stack>
  );
});
FileBox.displayName = 'FileBox';
