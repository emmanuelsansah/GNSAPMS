import React, { useState } from 'react';
import { Bell, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, ToastBanner } from '../components/ui/Primitives';
import { safeSetDoc } from '../lib/firestoreService';
import { AnnouncementRecord } from '../types/gnsapms';

export const NotificationsPage: React.FC = () => {
  const { profile, effectiveRole } = useAuth();
  const { notifications, announcements, refreshData, scopedSchoolId, scopedRegionId, scopedDistrictId } = useData();
  const canAnnounce = ['super_admin', 'minister', 'ges_hq', 'regional_director', 'district_director', 'headteacher'].includes(effectiveRole);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [scope, setScope] = useState<AnnouncementRecord['scope']>(
    ['super_admin', 'minister', 'ges_hq'].includes(effectiveRole)
      ? 'national'
      : effectiveRole === 'regional_director'
        ? 'region'
        : effectiveRole === 'district_director'
          ? 'district'
          : 'school'
  );
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      const id = `ann-${Date.now().toString(36)}`;
      const rec: AnnouncementRecord = {
        id,
        scope,
        schoolId: scope === 'school' ? scopedSchoolId : undefined,
        regionId: scope === 'region' ? scopedRegionId : undefined,
        districtId: scope === 'district' ? scopedDistrictId : undefined,
        title: title.trim(),
        body: body.trim(),
        publishedBy: profile.uid,
        publishedByName: profile.fullName,
        createdAt: new Date().toISOString(),
      };
      await safeSetDoc('announcements', id, rec as unknown as Record<string, unknown>);
      setTitle('');
      setBody('');
      await refreshData();
      setToast({ msg: 'Announcement published.', type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Unable to publish announcement.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Notifications & Announcements"
        subtitle="In-app alerts for school registrations, marks approvals, report publications, and official notices. SMS/WhatsApp providers require external API credentials (not active)."
      />
      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          {canAnnounce && (
            <form onSubmit={handlePost} className="bg-white border border-slate-200 p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#0b1e3d]">Publish Announcement</h2>
              <div className="grid sm:grid-cols-3 gap-3">
                <input required placeholder="Announcement Title" value={title} onChange={(e) => setTitle(e.target.value)} className="sm:col-span-2 border border-slate-300 px-3 py-2 text-sm" />
                <select value={scope} onChange={(e) => setScope(e.target.value as AnnouncementRecord['scope'])} className="border border-slate-300 px-3 py-2 text-sm bg-white">
                  {['super_admin', 'minister', 'ges_hq'].includes(effectiveRole) && <option value="national">National</option>}
                  {scopedRegionId && <option value="region">Region</option>}
                  {scopedDistrictId && <option value="district">District</option>}
                  {scopedSchoolId && <option value="school">School</option>}
                </select>
              </div>
              <textarea required rows={3} placeholder="Write message body..." value={body} onChange={(e) => setBody(e.target.value)} className="w-full border border-slate-300 px-3 py-2 text-sm" />
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0b1e3d] text-white">
                <Send className="w-3.5 h-3.5" /> Publish
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 divide-y divide-slate-100">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#0b1e3d]">
              Published Announcements ({announcements.length})
            </div>
            {announcements.map((a) => (
              <div key={a.id} className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#0b1e3d]">{a.title}</h3>
                  <span className="text-xs text-slate-500 capitalize">{a.scope} · {a.createdAt.slice(0, 10)}</span>
                </div>
                <p className="text-sm text-slate-600 mt-1">{a.body}</p>
                {a.publishedByName && <p className="text-xs text-slate-400 mt-1.5">By {a.publishedByName}</p>}
              </div>
            ))}
            {announcements.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500">No announcements published yet.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 divide-y divide-slate-100 self-start">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#0b1e3d] flex items-center gap-2">
            <Bell className="w-4 h-4" /> Recent Activity Alerts ({notifications.length})
          </div>
          {notifications.map((n) => (
            <div key={n.id} className="p-4 text-xs">
              <div className="flex justify-between gap-2">
                <span className="font-semibold text-[#0b1e3d]">{n.title}</span>
                <span className="text-slate-400 font-mono">{n.createdAt.slice(0, 10)}</span>
              </div>
              <p className="text-slate-600 mt-1">{n.message}</p>
            </div>
          ))}
          {notifications.length === 0 && (
            <p className="p-8 text-center text-xs text-slate-500">No notifications yet.</p>
          )}
        </div>
      </div>
    </div>
  );
};
