import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { Upload, Check, Trash2, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { db } from '../db';
import type { BloodEntry, BloodMarker } from '../types';
import { formatDateISO } from '../lib/dates';
import {
  extractTextFromPdfFile,
  parseBloodTestText,
  type ParsedBloodRow
} from '../lib/pdfParser';

function getTrendStatus(entries: BloodEntry[]): 'Improving' | 'Stable' | 'Declining' {
  if (entries.length < 2) return 'Stable';
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const prev = sorted[sorted.length - 2].value;
  const curr = sorted[sorted.length - 1].value;
  if (prev === 0) return 'Stable';
  const pct = ((curr - prev) / Math.abs(prev)) * 100;
  if (Math.abs(pct) < 3) return 'Stable';
  return pct > 0 ? 'Improving' : 'Declining';
}

export function BloodTestTracker() {
  const markers = useLiveQuery(() => db.bloodMarkers.toArray(), []);
  const entries = useLiveQuery(() => db.bloodEntries.orderBy('date').toArray(), []);

  const [reportDate, setReportDate] = useState(() => formatDateISO());
  const [sourceFile, setSourceFile] = useState('');
  const [rawText, setRawText] = useState('');
  const [reviewRows, setReviewRows] = useState<ParsedBloodRow[] | null>(null);
  const [selectedMarkerKey, setSelectedMarkerKey] = useState<string>('');
  const [extracting, setExtracting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  async function handleFileUpload(file: File | undefined) {
    if (!file) return;
    setExtracting(true);
    setSourceFile(file.name);
    setStatusMsg('');
    try {
      const text =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
          ? await extractTextFromPdfFile(file)
          : await file.text();
      setRawText(text);
      const parsed = parseBloodTestText(text);
      setReviewRows(parsed);
      setStatusMsg(
        parsed.length > 0
          ? `Detected ${parsed.length} markers. Review & edit before saving.`
          : 'No markers auto-matched. Edit text below as: Marker Value Unit RefRange'
      );
    } catch {
      setStatusMsg('Could not read PDF. Try pasting report lines directly.');
    } finally {
      setExtracting(false);
    }
  }

  function handleParseManualText() {
    if (!rawText.trim()) return;
    const parsed = parseBloodTestText(rawText);
    setReviewRows(parsed);
    setStatusMsg(`Parsed ${parsed.length} candidate markers for review.`);
  }

  async function saveReviewedMarkers() {
    if (!reviewRows) return;
    const selected = reviewRows.filter((r) => r.selected && r.markerName.trim() && !Number.isNaN(r.value));
    const now = Date.now();

    for (const row of selected) {
      const key = row.markerName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const existingMarker = await db.bloodMarkers.where('key').equals(key).first();
      if (!existingMarker) {
        const newMarker: BloodMarker = {
          key,
          name: row.markerName.trim(),
          unit: row.unit.trim() || 'units',
          refMin: row.refMin,
          refMax: row.refMax,
          refRangeText: row.refRangeText.trim(),
          createdAt: now
        };
        await db.bloodMarkers.add(newMarker);
      }

      await db.bloodEntries.add({
        markerKey: key,
        date: reportDate,
        value: Number(row.value),
        unit: row.unit.trim() || 'units',
        refRangeText: row.refRangeText.trim(),
        sourceFile: sourceFile || 'manual',
        createdAt: now
      });
    }

    setReviewRows(null);
    setStatusMsg(`Saved ${selected.length} blood marker readings.`);
  }

  const activeMarker = useMemo(() => {
    const list = markers ?? [];
    if (!list.length) return null;
    return list.find((m) => m.key === selectedMarkerKey) ?? list[0];
  }, [markers, selectedMarkerKey]);

  const activeSeries = useMemo(() => {
    if (!activeMarker) return [];
    return (entries ?? [])
      .filter((e) => e.markerKey === activeMarker.key)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [entries, activeMarker]);

  return (
    <div className="space-y-4 pb-6">
      <div className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-base font-semibold">Dynamic Blood Test PDF Importer</h2>
        <p className="text-xs text-muted">
          Schema-less on-device extraction (`pdfjs-dist`). Any marker detected (Iron, Vitamin D, RBC, Hemoglobin, Calcium…) is created automatically after your review.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-bg active:scale-95">
            <Upload className="h-3.5 w-3.5" />
            {extracting ? 'Reading PDF…' : 'Upload Blood Report PDF'}
            <input
              type="file"
              accept=".pdf,.txt,application/pdf,text/plain"
              className="hidden"
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
            />
          </label>
          <input
            type="date"
            value={reportDate}
            onChange={(e) => setReportDate(e.target.value)}
            className="rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-xs outline-none focus:border-primary"
          />
          <button
            onClick={handleParseManualText}
            className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-semibold hover:border-primary"
          >
            Parse Text
          </button>
        </div>

        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={4}
          placeholder={`Example:\nHemoglobin 14.6 g/dL 13.0-17.0\nVitamin D 28.4 ng/mL 30-100\nIron 95 ug/dL 65-175`}
          className="mt-3 w-full rounded-xl border border-border bg-surface-2 p-3 font-mono text-xs outline-none focus:border-primary"
        />

        {statusMsg && <p className="mt-2 text-xs font-medium text-primary">{statusMsg}</p>}
      </div>

      {/* Mandatory Review & Edit Table */}
      {reviewRows && (
        <div className="space-y-3 rounded-2xl border border-primary/60 bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Review Extracted Markers</h3>
            <div className="flex gap-2">
              <button
                onClick={() => setReviewRows(null)}
                className="rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={saveReviewedMarkers}
                className="inline-flex items-center gap-1 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-bg active:scale-95"
              >
                <Check className="h-3.5 w-3.5" /> Save Selected
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {reviewRows.map((row, idx) => (
              <div
                key={row.tempId}
                className="grid grid-cols-12 items-center gap-1.5 rounded-xl border border-border bg-surface-2 p-2 text-xs"
              >
                <input
                  type="checkbox"
                  checked={row.selected}
                  onChange={(e) =>
                    setReviewRows(
                      reviewRows.map((r, i) =>
                        i === idx ? { ...r, selected: e.target.checked } : r
                      )
                    )
                  }
                  className="col-span-1 accent-primary"
                />
                <input
                  value={row.markerName}
                  onChange={(e) =>
                    setReviewRows(
                      reviewRows.map((r, i) =>
                        i === idx ? { ...r, markerName: e.target.value } : r
                      )
                    )
                  }
                  className="col-span-4 rounded-lg border border-border bg-surface px-2 py-1 text-xs"
                  placeholder="Marker"
                />
                <input
                  type="number"
                  step="any"
                  value={row.value}
                  onChange={(e) =>
                    setReviewRows(
                      reviewRows.map((r, i) =>
                        i === idx ? { ...r, value: Number(e.target.value) } : r
                      )
                    )
                  }
                  className="col-span-2 rounded-lg border border-border bg-surface px-2 py-1 font-mono text-xs"
                />
                <input
                  value={row.unit}
                  onChange={(e) =>
                    setReviewRows(
                      reviewRows.map((r, i) =>
                        i === idx ? { ...r, unit: e.target.value } : r
                      )
                    )
                  }
                  className="col-span-2 rounded-lg border border-border bg-surface px-2 py-1 text-xs"
                  placeholder="Unit"
                />
                <input
                  value={row.refRangeText}
                  onChange={(e) =>
                    setReviewRows(
                      reviewRows.map((r, i) =>
                        i === idx ? { ...r, refRangeText: e.target.value } : r
                      )
                    )
                  }
                  className="col-span-2 rounded-lg border border-border bg-surface px-2 py-1 text-xs"
                  placeholder="Ref"
                />
                <button
                  onClick={() => setReviewRows(reviewRows.filter((_, i) => i !== idx))}
                  className="col-span-1 flex justify-center text-muted hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Marker List & Trend Chart */}
      {(markers ?? []).length > 0 && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(markers ?? []).map((m) => {
              const mEntries = (entries ?? []).filter((e) => e.markerKey === m.key);
              const latest = mEntries[mEntries.length - 1];
              const trend = getTrendStatus(mEntries);
              const active = activeMarker?.key === m.key;

              return (
                <button
                  key={m.key}
                  onClick={() => setSelectedMarkerKey(m.key)}
                  className={`flex items-center justify-between rounded-2xl border p-3.5 text-left transition ${
                    active
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-surface hover:border-border/80'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold">{m.name}</p>
                    <p className="text-[11px] text-muted">
                      Ref: {m.refRangeText || '—'} · {mEntries.length} reading{mEntries.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-sm font-bold tabular-nums">
                      {latest ? `${latest.value} ${m.unit}` : '—'}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                        trend === 'Improving'
                          ? 'text-success'
                          : trend === 'Declining'
                          ? 'text-danger'
                          : 'text-muted'
                      }`}
                    >
                      {trend === 'Improving' ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : trend === 'Declining' ? (
                        <TrendingDown className="h-3 w-3" />
                      ) : (
                        <Minus className="h-3 w-3" />
                      )}
                      {trend}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {activeMarker && activeSeries.length > 0 && (
            <div className="rounded-2xl border border-border bg-surface p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  {activeMarker.name} ({activeMarker.unit})
                </h3>
                <span className="text-xs text-muted">
                  Status: <strong className="text-text">{getTrendStatus(activeSeries)}</strong>
                </span>
              </div>
              <div className="mt-3 h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={activeSeries.map((e) => ({ date: e.date, value: e.value }))}
                  >
                    <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" opacity={0.4} />
                    <XAxis dataKey="date" tick={{ fill: 'var(--color-muted)', fontSize: 10 }} />
                    <YAxis domain={['auto', 'auto']} tick={{ fill: 'var(--color-muted)', fontSize: 10 }} width={36} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--color-surface)',
                        borderColor: 'var(--color-border)',
                        borderRadius: '12px',
                        fontSize: '12px'
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="var(--color-primary)"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
