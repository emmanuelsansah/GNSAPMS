import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Search, ShieldAlert, XCircle } from 'lucide-react';
import { loadPublicVerification } from '../lib/firestoreService';
import { ReportVerificationRecord } from '../types/gnsapms';

export const VerifyReportPage: React.FC<{
  initialCode?: string;
  onBack: () => void;
}> = ({ initialCode = '', onBack }) => {
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [record, setRecord] = useState<ReportVerificationRecord | null>(null);

  const runLookup = async (target: string) => {
    const clean = target.trim();
    if (!clean) return;
    setLoading(true);
    setSearched(true);
    try {
      const res = await loadPublicVerification(clean);
      setRecord(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) runLookup(initialCode);
  }, [initialCode]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <div className="ghana-tricolor-bar" />
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#0b1e3d] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to GNSAPMS
        </button>
        <span className="text-xs text-slate-500">Public Report Card Verification</span>
      </header>

      <main className="flex-1 flex items-start justify-center p-6 pt-12">
        <div className="w-full max-w-xl bg-white border border-slate-200 p-8">
          <h1 className="text-xl font-bold text-[#0b1e3d]">Verify Pupil Report Card</h1>
          <p className="text-sm text-slate-600 mt-1">
            Enter the unique reference number printed on the report card. Only minimal verification details are displayed to protect student privacy under Act 843.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runLookup(code);
            }}
            className="mt-6 flex gap-2"
          >
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="GNS-AS001-T1-DEMO01"
              className="flex-1 border border-slate-300 px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-[#0b1e3d]"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0b1e3d] hover:bg-[#152e59] disabled:opacity-60"
            >
              <Search className="w-4 h-4" />
              {loading ? 'Checking...' : 'Check'}
            </button>
          </form>

          {searched && !loading && (
            <div className="mt-6 border-t border-slate-200 pt-6">
              {record ? (
                record.status === 'revoked' ? (
                  <div className="border border-red-200 bg-red-50 p-4 flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 text-[#ce1126] shrink-0 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-bold text-[#ce1126]">Report Card Revoked</p>
                      <p className="text-slate-700 mt-1">Reference {record.refCode} is no longer valid. Contact the issuing school directly.</p>
                    </div>
                  </div>
                ) : (
                  <div className="border border-emerald-200 bg-emerald-50/60 p-5 space-y-3">
                    <div className="flex items-center gap-2 text-[#006b3f] font-bold text-sm">
                      <CheckCircle2 className="w-5 h-5" />
                      Authentic Record Located
                    </div>
                    <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-emerald-200/70">
                      <div>
                        <dt className="text-slate-500">Reference Code</dt>
                        <dd className="font-mono font-semibold text-[#0b1e3d]">{record.refCode}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Pupil Initials (Masked)</dt>
                        <dd className="font-mono font-semibold text-[#0b1e3d]">{record.maskedInitials}</dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-slate-500">Issuing School</dt>
                        <dd className="font-semibold text-slate-900">{record.schoolName}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Academic Period</dt>
                        <dd className="text-slate-900">{record.academicYearLabel} · {record.termName}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Status</dt>
                        <dd className="uppercase font-semibold text-[#006b3f]">{record.status}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Issued Date</dt>
                        <dd className="font-mono text-slate-800">{record.issuedAt.slice(0, 10)}</dd>
                      </div>
                      {record.checksum && (
                        <div>
                          <dt className="text-slate-500">Integrity Checksum</dt>
                          <dd className="font-mono text-slate-800">{record.checksum}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                )
              ) : (
                <div className="border border-slate-200 bg-slate-50 p-4 flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-semibold text-slate-800">No Matching Record Found</p>
                    <p className="text-slate-600 mt-1">
                      Verify the reference code exactly as printed on the report card, including dashes.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
