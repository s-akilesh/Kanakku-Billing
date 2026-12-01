import { useMemo, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, MenuItem, Stack, TextField, Tooltip } from '@mui/material';
import PrintRounded from '@mui/icons-material/PrintRounded';
import DesignServicesRounded from '@mui/icons-material/DesignServicesRounded';
import type { DocType, PrintTemplate, SimpleConfig } from '@kanakku/shared';
import { useTemplates } from '../api';
import { useIsOwner } from '../auth';
import { PAPER, renderDocument, type PrintCtx } from './engine';
import { PrintFrame, type PrintFrameHandle } from './PrintFrame';

/** The design to print with: the one picked, else the default for this document type. */
export function useDocTemplate(docType: DocType) {
  const q = useTemplates(docType);
  const [id, setId] = useState<number | null>(null);
  const list = q.data || [];
  const template: PrintTemplate | undefined = list.find(x => x.id === id) || list.find(x => x.is_default) || list[0];
  return { list, template, setId, loading: q.isLoading };
}

/**
 * Print toolbar + document. `preview` shows the rendered page (bill screen);
 * otherwise the page is rendered off-screen and only printed.
 */
export function PrintDoc({ docType, build, preview, label }: {
  docType: DocType; build: (cfg: SimpleConfig) => PrintCtx; preview?: boolean; label?: string;
}) {
  const { t } = useTranslation();
  const owner = useIsOwner();
  const frame = useRef<PrintFrameHandle>(null);
  const { list, template, setId } = useDocTemplate(docType);
  const page = useMemo(() => (template ? renderDocument(template, build(template.config)).page : ''), [template, build]);

  const toolbar = (
    <Stack direction="row" spacing={1} alignItems="center" className="no-print">
      {list.length > 1 && template && (
        <TextField select size="small" value={template.id} onChange={e => setId(Number(e.target.value))} sx={{ minWidth: 170 }} label={t('design')}>
          {list.map(x => <MenuItem key={x.id} value={x.id}>{x.name}</MenuItem>)}
        </TextField>
      )}
      <Button variant="contained" startIcon={<PrintRounded />} disabled={!template} onClick={() => frame.current?.print()}>{label || t('print')}</Button>
      {owner && preview && template && (
        <Tooltip title={t('editDesign')}><IconButton component={RouterLink} to={`/templates/${template.id}`}><DesignServicesRounded /></IconButton></Tooltip>
      )}
    </Stack>
  );
  if (!template) return toolbar;
  return (
    <>
      {toolbar}
      <PrintFrame ref={frame} page={page} pageWidthPx={PAPER[template.paper].px} fitWidth={preview} hidden={!preview} />
    </>
  );
}
