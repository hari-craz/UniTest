import { useEffect, useMemo, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { SkeletonRows } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import SubjectSwitcher from '../../components/staff/SubjectSwitcher.jsx';
import SubjectGate from '../../components/staff/SubjectGate.jsx';
import { useStaff } from '../../context/StaffContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { staffApi } from '../../services/api.js';
import '../student/StudentPages.css';
import '../../components/staff/staff.css';

const FIELDS = [['al1', 'AL 1'], ['al2', 'AL 2'], ['ssa1', 'SSA 1'], ['ssa2', 'SSA 2']];

/** Same rule as before: empty stays empty, otherwise clamp to 0-20 with 2 decimals. */
function clampMark(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.min(20, Math.max(0, n)) * 100) / 100;
}
const show = (v) => (v === null || v === undefined ? '' : String(v));

export default function MarksPage() {
  const toast = useToast();
  const { subjectId, hasSubject } = useStaff();
  const entry = useFetch(({ signal }) => staffApi.marksEntry(subjectId, signal), [subjectId, hasSubject], { enabled: hasSubject });
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const rows = useMemo(() => entry.data || [], [entry.data]);

  useEffect(() => { setDraft({}); }, [entry.data, subjectId]);

  const dirty = Object.keys(draft);
  const value = (row, f) => (draft[row.regNo] && f in draft[row.regNo] ? draft[row.regNo][f] : show(row[f]));
  const edit = (row, f) => (e) => {
    const v = e.target.value;
    setDraft((d) => ({ ...d, [row.regNo]: { ...d[row.regNo], [f]: v } }));
  };
  const blur = (row, f) => () => {
    const v = draft[row.regNo]?.[f];
    if (v === undefined) return;
    const clamped = clampMark(v);
    setDraft((d) => ({ ...d, [row.regNo]: { ...d[row.regNo], [f]: show(clamped) } }));
  };

  const saveAll = async () => {
    setSaving(true);
    let failed = 0;
    for (const reg of dirty) {
      const row = rows.find((r) => r.regNo === reg);
      if (!row) continue;
      const merged = Object.fromEntries(FIELDS.map(([f]) => [f, clampMark(value(row, f))]));
      try {
        await staffApi.saveMarksRow({ subjectId, regNo: reg, ...merged });
      } catch { failed += 1; }
    }
    setSaving(false);
    if (failed) toast.error(`${failed} row${failed > 1 ? 's' : ''} could not be saved. Try again.`);
    else toast.success(`Saved marks for ${dirty.length} student${dirty.length === 1 ? '' : 's'}`);
    entry.reload();
  };

  const exportList = async () => {
    setExporting(true);
    try { await staffApi.downloadMarksReport(subjectId); } catch (err) { toast.error(err.message || 'Download failed'); } finally { setExporting(false); }
  };

  return (
    <>
      <PageHeader
        title="Marks entry"
        subtitle="Assignment (AL) and self-study (SSA) marks, out of 20."
        actions={(
          <>
            <SubjectSwitcher />
            <Button variant="secondary" icon="download" loading={exporting} onClick={exportList} disabled={!hasSubject}>Marks list</Button>
          </>
        )}
      />
      <SubjectGate>
        {entry.loading && <SkeletonRows rows={6} cols={6} />}
        {entry.error && <p className="field-error" role="alert">{entry.error.message}</p>}
        {!entry.loading && !rows.length && !entry.error && (
          <div className="card"><EmptyState icon="edit" title="No students to mark">Students assigned to this subject will be listed here.</EmptyState></div>
        )}
        {rows.length > 0 && (
          <>
            <div className="table-wrap">
              <table className="table marks-table cards">
                <thead><tr><th>#</th><th>Student</th><th>Section</th>{FIELDS.map(([f, l]) => <th key={f}>{l}</th>)}</tr></thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={row.regNo}>
                      <td data-label="#">{i + 1}</td>
                      <td className="wide"><div className="name-cell"><strong>{row.studentName}</strong><small>{row.regNo}</small></div></td>
                      <td data-label="Section">{row.section || '–'}</td>
                      {FIELDS.map(([f, l]) => (
                        <td key={f} data-label={l}>
                          <input
                            className="input marks-input"
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max="20"
                            step="0.25"
                            aria-label={`${l} for ${row.studentName}`}
                            value={value(row, f)}
                            onChange={edit(row, f)}
                            onBlur={blur(row, f)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="savebar" role="status">
              <span className="muted">{dirty.length ? `${dirty.length} student${dirty.length === 1 ? '' : 's'} with unsaved changes` : 'All changes saved'}</span>
              <Button icon="check" loading={saving} disabled={!dirty.length} onClick={saveAll}>Save all</Button>
            </div>
          </>
        )}
      </SubjectGate>
    </>
  );
}
