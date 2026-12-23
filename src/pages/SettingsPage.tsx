import React, { useState } from 'react';
import { Save, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, ToastBanner } from '../components/ui/Primitives';
import { validateWeightings } from '../lib/academicEngine';
import { logAudit, safeSetDoc } from '../lib/firestoreService';
import {
  AssessmentConfigRecord,
  EducationalStage,
  RankingMethod,
  SAMPLE_GRADING_BANDS,
  SAMPLE_KG_RATINGS,
  SystemSettingsRecord,
} from '../types/gnsapms';

export const SettingsPage: React.FC = () => {
  const { profile, effectiveRole, isSuperAdmin } = useAuth();
  const { settings, schools, assessmentConfigs, refreshData, refreshSettings, scopedSchoolId } = useData();

  const [brandForm, setBrandForm] = useState<SystemSettingsRecord>(settings);
  const [schoolId, setSchoolId] = useState(scopedSchoolId || schools[0]?.id || '');
  const [stage, setStage] = useState<EducationalStage>('Primary');
  const [classWeight, setClassWeight] = useState(50);
  const [examWeight, setExamWeight] = useState(50);
  const [passMark, setPassMark] = useState(50);
  const [rankingMethod, setRankingMethod] = useState<RankingMethod>('competition');

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || !profile) return;
    setSaving(true);
    try {
      const updated: SystemSettingsRecord = {
        ...brandForm,
        id: 'global',
        updatedBy: profile.uid,
        updatedAt: new Date().toISOString(),
      };
      await safeSetDoc('systemSettings', 'global', updated as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'SYSTEM_SETTINGS_UPDATED',
        entityType: 'systemSettings',
        entityId: 'global',
        summary: 'Updated institutional branding and system disclaimer settings.',
      });
      await refreshSettings();
      setToast({ msg: 'Institutional branding and system settings saved.', type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Save failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateWeightings(classWeight, examWeight);
    if (!check.valid) {
      setToast({ msg: check.message || 'Invalid weightings.', type: 'error' });
      return;
    }
    const targetSchool = schools.find((s) => s.id === schoolId) || schools[0];
    if (!targetSchool) return;
    setSaving(true);
    try {
      const id = `cfg-${targetSchool.id}-${stage.toLowerCase()}`.replace(/[^a-zA-Z0-9_-]/g, '');
      const existing = assessmentConfigs.find((c) => c.id === id);
      const rec: AssessmentConfigRecord = {
        id,
        schoolId: targetSchool.id,
        regionId: targetSchool.regionId,
        districtId: targetSchool.districtId,
        stage,
        classAssessmentWeight: classWeight,
        examWeight,
        passMark,
        rankingMethod,
        gradingBands: existing?.gradingBands?.length ? existing.gradingBands : SAMPLE_GRADING_BANDS,
        kgRatings: existing?.kgRatings?.length ? existing.kgRatings : SAMPLE_KG_RATINGS,
        isSample: false,
        updatedAt: new Date().toISOString(),
      };
      await safeSetDoc('assessmentConfigs', id, rec as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'ASSESSMENT_CONFIG_UPDATED',
        entityType: 'assessmentConfig',
        entityId: id,
        schoolId: targetSchool.id,
        summary: `Updated ${stage} weighting (${classWeight}%/${examWeight}%), pass mark ${passMark}%, ranking ${rankingMethod}.`,
      });
      await refreshData();
      setToast({ msg: `Saved ${stage} assessment configuration for ${targetSchool.name}.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Save failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Institutional Settings & Assessment Configuration"
        subtitle="Upload or disable authorized institutional branding assets, configure assessment weightings, and review external integration requirements."
      />

      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      {/* Assessment Configurator */}
      <form onSubmit={handleSaveAssessment} className="bg-white border border-slate-200 p-6 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-[#0b1e3d]">Assessment Weightings &amp; Ranking Policy</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Sample settings only — configure according to applicable NaCCA and GES assessment instructions. Weightings must sum to 100%.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={stage} onChange={(e) => setStage(e.target.value as EducationalStage)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
            <option value="KG">KG</option>
            <option value="Primary">Primary</option>
            <option value="JHS">JHS</option>
          </select>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Class Assessment (%)</label>
            <input type="number" min={0} max={100} value={classWeight} onChange={(e) => setClassWeight(Number(e.target.value))} className="w-full border border-slate-300 px-3 py-1.5 text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">End-of-Term Exam (%)</label>
            <input type="number" min={0} max={100} value={examWeight} onChange={(e) => setExamWeight(Number(e.target.value))} className="w-full border border-slate-300 px-3 py-1.5 text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Pass Mark (%)</label>
            <input type="number" min={0} max={100} value={passMark} onChange={(e) => setPassMark(Number(e.target.value))} className="w-full border border-slate-300 px-3 py-1.5 text-xs font-mono" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select value={rankingMethod} onChange={(e) => setRankingMethod(e.target.value as RankingMethod)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
            <option value="competition">Competition Ranking (1st, 1st, 3rd)</option>
            <option value="dense">Dense Ranking (1st, 1st, 2nd)</option>
            <option value="sequential">Sequential Ranking (1st, 2nd, 3rd)</option>
          </select>
          <button type="submit" disabled={saving || schools.length === 0} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#006b3f] text-white disabled:opacity-50">
            <Save className="w-3.5 h-3.5" /> Save Assessment Policy
          </button>
        </div>
      </form>

      {/* Institutional Branding Settings (Super Admin) */}
      <form onSubmit={handleSaveBranding} className="bg-white border border-slate-200 p-6 space-y-4">
        <div className="flex items-start gap-3 pb-3 border-b border-slate-200">
          <ShieldAlert className="w-5 h-5 text-[#9a6b00] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-bold text-[#0b1e3d]">Institutional Branding &amp; Official Asset Slots</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Do not fabricate official logos, seals, or signatures. Paste authorized official asset URLs only after obtaining formal permission from the respective institution.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-medium text-slate-600 mb-1">System Full Name</label>
            <input disabled={!isSuperAdmin} value={brandForm.systemName} onChange={(e) => setBrandForm({ ...brandForm, systemName: e.target.value })} className="w-full border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Short Name</label>
            <input disabled={!isSuperAdmin} value={brandForm.shortName} onChange={(e) => setBrandForm({ ...brandForm, shortName: e.target.value })} className="w-full border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Ghana Coat of Arms Asset URL (Disabled by default)</label>
            <input disabled={!isSuperAdmin} placeholder="Authorized asset URL..." value={brandForm.coatOfArmsUrl || ''} onChange={(e) => setBrandForm({ ...brandForm, coatOfArmsUrl: e.target.value })} className="w-full border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Ministry of Education Logo URL</label>
            <input disabled={!isSuperAdmin} placeholder="Authorized asset URL..." value={brandForm.ministryLogoUrl || ''} onChange={(e) => setBrandForm({ ...brandForm, ministryLogoUrl: e.target.value })} className="w-full border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Ghana Education Service (GES) Logo URL</label>
            <input disabled={!isSuperAdmin} placeholder="Authorized asset URL..." value={brandForm.gesLogoUrl || ''} onChange={(e) => setBrandForm({ ...brandForm, gesLogoUrl: e.target.value })} className="w-full border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">NaCCA Logo URL</label>
            <input disabled={!isSuperAdmin} placeholder="Authorized asset URL..." value={brandForm.naccaLogoUrl || ''} onChange={(e) => setBrandForm({ ...brandForm, naccaLogoUrl: e.target.value })} className="w-full border border-slate-300 px-3 py-2" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium text-slate-600 mb-1">Configurable Footer Disclaimer</label>
            <textarea disabled={!isSuperAdmin} rows={2} value={brandForm.footerText} onChange={(e) => setBrandForm({ ...brandForm, footerText: e.target.value })} className="w-full border border-slate-300 px-3 py-2" />
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" disabled={!isSuperAdmin} checked={brandForm.demoLabelEnabled} onChange={(e) => setBrandForm({ ...brandForm, demoLabelEnabled: e.target.checked })} />
            Display &quot;DEMONSTRATION SYSTEM&quot; notice banner
          </label>
        </div>

        {isSuperAdmin && (
          <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0b1e3d] text-white">
            <Save className="w-3.5 h-3.5" /> Save Branding Settings
          </button>
        )}
      </form>

      {/* External Integrations Status */}
      <div className="bg-white border border-slate-200 p-6">
        <h2 className="text-sm font-bold text-[#0b1e3d] mb-3">External Integrations &amp; Compliance Notes</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="border border-slate-200 p-3.5">
            <p className="font-semibold text-[#0b1e3d]">Firebase Auth &amp; Cloud Firestore</p>
            <p className="text-[#006b3f] font-medium mt-1">Active — Google Sign-In &amp; Deployed Rules</p>
            <p className="text-slate-500 mt-1">To enable Email/Password login, activate it in the Firebase Console Authentication providers panel.</p>
          </div>
          <div className="border border-slate-200 p-3.5">
            <p className="font-semibold text-[#0b1e3d]">SMS &amp; WhatsApp Notifications</p>
            <p className="text-[#9a6b00] font-medium mt-1">Not Configured — Credentials Required</p>
            <p className="text-slate-500 mt-1">Requires an approved Ghanaian SMS gateway or WhatsApp Business API account configured via server-side Cloud Functions.</p>
          </div>
          <div className="border border-slate-200 p-3.5">
            <p className="font-semibold text-[#0b1e3d]">Data Protection Act, 2012 (Act 843)</p>
            <p className="text-[#006b3f] font-medium mt-1">Role-Scoped Data Isolation Enforced</p>
            <p className="text-slate-500 mt-1">Minimal PII on verification pages, strict regional/district/school rules, and immutable audit logs.</p>
          </div>
        </div>
      </div>
    </div>
  );
};
