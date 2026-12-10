import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Warehouse } from 'lucide-react';
import { extractErrorMessage } from '../api/client';
import { authApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [resetMode, setResetMode] = useState<'none' | 'request' | 'confirm'>('none');
  const [resetEmail, setResetEmail] = useState('');
  const [resetUid, setResetUid] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetInfo, setResetInfo] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(username.trim(), password);
      navigate(user.role === 'manager' ? '/dashboard' : '/receiving', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Невірний логін або пароль.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetInfo(null);
    setSubmitting(true);
    try {
      const res = await authApi.requestPasswordReset(resetEmail.trim());
      if (res.data.uid && res.data.token) {
        setResetUid(res.data.uid);
        setResetToken(res.data.token);
      }
      setResetInfo(res.data.detail);
      setResetMode('confirm');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetInfo(null);
    setSubmitting(true);
    try {
      const res = await authApi.confirmPasswordReset({
        uid: resetUid.trim(),
        token: resetToken.trim(),
        new_password: newPassword,
      });
      setResetInfo(res.data.detail);
      setResetMode('none');
      setPassword('');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="rounded-2xl bg-[#152238] px-6 py-5 text-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/30 border border-blue-400/30">
              <Warehouse className="h-6 w-6 text-blue-200" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">WMS Склад</h1>
              <p className="text-xs text-slate-300">
                Система автоматизації складського обліку та комплектації
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-300">
            Вітаємо! Увійдіть за обліковим записом комірника або менеджера для роботи з
            надходженнями, листами комплектації та аналітикою складу.
          </p>
        </div>

        <div className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-slate-200">

        {error && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        {resetInfo && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">
            {resetInfo}
          </div>
        )}

        {resetMode === 'none' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Логін</label>
              <input
                type="text"
                required
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Введіть логін"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Пароль</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Введіть пароль"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-10 text-sm focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#1d4b8f] py-2.5 text-sm font-semibold text-white hover:bg-[#173d75] disabled:opacity-50"
            >
              {submitting ? 'Вхід...' : 'Увійти'}
            </button>

            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setResetInfo(null);
                  setResetMode('request');
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Забули пароль?
              </button>
            </div>
          </form>
        )}

        {resetMode === 'request' && (
          <form onSubmit={handleResetRequest} className="space-y-4">
            <h2 className="text-base font-semibold text-slate-800">Відновлення пароля</h2>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="user@warehouse.local"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setResetMode('none')}
                className="flex-1 rounded-lg border border-slate-300 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Назад
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-lg bg-[#1d4b8f] py-2 text-sm font-semibold text-white hover:bg-[#173d75] disabled:opacity-50"
              >
                Надіслати
              </button>
            </div>
          </form>
        )}

        {resetMode === 'confirm' && (
          <form onSubmit={handleResetConfirm} className="space-y-3">
            <h2 className="text-base font-semibold text-slate-800">Встановлення нового пароля</h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">UID</label>
              <input
                type="text"
                required
                value={resetUid}
                onChange={(e) => setResetUid(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Token</label>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Новий пароль (мін. 8 символів, літери та цифри)
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetMode('none')}
                className="flex-1 rounded-lg border border-slate-300 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Скасувати
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-lg bg-[#1d4b8f] py-2 text-sm font-semibold text-white hover:bg-[#173d75] disabled:opacity-50"
              >
                Змінити пароль
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </div>
  );
}
