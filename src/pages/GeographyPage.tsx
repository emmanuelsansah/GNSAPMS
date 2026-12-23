import React, { useState } from 'react';
import { MapPin, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, ToastBanner } from '../components/ui/Primitives';
import { logAudit, safeSetDoc } from '../lib/firestoreService';
import { sanitizeId } from '../lib/academicEngine';
import { DistrictRecord, GHANA_REGIONS, RegionRecord } from '../types/gnsapms';

export const GeographyPage: React.FC = () => {
  const { effectiveRole } = useAuth();
  const { regions, districts, schools, refreshData } = useData();
  const canEdit = ['super_admin', 'ges_hq'].includes(effectiveRole);

  const [selectedRegion, setSelectedRegion] = useState<string>('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState<DistrictRecord['type']>('District');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const handleInitRegions = async () => {
    setSaving(true);
    try {
      const ts = new Date().toISOString();
      await Promise.all(
        GHANA_REGIONS.map((r) => {
          const rec: RegionRecord = { id: r.id, code: r.code, name: r.name, capital: r.capital, directorName: '', createdAt: ts };
          return safeSetDoc('regions', r.id, rec as unknown as Record<string, unknown>);
        })
      );
      await logAudit({
        actorRole: effectiveRole,
        action: 'REGIONS_INITIALIZED',
        entityType: 'region',
        summary: 'Initialized all 16 official Ghanaian regions.',
      });
      await refreshData();
      setToast({ msg: 'All 16 official Ghanaian regions initialized.', type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Failed to initialize regions.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleAddDistrict = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRegion || !name.trim() || !code.trim()) return;
    setSaving(true);
    try {
      const id = `dist-${sanitizeId(selectedRegion)}-${sanitizeId(code)}`;
      const rec: DistrictRecord = {
        id,
        regionId: selectedRegion,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        type,
        isDemo: false,
        createdAt: new Date().toISOString(),
      };
      await safeSetDoc('districts', id, rec as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'DISTRICT_CREATED',
        entityType: 'district',
        entityId: id,
        regionId: selectedRegion,
        districtId: id,
        summary: `Created ${type} directorate: ${rec.name} (${rec.code}).`,
      });
      setName('');
      setCode('');
      await refreshData();
      setToast({ msg: `District "${rec.name}" created successfully.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Unable to create district.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const visibleDistricts = selectedRegion
    ? districts.filter((d) => d.regionId === selectedRegion)
    : districts;

  return (
    <div>
      <PageHeader
        title="Regions & Districts Directory"
        subtitle="Manage Ghana's 16 administrative regions and district, municipal, or metropolitan education directorates."
        actions={
          canEdit && regions.length < 16 ? (
            <button
              onClick={handleInitRegions}
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold bg-[#006b3f] text-white hover:bg-[#005230] disabled:opacity-60"
            >
              Initialize 16 Ghana Regions
            </button>
          ) : undefined
        }
      />

      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Regions List */}
        <div className="lg:col-span-5 bg-white border border-slate-200">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0b1e3d]">16 Regions ({regions.length})</h2>
            {selectedRegion && (
              <button onClick={() => setSelectedRegion('')} className="text-xs text-[#006b3f] font-medium hover:underline">
                Show All
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {regions.map((r) => {
              const dCount = districts.filter((d) => d.regionId === r.id).length;
              const sCount = schools.filter((s) => s.regionId === r.id).length;
              const active = selectedRegion === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => setSelectedRegion(active ? '' : r.id)}
                  className={`w-full text-left px-4 py-2.5 flex items-center justify-between transition-colors ${
                    active ? 'bg-[#0b1e3d] text-white' : 'hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold">{r.name}</p>
                    <p className={`text-xs ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      {r.code} · Capital: {r.capital}
                    </p>
                  </div>
                  <div className={`text-right text-xs font-mono tabular-nums ${active ? 'text-[#fcd116]' : 'text-slate-600'}`}>
                    <div>{dCount} dist.</div>
                    <div>{sCount} sch.</div>
                  </div>
                </button>
              );
            })}
            {regions.length === 0 && (
              <div className="px-4 py-10 text-center text-sm text-slate-500">
                No region records yet. Click &quot;Initialize 16 Ghana Regions&quot; above.
              </div>
            )}
          </div>
        </div>

        {/* Districts List & Create Form */}
        <div className="lg:col-span-7 space-y-6">
          {canEdit && (
            <form onSubmit={handleAddDistrict} className="bg-white border border-slate-200 p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#0b1e3d] flex items-center gap-2">
                <Plus className="w-4 h-4" />
                Add District / Municipal / Metropolitan Directorate
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Region</label>
                  <select
                    required
                    value={selectedRegion}
                    onChange={(e) => setSelectedRegion(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Select Region...</option>
                    {regions.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Directorate Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as DistrictRecord['type'])}
                    className="w-full border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="District">District</option>
                    <option value="Municipal">Municipal</option>
                    <option value="Metropolitan">Metropolitan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Official District Name</label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Kwadaso Municipal"
                    className="w-full border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">District Code</label>
                  <input
                    required
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. AS-KWD"
                    className="w-full border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold bg-[#0b1e3d] text-white hover:bg-[#152e59] disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Create District'}
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0b1e3d]">
                Districts {selectedRegion ? `in ${regions.find((r) => r.id === selectedRegion)?.name}` : '(All)'}
              </h2>
              <span className="text-xs font-mono text-slate-500">{visibleDistricts.length} records</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <th className="text-left px-4 py-2.5 font-semibold">Code</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Name</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Type</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Region</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Schools</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleDistricts.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-xs">{d.code}</td>
                      <td className="px-4 py-2.5 font-medium text-[#0b1e3d]">
                        {d.name}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{d.type}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {regions.find((r) => r.id === d.regionId)?.name || d.regionId}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs">
                        {schools.filter((s) => s.districtId === d.id).length}
                      </td>
                    </tr>
                  ))}
                  {visibleDistricts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                        <MapPin className="w-4 h-4 mx-auto mb-1 text-slate-400" />
                        No districts found for this selection.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
