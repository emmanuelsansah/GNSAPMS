import React, { useState } from 'react';
import { ShieldCheck, Search, ArrowRight, GraduationCap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_SYSTEM_SETTINGS } from '../types/gnsapms';

export const AuthLandingPage: React.FC<{ onOpenVerify: (code?: string) => void }> = ({ onOpenVerify }) => {
  const { loginWithGoogle, authError } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await loginWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <div className="ghana-tricolor-bar" />

      {/* Clean 3-zone top bar */}
      <header className="flex items-center justify-between gap-8 px-6 lg:px-12 py-4 border-b border-slate-200 bg-white">
        <span className="text-lg font-bold tracking-tight text-[#0b1e3d] whitespace-nowrap shrink-0 flex items-center gap-2">
          <GraduationCap className="w-5 h-5 text-[#006b3f]" />
          GNSAPMS
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a href="#overview" className="hover:text-[#0b1e3d] transition-colors whitespace-nowrap shrink-0">Overview</a>
          <a href="#levels" className="hover:text-[#0b1e3d] transition-colors whitespace-nowrap shrink-0">Education Levels</a>
          <a href="#verify" className="hover:text-[#0b1e3d] transition-colors whitespace-nowrap shrink-0">Verify Report</a>
        </nav>
        <button
          onClick={handleSignIn}
          disabled={signingIn}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#0b1e3d] hover:bg-[#152e59] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          {signingIn ? 'Signing in...' : 'Sign In'}
        </button>
      </header>

      {/* Main Split Hero */}
      <section id="overview" className="flex-1 grid lg:grid-cols-12 items-stretch border-b border-slate-200">
        <div className="lg:col-span-6 px-6 sm:px-10 lg:px-16 py-12 lg:py-20 flex flex-col justify-center">
          <p className="text-xs font-semibold text-[#006b3f] tracking-wide uppercase mb-3">
            Demonstration System · KG1 to JHS 3
          </p>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#0b1e3d] leading-[1.12] max-w-xl">
            Ghana National School Academic Performance Management System
          </h1>
          <p className="text-base text-slate-600 leading-relaxed mt-5 max-w-lg">
            A multi-school academic records, continuous assessment, automated grading and ranking, attendance, promotions, A4 report card generation, and education oversight platform designed for Ghana&apos;s pre-tertiary education structure.
          </p>

          {authError && (
            <div className="mt-5 border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#9b0d1e] max-w-md">
              {authError}
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              onClick={handleSignIn}
              disabled={signingIn}
              className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-[#006b3f] hover:bg-[#005230] transition-colors disabled:opacity-60"
            >
              {signingIn ? 'Connecting to Google...' : 'Continue with Google Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onOpenVerify()}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#0b1e3d] border border-slate-300 hover:border-[#0b1e3d] bg-white transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              Verify Report Card
            </button>
          </div>

          <p className="text-xs text-slate-500 mt-6 max-w-md leading-relaxed">
            Access is role-scoped across National Ministry oversight, GES Headquarters, 16 Regional Directorates, District Directorates, Schools, Teachers, Parents, and Students. Protected under Data Protection Act, 2012 (Act 843) principles.
          </p>
        </div>

        <div className="lg:col-span-6 relative min-h-[320px] lg:min-h-[540px] bg-[#0b1e3d]">
          <img
            src="/src/assets/images/ghana_school_hero_1798022616353.jpg"
            alt="Modern Ghanaian basic school campus courtyard"
            className="w-full h-full object-cover lg:absolute lg:inset-0"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b1e3d]/80 via-[#0b1e3d]/20 to-transparent" />
          <div className="absolute bottom-6 left-6 right-6 text-white">
            <p className="text-xs font-medium text-[#fcd116]">Hierarchical Education Oversight</p>
            <p className="text-sm text-slate-100 mt-1 max-w-md">
              National Dashboard to Region, District, School, Class, and Pupil — with strict regional and school data isolation.
            </p>
          </div>
        </div>
      </section>

      {/* Capabilities & Classroom Feature Row */}
      <section id="levels" className="px-6 lg:px-16 py-14 bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <img
              src="/src/assets/images/ghana_classroom_study_1798022617219.jpg"
              alt="Ghanaian students studying in classroom"
              className="w-full aspect-[4/3] object-cover border border-slate-200"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-x-8 gap-y-6">
            <div className="border-t border-slate-300 pt-4">
              <h3 className="text-sm font-bold text-[#0b1e3d]">01. KG1–JHS 3 Curriculum Engine</h3>
              <p className="text-sm text-slate-600 mt-1">
                Configurable assessment weightings, competency observations for KG, and customizable grading bands aligned with NaCCA/GES policies.
              </p>
            </div>
            <div className="border-t border-slate-300 pt-4">
              <h3 className="text-sm font-bold text-[#0b1e3d]">02. Marks Approval &amp; Ranking</h3>
              <p className="text-sm text-slate-600 mt-1">
                Draft to Locked approval workflow with competition (1st, 1st, 3rd), dense, or sequential ranking and incomplete assessment exclusion.
              </p>
            </div>
            <div className="border-t border-slate-300 pt-4">
              <h3 className="text-sm font-bold text-[#0b1e3d]">03. A4 PDF Report Cards &amp; QR</h3>
              <p className="text-sm text-slate-600 mt-1">
                Print-ready individual and combined class A4 PDF report cards with blank signature lines, official stamp box, and public QR verification.
              </p>
            </div>
            <div className="border-t border-slate-300 pt-4">
              <h3 className="text-sm font-bold text-[#0b1e3d]">04. Immutable Audit Logging</h3>
              <p className="text-sm text-slate-600 mt-1">
                Every login, mark edit, school approval, promotion decision, and permission update is appended to a tamper-resistant audit trail.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Report Verification Strip */}
      <section id="verify" className="px-6 lg:px-16 py-12 bg-white">
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-6 border border-slate-200 p-6">
          <div>
            <h2 className="text-base font-bold text-[#0b1e3d]">Verify a Report Card Reference</h2>
            <p className="text-sm text-slate-600 mt-1">
              Confirm report issuance without exposing private student details.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (verifyCode.trim()) onOpenVerify(verifyCode.trim());
            }}
            className="flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
              placeholder="e.g. GNS-AS001-T1-DEMO01"
              className="border border-slate-300 px-3 py-2 text-sm font-mono w-56 focus:outline-none focus:border-[#0b1e3d]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0b1e3d] hover:bg-[#152e59]"
            >
              <Search className="w-4 h-4" />
              Verify
            </button>
          </form>
        </div>
      </section>

      <footer className="border-t border-slate-200 px-6 lg:px-16 py-5 bg-slate-50 text-xs text-slate-600 text-center">
        {DEFAULT_SYSTEM_SETTINGS.footerText}
      </footer>
    </div>
  );
};
