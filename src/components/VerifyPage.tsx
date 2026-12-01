import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Loader2, Search, ShieldAlert } from 'lucide-react';
import { getT } from '../data/translations';
import { api } from '../services/api';
import { CertificateRecord } from '../types/hub';

interface VerifyPageProps {
  initialCertId?: string;
  onBack: () => void;
}

export const VerifyPage: React.FC<VerifyPageProps> = ({ initialCertId = '', onBack }) => {
  const t = getT('en');
  const [certIdInput, setCertIdInput] = useState(initialCertId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    checked: boolean;
    valid: boolean;
    cert?: CertificateRecord;
  }>({ checked: false, valid: false });

  const runVerify = async (idToCheck: string) => {
    const clean = idToCheck.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.verifyCertificate(clean);
      setResult({ checked: true, valid: res.valid, cert: res.certificate });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCertId) {
      void runVerify(initialCertId);
    }
  }, [initialCertId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runVerify(certIdInput);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-900 dark:hover:text-teal-300 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.nav.home}
      </button>

      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {t.verify.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            {t.verify.subtitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={certIdInput}
            onChange={(e) => setCertIdInput(e.target.value)}
            placeholder={t.verify.inputPlaceholder}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-sm text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={loading || !certIdInput.trim()}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            {t.verify.verifyBtn}
          </button>
        </form>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        {result.checked && !loading && !error && (
          result.valid && result.cert ? (
            <div className="rounded-2xl border border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 p-6 space-y-4">
              <div className="flex items-center gap-2.5 text-teal-800 dark:text-teal-300 font-bold text-lg">
                <CheckCircle2 className="w-6 h-6" />
                <span>{t.verify.validTitle}</span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{t.verify.holder}</dt>
                  <dd className="font-bold text-slate-900 dark:text-white text-base mt-0.5">{result.cert.fullName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{t.verify.certId}</dt>
                  <dd className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">{result.cert.certId}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{t.verify.course}</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">{result.cert.courseTitle}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{t.verify.level}</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white capitalize mt-0.5">{result.cert.level}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{t.verify.score}</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">{result.cert.score}%</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{t.verify.issuedOn}</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {new Date(result.cert.issueDate).toLocaleDateString()}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-teal-200 dark:border-teal-900">
                {t.verify.disclaimer}
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-6 space-y-2">
              <div className="flex items-center gap-2 text-red-800 dark:text-red-300 font-bold text-base">
                <ShieldAlert className="w-5 h-5" />
                <span>{t.verify.notFoundTitle}</span>
              </div>
              <p className="text-sm text-red-700 dark:text-red-300">{t.verify.notFoundDesc}</p>
            </div>
          )
        )}
      </div>
    </div>
  );
};
