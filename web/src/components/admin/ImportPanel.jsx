import { useState } from 'react';
import Button from '../ui/Button.jsx';
import FormField from '../ui/FormField.jsx';
import PasswordField from '../ui/PasswordField.jsx';
import { useToast } from '../ui/Toast.jsx';
import { adminApi } from '../../services/api.js';
import './admin.css';

/** Same normalisation as before: "AID" -> stream, "AID A7" -> stream AID + section A7. */
function parseStream(input) {
  const raw = String(input || '').trim();
  if (!raw) return { stream: '', section: '' };
  const m = raw.match(/^(.+?)[\s-]+([A-Za-z0-9]+)$/);
  if (!m) return { stream: raw.toUpperCase(), section: '' };
  return { stream: m[1].trim().toUpperCase(), section: m[2].trim().toUpperCase() };
}

function summary(p) {
  const kv = (o) => Object.entries(o || {}).map(([k, v]) => `${k}: ${v}`).join(', ');
  const streams = kv(p.streams);
  const sections = kv(p.sections);
  return `Processed ${p.total} rows (new ${p.inserted || 0}, updated ${p.updated || 0}, unchanged ${p.skipped || 0})${streams ? ` · Departments ${streams}` : ''}${sections ? ` · Sections ${sections}` : ''}`;
}

export default function ImportPanel({ onDone }) {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [imp, setImp] = useState({ stream: '', section: '' });
  const [impErr, setImpErr] = useState({});
  const [impBusy, setImpBusy] = useState(false);
  const [impResult, setImpResult] = useState('');
  const [tplBusy, setTplBusy] = useState(false);

  const [man, setMan] = useState({ regNo: '', fullName: '', password: '', stream: '', section: '' });
  const [manErr, setManErr] = useState({});
  const [manBusy, setManBusy] = useState(false);
  const [manResult, setManResult] = useState('');

  const runImport = async (e) => {
    e.preventDefault();
    const { stream, section: fromStream } = parseStream(imp.stream);
    const section = (imp.section.trim() || fromStream).toUpperCase();
    const errs = {};
    if (!section) errs.section = 'Target section is required';
    if (!file) errs.file = 'Choose a .xlsx, .xls or .csv file';
    setImpErr(errs);
    if (Object.keys(errs).length) return;
    setImpBusy(true);
    try {
      const res = await adminApi.importStudents({ file, stream, section });
      setImpResult(summary(res));
      toast.success('Student import complete');
      setFile(null);
      setFileKey((k) => k + 1);
      setImp({ stream: '', section: '' });
      onDone?.();
    } catch (err) {
      toast.error(err.message || 'Import failed');
    } finally {
      setImpBusy(false);
    }
  };

  const template = async () => {
    setTplBusy(true);
    try { await adminApi.downloadTemplate(); toast.success('Template downloaded'); } catch (err) { toast.error(err.message || 'Failed to download template'); } finally { setTplBusy(false); }
  };

  const runManual = async (e) => {
    e.preventDefault();
    const regNo = man.regNo.trim().toUpperCase();
    const { stream, section: fromStream } = parseStream(man.stream);
    const section = (man.section.trim() || fromStream).toUpperCase();
    const errs = {};
    if (!regNo) errs.regNo = 'Register number is required';
    if (!man.fullName.trim()) errs.fullName = 'Student name is required';
    if (man.password.length < 6) errs.password = 'Use at least 6 characters';
    if (!section) errs.section = 'Target section is required';
    setManErr(errs);
    if (Object.keys(errs).length) return;
    setManBusy(true);
    try {
      const res = await adminApi.importStudents({ stream, section, manualStudents: `${regNo} | ${man.fullName.trim()} | ${stream || ''} | ${section}` });
      await adminApi.resetStudentPassword(regNo, man.password);
      setManResult(summary(res));
      toast.success('Student saved');
      setMan({ regNo: '', fullName: '', password: '', stream: '', section: '' });
      onDone?.();
    } catch (err) {
      toast.error(err.message || 'Failed to save student');
    } finally {
      setManBusy(false);
    }
  };

  const setI = (k) => (e) => { setImp((f) => ({ ...f, [k]: e.target.value })); setImpErr((x) => ({ ...x, [k]: '' })); };
  const setM = (k) => (e) => { setMan((f) => ({ ...f, [k]: e.target.value })); setManErr((x) => ({ ...x, [k]: '' })); };

  return (
    <div className="cols-2">
      <form className="card panel" onSubmit={runImport} noValidate>
        <h2>Import from a spreadsheet</h2>
        <p className="muted">Use the template so columns match. Students already on file are updated, not duplicated.</p>
        <div className="form-row">
          <FormField label="Department" hint="Optional, e.g. AID" value={imp.stream} onChange={setI('stream')} />
          <FormField label="Section" hint="Required, e.g. A7" value={imp.section} onChange={setI('section')} error={impErr.section} />
        </div>
        <FormField key={fileKey} type="file" label="Student file" accept=".xlsx,.xls,.csv" error={impErr.file} onChange={(e) => { setFile(e.target.files?.[0] || null); setImpErr((x) => ({ ...x, file: '' })); }} />
        <div className="row-actions">
          <Button type="submit" loading={impBusy} icon="upload">Upload and import</Button>
          <Button variant="secondary" icon="download" loading={tplBusy} onClick={template}>Download template</Button>
        </div>
        {impResult && <p className="import-result" role="status">{impResult}</p>}
      </form>

      <form className="card panel" onSubmit={runManual} noValidate>
        <h2>Add one student</h2>
        <p className="muted">Creates the student and sets their first password.</p>
        <div className="form-row">
          <FormField label="Register number" value={man.regNo} onChange={setM('regNo')} error={manErr.regNo} autoComplete="off" />
          <FormField label="Student name" value={man.fullName} onChange={setM('fullName')} error={manErr.fullName} />
          <FormField label="Department" hint="Optional" value={man.stream} onChange={setM('stream')} />
          <FormField label="Section" value={man.section} onChange={setM('section')} error={manErr.section} />
        </div>
        <PasswordField label="Password" autoComplete="new-password" value={man.password} onChange={setM('password')} error={manErr.password} />
        <div><Button type="submit" loading={manBusy} icon="plus">Save student</Button></div>
        {manResult && <p className="import-result" role="status">{manResult}</p>}
      </form>
    </div>
  );
}
